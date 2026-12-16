import bcrypt from "bcrypt";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { stripeSessionRetrieve } = vi.hoisted(() => ({
  stripeSessionRetrieve: vi.fn(),
}));

vi.mock("stripe", () => ({
  default: vi.fn(function StripeMock() {
    return {
      checkout: {
        sessions: {
          create: vi.fn(),
          retrieve: stripeSessionRetrieve,
        },
      },
    };
  }),
}));

vi.mock("../../src/modules/orders/order.model.js", () => ({
  clearUserOtp: vi.fn(),
  createOrderFromCartInTransaction: vi.fn(),
  findOrderBySessionId: vi.fn(),
  findOrderByIdWithItems: vi.fn(),
  findStripeEventBySessionId: vi.fn(),
  getStripeCheckoutDiagnostics: vi.fn(),
  findUserById: vi.fn(),
  markStripeConfirmationSent: vi.fn(),
  preflightCartInTransaction: vi.fn(),
  processStripeCheckoutEvent: vi.fn(),
  updateStripeCheckoutSession: vi.fn(),
}));

vi.mock("../../src/modules/cart/cart.model.js", () => ({
  findByUserId: vi.fn(),
}));

vi.mock("../../src/modules/shipping/shipping.service.js", () => ({
  getCartShippingFee: vi.fn(),
}));

vi.mock("../../src/modules/promotions/promotion.service.js", () => ({
  validateCheckoutOptions: vi.fn(),
}));

import * as cartModel from "../../src/modules/cart/cart.model.js";
import * as orderModel from "../../src/modules/orders/order.model.js";
import * as shippingService from "../../src/modules/shipping/shipping.service.js";
import * as promotionService from "../../src/modules/promotions/promotion.service.js";
import * as orderService from "../../src/modules/orders/order.service.js";

describe("order service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    promotionService.validateCheckoutOptions.mockResolvedValue({
      campaignId: null,
      discountType: null,
      discountPercent: null,
      discountAmount: 0,
      loyaltyDiscount: 0,
      pointsToRedeem: 0,
      pointsReward: 0,
      subtotal: 104.99,
    });
  });

  it("does not start online checkout for an empty cart", async () => {
    orderModel.preflightCartInTransaction.mockResolvedValue({
      cartItems: [],
      unavailableItems: [],
      allUnavailable: false,
    });

    await expect(
      orderService.createOnlinePaymentSession("stripe", 10, "123 Main St"),
    ).rejects.toMatchObject({ statusCode: 400 });
  });

  it("refreshes stale Stripe status and reports a paid session with no webhook", async () => {
    const sessionId = "cs_test_status_refresh";
    orderModel.getStripeCheckoutDiagnostics.mockResolvedValue({
      tracked: true,
      session: {
        session_id: sessionId,
        user_id: 10,
        stripe_status: "open",
        payment_status: "unpaid",
        payment_intent_id: null,
        webhook_status: "not_received",
        last_stripe_checked_at: null,
      },
      events: [],
    });
    orderModel.updateStripeCheckoutSession.mockResolvedValue(1);
    orderModel.findOrderBySessionId.mockResolvedValue(null);
    orderModel.findStripeEventBySessionId.mockResolvedValue(null);
    stripeSessionRetrieve.mockResolvedValue({
      id: sessionId,
      metadata: { userId: "10" },
      status: "complete",
      payment_status: "paid",
      payment_intent: "pi_test_status_refresh",
      amount_total: 2893,
      currency: "usd",
    });
    orderModel.processStripeCheckoutEvent.mockResolvedValue({
      status: "failed",
      failureCode: "cart_empty",
    });

    const result = await orderService.getOrderBySessionId(sessionId, 10);

    expect(result.state).toBe("waiting");
    expect(result.diagnostics).toMatchObject({
      stripeStatus: "complete",
      paymentStatus: "paid",
      stripeRefreshStatus: "refreshed",
      webhookStatus: "not_received",
    });
    expect(stripeSessionRetrieve).toHaveBeenCalledWith(sessionId);
    expect(orderModel.updateStripeCheckoutSession).toHaveBeenCalledWith(
      sessionId,
      expect.objectContaining({
        stripe_status: "complete",
        payment_status: "paid",
      }),
    );
  });

  it("reconciles a paid Stripe session when no webhook has arrived", async () => {
    const sessionId = "cs_test_reconcile_live";
    orderModel.getStripeCheckoutDiagnostics.mockResolvedValue({
      tracked: true,
      session: {
        session_id: sessionId,
        user_id: 10,
        stripe_status: "open",
        payment_status: "unpaid",
        payment_intent_id: null,
        webhook_status: "not_received",
        last_stripe_checked_at: null,
      },
      events: [],
    });
    stripeSessionRetrieve.mockResolvedValue({
      id: sessionId,
      metadata: {
        userId: "10",
        shippingAddress: "123 Test Street",
        shippingZone: "local",
        shippingFeeUSD: "1.25",
        shippingProvider: "local",
      },
      status: "complete",
      payment_status: "paid",
      payment_intent: "pi_test_reconcile_live",
      amount_total: 2893,
      currency: "usd",
    });
    orderModel.findOrderBySessionId
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ id: 99 });
    orderModel.findOrderByIdWithItems.mockResolvedValue({ id: 99, items: [] });
    orderModel.findUserById.mockResolvedValue(null);
    orderModel.findStripeEventBySessionId.mockResolvedValue(null);
    orderModel.processStripeCheckoutEvent.mockResolvedValue({
      status: "created",
      orderId: 99,
    });

    const result = await orderService.getOrderBySessionId(sessionId, 10);

    expect(result.state).toBe("confirmed");
    expect(result.order).toMatchObject({ id: 99 });
    expect(orderModel.processStripeCheckoutEvent).toHaveBeenCalledWith(
      `evt_reconcile_${sessionId}`,
      sessionId,
      10,
      "123 Test Street",
      expect.objectContaining({ sessionId }),
      "local",
      1.25,
      null,
      expect.objectContaining({ provider: "local", shippingFeeUSD: 1.25 }),
    );
  });

  it("rejects expired checkout OTPs without creating an order", async () => {
    const otp = "123456";
    const otpHash = await bcrypt.hash(otp, 4);
    orderModel.findUserById.mockResolvedValue({
      otp_hash: otpHash,
      otp_expires: new Date(Date.now() - 60_000),
    });
    orderModel.preflightCartInTransaction.mockResolvedValue({
      cartItems: [{ product_id: 2, quantity: 1 }],
      unavailableItems: [],
      allUnavailable: false,
    });

    await expect(
      orderService.createCodOrder(10, "123 Main St", otp),
    ).rejects.toMatchObject({ statusCode: 400 });
    expect(orderModel.createOrderFromCartInTransaction).not.toHaveBeenCalled();
    expect(orderModel.clearUserOtp).not.toHaveBeenCalled();
  });

  it("creates a COD order and clears the verified OTP", async () => {
    const otp = "123456";
    const otpHash = await bcrypt.hash(otp, 4);
    const createdOrder = { id: 8 };
    const completedOrder = { id: 8, items: [{ product_id: 2, quantity: 1 }] };
    orderModel.findUserById.mockResolvedValue({
      otp_hash: otpHash,
      otp_expires: new Date(Date.now() + 60_000),
    });
    orderModel.preflightCartInTransaction.mockResolvedValue({
      cartItems: [{ product_id: 2, quantity: 1 }],
      unavailableItems: [],
      allUnavailable: false,
    });
    shippingService.getCartShippingFee.mockResolvedValue({
      shippingFeeUSD: 1.12,
      shippingFeeVND: 28_000,
      provider: "local",
      zone: "local",
      address: {
        fullAddress: "123 Main St, Ward, Province",
        recipientName: "Test Customer",
        recipientPhone: "0912345678",
        street: "123 Main St",
        provinceId: 1000001,
        provinceName: "Province",
        wardId: 1003580,
        wardName: "Ward",
      },
    });
    orderModel.createOrderFromCartInTransaction.mockResolvedValue(createdOrder);
    orderModel.findOrderByIdWithItems.mockResolvedValue(completedOrder);

    await expect(
      orderService.createCodOrder(
        10,
        {
          recipientName: "Test Customer",
          recipientPhone: "0912345678",
          street: "123 Main St",
          provinceId: 1000001,
          wardId: 1003580,
        },
        otp,
      ),
    ).resolves.toEqual(completedOrder);
    expect(shippingService.getCartShippingFee).toHaveBeenCalledWith(
      10,
      expect.objectContaining({ wardId: 1003580 }),
      "local",
    );
    expect(orderModel.createOrderFromCartInTransaction).toHaveBeenCalledWith(
      10,
      "123 Main St, Ward, Province",
      "cod",
      {},
      "local",
      1.12,
      expect.objectContaining({ wardId: 1003580 }),
      expect.objectContaining({ provider: "local", shippingFeeVND: 28_000 }),
      expect.objectContaining({
        campaignId: null,
        discountAmount: 0,
        loyaltyDiscount: 0,
        subtotal: 104.99,
      }),
    );
    expect(orderModel.clearUserOtp).toHaveBeenCalledWith(10);
    expect(orderModel.findOrderByIdWithItems).toHaveBeenCalledWith(8);
  });
});

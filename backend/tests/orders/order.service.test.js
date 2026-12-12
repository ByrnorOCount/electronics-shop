import bcrypt from "bcrypt";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../src/modules/orders/order.model.js", () => ({
  clearUserOtp: vi.fn(),
  createOrderFromCartInTransaction: vi.fn(),
  findOrderByIdWithItems: vi.fn(),
  findUserById: vi.fn(),
  preflightCartInTransaction: vi.fn(),
}));

vi.mock("../../src/modules/cart/cart.model.js", () => ({
  findByUserId: vi.fn(),
}));

vi.mock("../../src/modules/shipping/shipping.service.js", () => ({
  getCartShippingFee: vi.fn(),
}));

import * as cartModel from "../../src/modules/cart/cart.model.js";
import * as orderModel from "../../src/modules/orders/order.model.js";
import * as shippingService from "../../src/modules/shipping/shipping.service.js";
import * as orderService from "../../src/modules/orders/order.service.js";

describe("order service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("does not start online checkout for an empty cart", async () => {
    orderModel.preflightCartInTransaction.mockResolvedValue({
      cartItems: [],
      unavailableItems: [],
      allUnavailable: false,
    });

    await expect(
      orderService.createOnlinePaymentSession("stripe", 10, "123 Main St")
    ).rejects.toMatchObject({ statusCode: 400 });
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
      orderService.createCodOrder(10, "123 Main St", otp)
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
        otp
      )
    ).resolves.toEqual(completedOrder);
    expect(shippingService.getCartShippingFee).toHaveBeenCalledWith(
      10,
      expect.objectContaining({ wardId: 1003580 }),
      "local"
    );
    expect(orderModel.createOrderFromCartInTransaction).toHaveBeenCalledWith(
      10,
      "123 Main St, Ward, Province",
      "cod",
      {},
      "local",
      1.12,
      expect.objectContaining({ wardId: 1003580 }),
      expect.objectContaining({ provider: "local", shippingFeeVND: 28_000 })
    );
    expect(orderModel.clearUserOtp).toHaveBeenCalledWith(10);
    expect(orderModel.findOrderByIdWithItems).toHaveBeenCalledWith(8);
  });
});

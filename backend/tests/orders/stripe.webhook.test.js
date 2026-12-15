import { beforeEach, describe, expect, it, vi } from "vitest";

const { constructEvent } = vi.hoisted(() => ({
  constructEvent: vi.fn(),
}));
vi.mock("stripe", () => ({
  default: vi.fn(function StripeMock() {
    return { webhooks: { constructEvent } };
  }),
}));
const orderServiceMocks = vi.hoisted(() => ({
  recordStripeWebhookEvent: vi.fn(),
  updateStripeWebhookEvent: vi.fn(),
  updateStripeCheckoutSession: vi.fn(),
  processStripeCheckoutEvent: vi.fn(),
  sendOrderConfirmationEmailForOrder: vi.fn(),
  markStripeConfirmationSent: vi.fn(),
}));
vi.mock("../../src/modules/orders/order.service.js", () => orderServiceMocks);

import { handlePaymentWebhook } from "../../src/modules/orders/order.controller.js";

const createResponse = () => {
  const res = {
    statusCode: 200,
    body: null,
    sendStatus(code) {
      this.statusCode = code;
      return this;
    },
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };
  return res;
};

describe("Stripe webhook signature handling", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    orderServiceMocks.recordStripeWebhookEvent.mockResolvedValue({
      delivery_count: 1,
    });
  });

  it("rejects a missing Stripe signature", async () => {
    const res = createResponse();

    await handlePaymentWebhook(
      { headers: {}, body: Buffer.from("{}") },
      res
    );

    expect(res.statusCode).toBe(400);
  });

  it("rejects an invalid Stripe signature", async () => {
    constructEvent.mockImplementation(() => {
      throw new Error("No signatures found matching the expected signature");
    });
    const res = createResponse();

    await handlePaymentWebhook(
      { headers: { "stripe-signature": "invalid" }, body: Buffer.from("{}") },
      res
    );

    expect(res.statusCode).toBe(400);
  });

  it("acknowledges valid duplicate webhook deliveries without creating another order", async () => {
    constructEvent.mockReturnValue({
      id: "evt_test_duplicate",
      type: "checkout.session.completed",
      livemode: false,
      created: 1760000000,
      data: {
        object: {
          object: "checkout.session",
          id: "cs_test_duplicate",
          payment_status: "paid",
          status: "complete",
          payment_intent: "pi_test_duplicate",
          metadata: { userId: "7" },
        },
      },
    });
    orderServiceMocks.recordStripeWebhookEvent.mockResolvedValue({
      delivery_count: 2,
    });
    orderServiceMocks.processStripeCheckoutEvent.mockResolvedValue({
      status: "duplicate",
      orderId: 42,
    });
    const res = createResponse();

    await handlePaymentWebhook(
      {
        headers: { "stripe-signature": "valid" },
        body: Buffer.from("{}"),
      },
      res
    );

    expect(res.statusCode).toBe(200);
    expect(res.body).toEqual({ received: true, duplicate: true });
    expect(orderServiceMocks.processStripeCheckoutEvent).toHaveBeenCalledWith(
      "evt_test_duplicate",
      expect.objectContaining({ id: "cs_test_duplicate" }),
      null,
      expect.any(Object)
    );
  });

  it("ignores valid Stripe events that are not checkout completions", async () => {
    constructEvent.mockReturnValue({
      id: "evt_test_ignored",
      type: "payment_intent.succeeded",
      livemode: false,
      data: {
        object: {
          object: "payment_intent",
          id: "pi_test_ignored",
        },
      },
    });
    const res = createResponse();

    await handlePaymentWebhook(
      {
        headers: { "stripe-signature": "valid" },
        body: Buffer.from("{}"),
      },
      res
    );

    expect(res.statusCode).toBe(200);
    expect(res.body).toEqual({ received: true, ignored: true });
    expect(orderServiceMocks.processStripeCheckoutEvent).not.toHaveBeenCalled();
  });
});

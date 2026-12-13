import { beforeEach, describe, expect, it, vi } from "vitest";

const { constructEvent } = vi.hoisted(() => ({
  constructEvent: vi.fn(),
}));
vi.mock("stripe", () => ({
  default: vi.fn(function StripeMock() {
    return { webhooks: { constructEvent } };
  }),
}));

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
});

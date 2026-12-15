import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../src/modules/cart/cart.model.js", () => ({
  findByUserId: vi.fn(),
}));

vi.mock("../../src/core/utils/currency.js", () => ({
  convertUSDtoVND: vi.fn(),
}));

vi.mock("../../src/modules/shipping/ghn.provider.js", () => ({
  resolveAddress: vi.fn(),
  getProvinces: vi.fn(),
  getWardsByProvince: vi.fn(),
  calculateFee: vi.fn(),
  createShipment: vi.fn(),
  cancelShipment: vi.fn(),
  trackShipment: vi.fn(),
}));

import * as cartModel from "../../src/modules/cart/cart.model.js";
import { convertUSDtoVND } from "../../src/core/utils/currency.js";
import * as ghnProvider from "../../src/modules/shipping/ghn.provider.js";
import { getCartShippingFee } from "../../src/modules/shipping/shipping.service.js";
import env from "../../src/config/env.js";

describe("shipping service", () => {
  const address = {
    recipientName: "Test Recipient",
    recipientPhone: "0912345678",
    street: "1 Test Street",
    provinceId: 1000001,
    wardId: 1003580,
  };

  beforeEach(() => {
    vi.clearAllMocks();
    env.SHIPPING_PROVIDER = "local";
    ghnProvider.resolveAddress.mockResolvedValue({
      ...address,
      fullAddress: "1 Test Street, Test Ward, Test Province",
    });
  });

  it("rejects an empty cart without calling shipping providers", async () => {
    cartModel.findByUserId.mockResolvedValue([]);

    await expect(
      getCartShippingFee(7, address, "local")
    ).rejects.toMatchObject({ statusCode: 400 });
    expect(convertUSDtoVND).not.toHaveBeenCalled();
  });

  it("calculates a local quote using chargeable weight and delivery zone", async () => {
    cartModel.findByUserId.mockResolvedValue([
      {
        product_id: 1,
        quantity: 2,
        price: 10,
        weight_kg: 0.5,
        height_cm: 8,
        length_cm: 20,
        width_cm: 12,
      },
    ]);
    convertUSDtoVND.mockImplementation(async (amount) => amount * 25_000);

    await expect(
      getCartShippingFee(7, address, "nearby")
    ).resolves.toMatchObject({
      zone: "nearby",
      zoneName: "Nearby province",
      shippingFeeVND: 28_000,
      shippingFeeUSD: 1.12,
      estimatedDelivery: "2–3 business days",
      chargeableWeightKg: 1,
      provider: "local",
    });
  });

  it("uses realistic default parcel measurements when product data is absent", async () => {
    cartModel.findByUserId.mockResolvedValue([
      { product_id: 2, quantity: 1, price: 5 },
    ]);
    convertUSDtoVND.mockImplementation(async (amount) => amount * 25_000);

    await expect(getCartShippingFee(7, address, "local")).resolves.toMatchObject({
      shippingFeeVND: 20_000,
      chargeableWeightKg: 0.6,
    });
  });

  it("uses volumetric chargeable weight and rounds surcharges by 500 grams", async () => {
    cartModel.findByUserId.mockResolvedValue([
      { product_id: 3, quantity: 3, price: 5 },
    ]);
    convertUSDtoVND.mockImplementation(async (amount) => amount * 25_000);

    await expect(getCartShippingFee(7, address, "local")).resolves.toMatchObject({
      shippingFeeVND: 32_000,
      shippingFeeUSD: 1.28,
      chargeableWeightKg: 1.8,
    });
  });

  it("uses the GHN provider result when GHN is selected", async () => {
    const env = await import("../../src/config/env.js");
    const previousProvider = env.default.SHIPPING_PROVIDER;
    env.default.SHIPPING_PROVIDER = "ghn";
    cartModel.findByUserId.mockResolvedValue([
      { product_id: 1, quantity: 1, price: 10 },
    ]);
    const quote = {
      provider: "ghn",
      shippingFeeVND: 22000,
      shippingFeeUSD: 0.88,
    };
    ghnProvider.calculateFee.mockResolvedValue(quote);

    try {
      await expect(getCartShippingFee(7, address)).resolves.toEqual(quote);
      expect(ghnProvider.calculateFee).toHaveBeenCalledWith(
        expect.any(Array),
        address
      );
    } finally {
      env.default.SHIPPING_PROVIDER = previousProvider;
    }
  });
});

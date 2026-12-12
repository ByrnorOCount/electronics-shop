import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../src/modules/shipping/ghn.client.js", () => ({
  ghnRequest: vi.fn(),
}));

vi.mock("../../src/config/env.js", () => ({
  default: {
    GHN_SHOP_ID: "246321",
    GHN_FROM_WARD_ID_V2: 1003580,
    GHN_FROM_ADDRESS_V2:
      "1 Đường Võ Văn Ngân, Phường Thủ Đức, Hồ Chí Minh",
    GHN_DEFAULT_WEIGHT_GRAMS: 500,
    GHN_DEFAULT_LENGTH_CM: 20,
    GHN_DEFAULT_WIDTH_CM: 15,
    GHN_DEFAULT_HEIGHT_CM: 10,
    USD_TO_VND_RATE: 25_000,
  },
}));

import { ghnRequest } from "../../src/modules/shipping/ghn.client.js";
import {
  cancelShipment,
  calculateFee,
  clearCatalogCache,
  createShipment,
  getProvinces,
  getWardsByProvince,
  trackShipment,
} from "../../src/modules/shipping/ghn.provider.js";

const address = {
  recipientName: "Test Recipient",
  recipientPhone: "0912345678",
  street: "1 Test Street",
  provinceId: 1000001,
  wardId: 1003580,
};

describe("GHN shipping provider", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    clearCatalogCache();
  });

  it("normalizes the new province and ward catalogue and caches lookups", async () => {
    ghnRequest.mockImplementation(async (path) => {
      if (path.includes("/province/")) {
        return [{ _id: 1000001, name: "Hồ Chí Minh", status: 1 }];
      }
      return [
        {
          _id: 1003580,
          name: "Phường Thủ Đức",
          parent_id: 1000001,
          status: 1,
        },
      ];
    });

    await expect(getProvinces()).resolves.toEqual([
      { id: 1000001, name: "Hồ Chí Minh" },
    ]);
    await expect(getWardsByProvince(1000001)).resolves.toEqual([
      { id: 1003580, name: "Phường Thủ Đức", provinceId: 1000001 },
    ]);
    await getWardsByProvince(1000001);
    expect(ghnRequest).toHaveBeenCalledTimes(2);
  });

  it("rejects a ward that is not a child of the selected province", async () => {
    ghnRequest.mockImplementation(async (path) =>
      path.includes("/province/")
        ? [{ _id: 1000001, name: "Hồ Chí Minh", status: 1 }]
        : [
            {
              _id: 1003580,
              name: "Phường Thủ Đức",
              parent_id: 1000002,
              status: 1,
            },
          ]
    );

    await expect(calculateFee([], address)).rejects.toMatchObject({
      statusCode: 400,
      message: expect.stringContaining("does not belong"),
    });
    expect(ghnRequest).toHaveBeenCalledTimes(2);
  });

  it("calculates a GHN quote with canonical new-address IDs and names", async () => {
    ghnRequest.mockImplementation(async (path) => {
      if (path.includes("/province/")) {
        return [{ _id: 1000001, name: "Hồ Chí Minh", status: 1 }];
      }
      if (path.includes("/ward/all-by-province-id")) {
        return [
          {
            _id: 1003580,
            name: "Phường Thủ Đức",
            parent_id: 1000001,
            status: 1,
          },
        ];
      }
      if (path.endsWith("available-services")) {
        return [{ service_type_id: 2, short_name: "Hàng nhẹ" }];
      }
      return { total: 22_000 };
    });

    await expect(
      calculateFee([{ name: "Laptop", quantity: 1, price: 100 }], address)
    ).resolves.toMatchObject({
      provider: "ghn",
      shippingFeeVND: 22_000,
      shippingFeeUSD: 0.88,
      address: {
        provinceName: "Hồ Chí Minh",
        wardName: "Phường Thủ Đức",
        fullAddress: "1 Test Street, Phường Thủ Đức, Hồ Chí Minh",
      },
    });

    const feeRequest = ghnRequest.mock.calls.find(([path]) =>
      path.endsWith("/fee")
    );
    expect(feeRequest[1].body).toMatchObject({
      is_new_from_address: true,
      is_new_to_address: true,
      from_ward_id_v2: 1003580,
      to_ward_id_v2: 1003580,
      to_address_v2: "1 Test Street, Phường Thủ Đức, Hồ Chí Minh",
      service_type_id: 2,
      weight: 500,
    });
  });

  it("rejects parcels beyond GHN's supported weight", async () => {
    await expect(
      calculateFee(
        [{ name: "Heavy item", quantity: 101, price: 10 }],
        address
      )
    ).rejects.toMatchObject({
      statusCode: 422,
      message: expect.stringContaining("50 kg"),
    });
    expect(ghnRequest).not.toHaveBeenCalled();
  });

  it("creates a shipment from the stored verified address and quote", async () => {
    ghnRequest.mockResolvedValue({
      order_code: "GHN123",
      status: "ready_to_pick",
      expected_delivery_time: "2026-12-15T10:00:00Z",
    });

    await expect(
      createShipment({
        id: 42,
        total_amount: 101,
        shipping_fee: 1,
        payment_method: "cod",
        shipping_address_details: {
          ...address,
          provinceName: "Hồ Chí Minh",
          wardName: "Phường Thủ Đức",
          fullAddress: "1 Test Street, Phường Thủ Đức, Hồ Chí Minh",
        },
        shipping_quote: {
          serviceTypeId: 2,
          parcel: { weight: 500, length: 20, width: 15, height: 10 },
        },
        items: [],
      })
    ).resolves.toMatchObject({
      orderCode: "GHN123",
      status: "ready_to_pick",
    });
    expect(ghnRequest).toHaveBeenCalledWith(
      "/v2/shipping-order/create",
      expect.objectContaining({
        method: "POST",
        body: expect.objectContaining({
          client_order_code: "electronics-shop-42",
          is_new_to_address: true,
          to_ward_name: "Phường Thủ Đức",
          to_province_name: "Hồ Chí Minh",
          service_type_id: 2,
          cod_amount: 2_525_000,
        }),
      })
    );
  });

  it("tracks and cancels a GHN shipment, surfacing rejected cancellations", async () => {
    ghnRequest
      .mockResolvedValueOnce({
        order_code: "GHN123",
        status: "delivering",
        expected_delivery_time: null,
      })
      .mockResolvedValueOnce({ result: true })
      .mockResolvedValueOnce({
        result: false,
        message: "Shipment has already been picked up.",
      });

    await expect(trackShipment("GHN123")).resolves.toEqual({
      orderCode: "GHN123",
      status: "delivering",
      expectedDeliveryTime: null,
    });
    await expect(
      cancelShipment("GHN123", "GHN-CANCEL-OTHER", "Test cancellation")
    ).resolves.toEqual({ result: true });
    await expect(
      cancelShipment("GHN123", "GHN-CANCEL-OTHER", "Test cancellation")
    ).rejects.toMatchObject({
      statusCode: 409,
      message: "Shipment has already been picked up.",
    });
    expect(ghnRequest).toHaveBeenNthCalledWith(
      2,
      "/v2/switch-status/cancel",
      {
        method: "POST",
        body: {
          order_codes: ["GHN123"],
          reason_code: "GHN-CANCEL-OTHER",
          reason: "Test cancellation",
        },
      }
    );
  });
});

import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../src/config/env.js", () => ({
  default: {
    GHN_API_URL: "https://dev-online-gateway.ghn.vn/shiip/public-api",
    GHN_API_TOKEN: "test-ghn-token",
    GHN_SHOP_ID: "246321",
  },
}));

import { ghnRequest } from "../../src/modules/shipping/ghn.client.js";

describe("GHN HTTP client", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal("fetch", vi.fn());
  });

  it("normalizes a successful GHN response", async () => {
    fetch.mockResolvedValue({
      ok: true,
      status: 200,
      json: vi.fn().mockResolvedValue({ code: 200, data: [{ id: 1 }] }),
    });

    await expect(
      ghnRequest("/master-data/province")
    ).resolves.toEqual([{ id: 1 }]);
  });

  it("maps network timeouts and failures to a bad gateway error", async () => {
    const timeoutError = new Error("The operation was aborted");
    timeoutError.name = "AbortError";
    fetch.mockRejectedValue(timeoutError);

    await expect(
      ghnRequest("/master-data/province")
    ).rejects.toMatchObject({
      statusCode: 502,
      message: expect.stringContaining("could not be reached"),
    });
  });

  it("maps non-JSON HTTP responses to a bad gateway error", async () => {
    fetch.mockResolvedValue({
      ok: false,
      status: 502,
      json: vi.fn().mockRejectedValue(new Error("invalid json")),
    });

    await expect(
      ghnRequest("/master-data/province")
    ).rejects.toMatchObject({
      statusCode: 502,
      message: "GHN returned an invalid response.",
    });
  });

  it("maps provider 4xx and 5xx payloads to service errors", async () => {
    fetch
      .mockResolvedValueOnce({
        ok: false,
        status: 422,
        json: vi.fn().mockResolvedValue({
          code: 422,
          code_message: "WARD_IS_INVALID",
          data: null,
        }),
      })
      .mockResolvedValueOnce({
        ok: false,
        status: 500,
        json: vi.fn().mockResolvedValue({
          code: 500,
          code_message: "INTERNAL_ERROR",
          data: null,
        }),
      });

    await expect(
      ghnRequest("/master-data/ward")
    ).rejects.toMatchObject({ statusCode: 422 });
    await expect(
      ghnRequest("/v2/shipping-order/create", { method: "POST", body: {} })
    ).rejects.toMatchObject({ statusCode: 502 });
  });
});

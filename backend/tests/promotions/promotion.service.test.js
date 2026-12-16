import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../src/modules/promotions/promotion.model.js", () => ({
  findAllCampaigns: vi.fn(),
  findActiveCampaigns: vi.fn(),
  findCampaignByCode: vi.fn(),
  findCampaignById: vi.fn(),
  createCampaign: vi.fn(),
  updateCampaign: vi.fn(),
  deleteCampaign: vi.fn(),
  getUserCampaignUseCount: vi.fn(),
  getCartSummary: vi.fn(),
  getUserLoyalty: vi.fn(),
  redeemPointsInTransaction: vi.fn(),
  awardPointsInTransaction: vi.fn(),
}));

import * as promotionModel from "../../src/modules/promotions/promotion.model.js";
import * as promotionService from "../../src/modules/promotions/promotion.service.js";

describe("promotion service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns active public campaigns", async () => {
    promotionModel.findActiveCampaigns.mockResolvedValue([
      {
        id: 1,
        code: "WELCOME10",
        discount_value: "10",
        minimum_order_amount: "50",
        eligible_tiers: '["Standard","Silver","Premium"]',
      },
    ]);
    await expect(promotionService.getPublicCampaigns()).resolves.toEqual([
      expect.objectContaining({
        code: "WELCOME10",
        discount_value: 10,
        eligible_tiers: ["Standard", "Silver", "Premium"],
      }),
    ]);
  });

  it("calculates a percent discount from the server cart subtotal", async () => {
    promotionModel.findCampaignByCode.mockResolvedValue({
      id: 1,
      code: "WELCOME10",
      name: "Welcome",
      discount_type: "percent",
      discount_value: "10",
      minimum_order_amount: "50",
      minimum_items: 1,
      eligible_tiers: '["Standard","Silver","Premium"]',
      starts_at: new Date(Date.now() - 10000).toISOString(),
      ends_at: new Date(Date.now() + 10000).toISOString(),
      usage_limit: 1,
      used_count: 0,
      is_active: true,
      points_reward: 50,
    });
    promotionModel.getUserCampaignUseCount.mockResolvedValue({ count: "0" });
    promotionModel.getCartSummary.mockResolvedValue({
      subtotal: "100",
      item_count: "2",
    });
    promotionModel.getUserLoyalty.mockResolvedValue({
      points: 250,
      tier: "Standard",
    });

    await expect(
      promotionService.validateCampaign("WELCOME10", 7)
    ).resolves.toMatchObject({
      code: "WELCOME10",
      discountAmount: 10,
      pointsReward: 50,
    });
  });

  it("rejects an expired or inactive campaign", async () => {
    promotionModel.findCampaignByCode.mockResolvedValue({
      id: 2,
      code: "OLD",
      is_active: false,
      usage_limit: null,
      used_count: 0,
    });
    await expect(
      promotionService.validateCampaign("OLD", 7)
    ).rejects.toMatchObject({ statusCode: 400 });
  });

  it("blocks loyalty redemption above the user's point balance", async () => {
    promotionModel.getUserLoyalty.mockResolvedValue({
      points: 50,
      tier: "Standard",
    });
    await expect(
      promotionService.validateCheckoutOptions(7, null, 100, [])
    ).rejects.toMatchObject({ statusCode: 400 });
  });
});

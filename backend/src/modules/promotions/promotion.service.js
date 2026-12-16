import httpStatus from "http-status";
import ApiError from "../../core/utils/ApiError.js";
import * as promotionModel from "./promotion.model.js";

const normalizeCampaign = (campaign) => ({
  ...campaign,
  discount_value: Number(campaign.discount_value),
  minimum_order_amount: Number(campaign.minimum_order_amount),
  eligible_tiers: Array.isArray(campaign.eligible_tiers)
    ? campaign.eligible_tiers
    : JSON.parse(campaign.eligible_tiers || "[]"),
});

export const getPublicCampaigns = async () =>
  (await promotionModel.findActiveCampaigns()).map(normalizeCampaign);

export const getAllCampaigns = async () =>
  (await promotionModel.findAllCampaigns()).map(normalizeCampaign);

export const validateCampaign = async (code, userId) => {
  if (!code) throw new ApiError(httpStatus.BAD_REQUEST, "Promo code is required.");
  const campaign = await promotionModel.findCampaignByCode(code.trim());
  if (!campaign) throw new ApiError(httpStatus.NOT_FOUND, "Promo code was not found.");
  if (!campaign.is_active) throw new ApiError(httpStatus.BAD_REQUEST, "Promo code is inactive.");
  const now = new Date();
  if (new Date(campaign.starts_at) > now) {
    throw new ApiError(httpStatus.BAD_REQUEST, "Promo code is not active yet.");
  }
  if (campaign.ends_at && new Date(campaign.ends_at) < now) {
    throw new ApiError(httpStatus.BAD_REQUEST, "Promo code has expired.");
  }
  if (
    campaign.usage_limit !== null &&
    Number(campaign.used_count) >= Number(campaign.usage_limit)
  ) {
    throw new ApiError(httpStatus.BAD_REQUEST, "Promo code has reached its usage limit.");
  }
  if (campaign.usage_limit !== null) {
    const useCount = await promotionModel.getUserCampaignUseCount(campaign.id, userId);
    if (Number(useCount.count) >= Number(campaign.usage_limit)) {
      throw new ApiError(httpStatus.BAD_REQUEST, "You have already used this promo code.");
    }
  }

  const [cart, loyalty] = await Promise.all([
    promotionModel.getCartSummary(userId),
    promotionModel.getUserLoyalty(userId),
  ]);
  const subtotal = Number(cart.subtotal || 0);
  const itemCount = Number(cart.item_count || 0);
  if (subtotal < Number(campaign.minimum_order_amount)) {
    throw new ApiError(
      httpStatus.BAD_REQUEST,
      `Promo code requires a minimum order of $${Number(campaign.minimum_order_amount).toFixed(2)}.`
    );
  }
  if (itemCount < Number(campaign.minimum_items)) {
    throw new ApiError(
      httpStatus.BAD_REQUEST,
      `Promo code requires at least ${campaign.minimum_items} item(s).`
    );
  }
  const eligibleTiers = Array.isArray(campaign.eligible_tiers)
    ? campaign.eligible_tiers
    : JSON.parse(campaign.eligible_tiers || "[]");
  if (eligibleTiers.length > 0 && !eligibleTiers.includes(loyalty.tier)) {
    throw new ApiError(
      httpStatus.BAD_REQUEST,
      `Promo code is available to ${eligibleTiers.join(" or ")} customers.`
    );
  }

  const discount =
    campaign.discount_type === "percent"
      ? Math.min(subtotal, (subtotal * Number(campaign.discount_value)) / 100)
      : Math.min(subtotal, Number(campaign.discount_value));
  return {
    code: campaign.code,
    campaignId: campaign.id,
    name: campaign.name,
    discountAmount: Number(discount.toFixed(2)),
    pointsReward: Number(campaign.points_reward),
  };
};

export const getLoyaltyStatus = async (userId) =>
  promotionModel.getUserLoyalty(userId);

export const validateCheckoutOptions = async (
  userId,
  promoCode,
  pointsToRedeem,
  cartItems
) => {
  let campaign = null;
  if (promoCode) {
    campaign = await validateCampaign(promoCode, userId);
  }
  const points = Number(pointsToRedeem || 0);
  if (points > 0) {
    if (points < 100) {
      throw new ApiError(httpStatus.BAD_REQUEST, "Redeem at least 100 loyalty points.");
    }
    if (points % 100 !== 0) {
      throw new ApiError(httpStatus.BAD_REQUEST, "Loyalty points must be redeemed in blocks of 100.");
    }
    const loyalty = await promotionModel.getUserLoyalty(userId);
    if (points > loyalty.points) {
      throw new ApiError(httpStatus.BAD_REQUEST, "Not enough loyalty points.");
    }
  }
  const subtotal = cartItems.reduce(
    (sum, item) => sum + Number(item.price) * Number(item.quantity),
    0
  );
  const loyaltyDiscount = points / 100;
  const discountAmount = Number(campaign?.discountAmount || 0);
  const campaignRecord = campaign
    ? await promotionModel.findCampaignById(campaign.campaignId)
    : null;
  return {
    campaignId: campaign?.campaignId || null,
    discountType: campaignRecord?.discount_type || null,
    discountPercent: campaignRecord?.discount_type === "percent"
      ? Number(campaignRecord.discount_value)
      : null,
    discountAmount: Number(discountAmount.toFixed(2)),
    pointsToRedeem: points,
    pointsReward: Number(campaign?.pointsReward || 0),
    loyaltyDiscount: Number(loyaltyDiscount.toFixed(2)),
    subtotal: Number(subtotal.toFixed(2)),
  };
};

export const redeemPoints = async (userId, points) =>
  promotionModel.redeemPointsInTransaction(userId, points);

export const createCampaign = async (campaign) => {
  const payload = {
    ...campaign,
    code: campaign.code.trim().toUpperCase(),
  };
  try {
    return normalizeCampaign(await promotionModel.createCampaign(payload));
  } catch (error) {
    if (error.code === "23505") {
      throw new ApiError(httpStatus.CONFLICT, "Promo code already exists.");
    }
    throw error;
  }
};

export const updateCampaign = async (id, campaign) => {
  const payload = {
    ...campaign,
    ...(campaign.code ? { code: campaign.code.trim().toUpperCase() } : {}),
  };
  const updated = await promotionModel.updateCampaign(id, payload);
  if (!updated) throw new ApiError(httpStatus.NOT_FOUND, "Campaign not found.");
  return normalizeCampaign(updated);
};

export const deleteCampaign = async (id) => {
  const deleted = await promotionModel.deleteCampaign(id);
  if (!deleted) throw new ApiError(httpStatus.NOT_FOUND, "Campaign not found.");
};

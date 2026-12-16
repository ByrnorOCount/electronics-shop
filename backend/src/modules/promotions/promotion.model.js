import db from "../../config/db.js";

export const findAllCampaigns = () =>
  db("promotional_campaigns").orderBy("created_at", "desc");

export const findActiveCampaigns = () =>
  db("promotional_campaigns")
    .where({ is_active: true })
    .where("starts_at", "<=", db.raw("NOW()"))
    .andWhere((query) => {
      query.whereNull("ends_at").orWhere("ends_at", ">=", db.raw("NOW()"));
    })
    .orderBy("created_at", "desc");

export const findCampaignByCode = (code) =>
  db("promotional_campaigns").whereRaw("UPPER(code) = UPPER(?)", [code]).first();

export const findCampaignById = (id) =>
  db("promotional_campaigns").where({ id }).first();

export const createCampaign = async (campaign) => {
  const [created] = await db("promotional_campaigns")
    .insert(campaign)
    .returning("*");
  return created;
};

export const updateCampaign = async (id, campaign) => {
  const [updated] = await db("promotional_campaigns")
    .where({ id })
    .update({ ...campaign, updated_at: db.fn.now() })
    .returning("*");
  return updated;
};

export const deleteCampaign = (id) =>
  db("promotional_campaigns").where({ id }).del();

export const getUserCampaignUseCount = (campaignId, userId) =>
  db("promotional_campaign_uses")
    .where({ campaign_id: campaignId, user_id: userId })
    .count("id as count")
    .first();

export const getCartSummary = (userId) =>
  db("cart_items")
    .join("products", "cart_items.product_id", "products.id")
    .where("cart_items.user_id", userId)
    .select(
      db.raw("COALESCE(SUM(cart_items.quantity), 0) as item_count"),
      db.raw("COALESCE(SUM(cart_items.quantity * products.price), 0) as subtotal")
    )
    .first();

export const getUserLoyalty = async (userId) => {
  const [user, orderCount] = await Promise.all([
    db("users").where({ id: userId }).select("loyalty_points").first(),
    db("orders")
      .where({ user_id: userId })
      .whereNot("status", "Cancelled")
      .count("id as count")
      .first(),
  ]);
  const count = Number(orderCount?.count || 0);
  const tier = count >= 5 ? "Premium" : count >= 2 ? "Silver" : "Standard";
  return {
    points: Number(user?.loyalty_points || 0),
    tier,
  };
};

export const redeemPointsInTransaction = async (userId, points, trx) => {
  const redeem = async (query) => {
    const user = await query("users").where({ id: userId }).forUpdate().first();
    const available = Number(user?.loyalty_points || 0);
    if (points > available) {
      const error = new Error("Not enough loyalty points.");
      error.code = "INSUFFICIENT_POINTS";
      throw error;
    }
    await query("users")
      .where({ id: userId })
      .update({ loyalty_points: available - points });
    await query("loyalty_point_transactions").insert({
      user_id: userId,
      points: -points,
      type: "redeem",
      description: "Redeemed loyalty points at checkout",
    });
  };
  return trx ? redeem(trx) : db.transaction(redeem);
};

export const awardPointsInTransaction = async (
  trx,
  userId,
  orderId,
  points,
  description
) => {
  if (points <= 0) return;
  await trx("users")
    .where({ id: userId })
    .increment("loyalty_points", points);
  await trx("loyalty_point_transactions").insert({
    user_id: userId,
    order_id: orderId,
    points,
    type: "earned",
    description,
  });
};

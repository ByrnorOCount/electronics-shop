export async function seed(knex) {
  await knex("promotional_campaigns").del();
  await knex("loyalty_point_transactions").del();

  await knex("promotional_campaigns").insert([
    {
      code: "WELCOME10",
      name: "Welcome 10% Off",
      description: "Take 10% off your first electronics purchase.",
      discount_type: "percent",
      discount_value: 10,
      minimum_order_amount: 50,
      minimum_items: 1,
      eligible_tiers: JSON.stringify(["Standard", "Silver", "Premium"]),
      starts_at: new Date(Date.now() - 24 * 60 * 60 * 1000),
      ends_at: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000),
      usage_limit: 1,
      used_count: 0,
      points_reward: 50,
      is_active: true,
    },
    {
      code: "SHIPFREE",
      name: "Free Shipping",
      description: "Remove the $15 shipping fee from eligible orders.",
      discount_type: "fixed",
      discount_value: 15,
      minimum_order_amount: 75,
      minimum_items: 2,
      eligible_tiers: JSON.stringify(["Silver", "Premium"]),
      starts_at: new Date(Date.now() - 24 * 60 * 60 * 1000),
      ends_at: new Date(Date.now() + 60 * 24 * 60 * 60 * 1000),
      usage_limit: null,
      used_count: 0,
      points_reward: 25,
      is_active: true,
    },
  ]);

  await knex("users")
    .where({ role: "customer" })
    .update({ loyalty_points: 250 });
}

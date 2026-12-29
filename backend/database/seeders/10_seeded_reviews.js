/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
export async function seed(knex) {
  const reviewText = [
    "Good build quality and the product performs exactly as described.",
    "Easy to set up and it has been reliable in daily use.",
    "A solid purchase for the price, with clear and accurate specifications.",
    "Works well for its intended purpose and arrived in good condition.",
    "The performance is consistent and the interface is easy to understand.",
    "Useful, reliable and a good fit for my electronics setup.",
  ];

  const ratingText = {
    5: [
      "Excellent performance and very good overall value.",
      "Highly recommended; it works reliably and feels well designed.",
    ],
    4: [
      "Very good product with only a few minor improvements possible.",
      "Reliable performance and a worthwhile purchase.",
    ],
    3: [
      "It works as expected, but there is room for improvement.",
      "Average performance overall, with acceptable features for the price.",
    ],
    2: [
      "The setup is acceptable, but the overall experience could be better.",
      "It works, although I expected more for this price.",
    ],
    1: [
      "The product did not meet my expectations in normal use.",
      "Poor experience; it needs significant improvement.",
    ],
  };

  const products = await knex("products").select("id");
  const eligiblePurchases = await knex("order_items")
    .join("orders", "order_items.order_id", "orders.id")
    .join("users", "orders.user_id", "users.id")
    .whereRaw("LOWER(orders.status) = ?", ["delivered"])
    .where("users.role", "customer")
    .where("users.is_verified", true)
    .select(
      "order_items.product_id",
      "users.id as user_id",
    )
    .distinct();

  const eligibleByProduct = new Map();
  for (const purchase of eligiblePurchases) {
    if (!eligibleByProduct.has(purchase.product_id)) {
      eligibleByProduct.set(purchase.product_id, new Set());
    }
    eligibleByProduct.get(purchase.product_id).add(purchase.user_id);
  }

  const reviewsToInsert = [];
  for (const product of products) {
    const eligibleUsers = [...(eligibleByProduct.get(product.id) || [])];
    const reviewCount = Math.floor(Math.random() * 4);
    if (reviewCount === 0 || eligibleUsers.length === 0) continue;

    const shuffledUsers = eligibleUsers
      .map((userId) => ({ userId, sort: Math.random() }))
      .sort((a, b) => a.sort - b.sort)
      .map((entry) => entry.userId);

    const selectedUsers = shuffledUsers.slice(
      0,
      Math.min(reviewCount, shuffledUsers.length),
    );

    for (const userId of selectedUsers) {
      const rating = Math.floor(Math.random() * 5) + 1;
      const choices = ratingText[rating];
      const text = Math.random() < 0.55
        ? choices[Math.floor(Math.random() * choices.length)]
        : reviewText[Math.floor(Math.random() * reviewText.length)];

      const daysAgo = Math.floor(Math.random() * 30);
      reviewsToInsert.push({
        product_id: product.id,
        user_id: userId,
        rating,
        review: text,
        created_at: new Date(Date.now() - daysAgo * 24 * 60 * 60 * 1000),
      });
    }
  }

  if (reviewsToInsert.length > 0) {
    await knex("product_reviews").insert(reviewsToInsert);
  }

  try {
    await knex.raw(
      "SELECT setval('product_reviews_id_seq', (SELECT COALESCE(MAX(id), 1) from \"product_reviews\"));",
    );
  } catch (error) {
    console.error(
      "Could not reset 'product_reviews_id_seq' sequence. This is expected if you are not using PostgreSQL.",
      error.message,
    );
  }
}

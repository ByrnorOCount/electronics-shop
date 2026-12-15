import { afterAll, beforeAll, describe, expect, it } from "vitest";
import db from "../../src/config/db.js";

const expectedIndexes = [
  "products_category_featured_price_idx",
  "products_category_stock_idx",
  "products_stock_idx",
  "products_price_idx",
  "products_created_at_idx",
  "cart_items_user_id_idx",
  "cart_items_product_id_idx",
  "orders_user_created_at_idx",
  "orders_status_created_at_idx",
  "order_items_order_id_idx",
  "order_items_product_id_idx",
  "notifications_user_read_created_at_idx",
  "support_tickets_owner_status_created_at_idx",
  "support_tickets_status_created_at_idx",
  "support_ticket_replies_ticket_created_at_idx",
  "wishlists_user_id_idx",
  "wishlists_product_id_idx",
];

describe("database query optimization indexes", () => {
  beforeAll(() => {
    expect(db.client.config.connection.database).toBe("electronics_shop_test");
  });

  afterAll(async () => {
    await db.destroy();
  });

  it("migrates every documented query optimization index", async () => {
    const rows = await db.raw(`
      SELECT indexname
      FROM pg_indexes
      WHERE schemaname = 'public'
        AND indexname = ANY(?)
    `, [expectedIndexes]);

    const actual = new Set(rows.rows.map((row) => row.indexname));
    expect([...expectedIndexes].filter((name) => !actual.has(name))).toEqual([]);
  });

  it("runs EXPLAIN ANALYZE for representative product and ownership queries", async () => {
    const productPlan = await db.raw(`
      EXPLAIN ANALYZE
      SELECT * FROM products
      WHERE stock > 0
      ORDER BY created_at DESC
      LIMIT 20
    `);
    const cartPlan = await db.raw(`
      EXPLAIN ANALYZE
      SELECT * FROM cart_items
      WHERE user_id = 1
    `);

    expect(productPlan.rows.length).toBeGreaterThan(0);
    expect(cartPlan.rows.length).toBeGreaterThan(0);
  });
});

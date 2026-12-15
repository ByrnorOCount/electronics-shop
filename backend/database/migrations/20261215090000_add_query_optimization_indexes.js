/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
export async function up(knex) {
  await knex.schema.alterTable("products", (table) => {
    table.index(["category_id", "is_featured", "price"], "products_category_featured_price_idx");
    table.index(["category_id", "stock"], "products_category_stock_idx");
    table.index(["stock"], "products_stock_idx");
    table.index(["price"], "products_price_idx");
    table.index(["created_at"], "products_created_at_idx");
  });

  await knex.schema.alterTable("cart_items", (table) => {
    table.index(["user_id"], "cart_items_user_id_idx");
    table.index(["product_id"], "cart_items_product_id_idx");
  });

  await knex.schema.alterTable("orders", (table) => {
    table.index(["user_id", "created_at"], "orders_user_created_at_idx");
    table.index(["status", "created_at"], "orders_status_created_at_idx");
  });

  await knex.schema.alterTable("order_items", (table) => {
    table.index(["order_id"], "order_items_order_id_idx");
    table.index(["product_id"], "order_items_product_id_idx");
  });

  await knex.schema.alterTable("notifications", (table) => {
    table.index(["user_id", "is_read", "created_at"], "notifications_user_read_created_at_idx");
  });

  await knex.schema.alterTable("support_tickets", (table) => {
    table.index(["user_id", "status", "created_at"], "support_tickets_owner_status_created_at_idx");
    table.index(["status", "created_at"], "support_tickets_status_created_at_idx");
  });

  await knex.schema.alterTable("support_ticket_replies", (table) => {
    table.index(["ticket_id", "created_at"], "support_ticket_replies_ticket_created_at_idx");
  });

  await knex.schema.alterTable("wishlists", (table) => {
    table.index(["user_id"], "wishlists_user_id_idx");
    table.index(["product_id"], "wishlists_product_id_idx");
  });
}

/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
export async function down(knex) {
  const indexNames = [
    "wishlists_user_id_idx",
    "wishlists_product_id_idx",
    "support_ticket_replies_ticket_created_at_idx",
    "support_tickets_owner_status_created_at_idx",
    "support_tickets_status_created_at_idx",
    "notifications_user_read_created_at_idx",
    "order_items_order_id_idx",
    "order_items_product_id_idx",
    "orders_user_created_at_idx",
    "orders_status_created_at_idx",
    "cart_items_user_id_idx",
    "cart_items_product_id_idx",
    "products_category_featured_price_idx",
    "products_category_stock_idx",
    "products_stock_idx",
    "products_price_idx",
    "products_created_at_idx",
  ];

  for (const indexName of indexNames) {
    await knex.raw(`DROP INDEX IF EXISTS "${indexName}"`);
  }
}

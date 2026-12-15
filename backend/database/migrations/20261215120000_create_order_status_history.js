/**
 * @param {import("knex").Knex} knex
 */
export async function up(knex) {
  await knex.schema.createTable("order_status_history", (table) => {
    table.increments("id").primary();
    table
      .integer("order_id")
      .unsigned()
      .notNullable()
      .references("id")
      .inTable("orders")
      .onDelete("CASCADE");
    table.string("status").notNullable();
    table.timestamp("created_at").notNullable().defaultTo(knex.fn.now());
    table.index(["order_id", "created_at"], "order_status_history_order_created_idx");
  });

  await knex.raw(`
    INSERT INTO order_status_history (order_id, status, created_at)
    SELECT id, 'Pending', created_at
    FROM orders
  `);

  await knex.raw(`
    INSERT INTO order_status_history (order_id, status, created_at)
    SELECT id, status, COALESCE(updated_at, created_at)
    FROM orders
    WHERE LOWER(status) <> 'pending'
  `);
}

/**
 * @param {import("knex").Knex} knex
 */
export async function down(knex) {
  await knex.schema.dropTableIfExists("order_status_history");
}

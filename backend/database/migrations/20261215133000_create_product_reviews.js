/**
 * @param {import("knex").Knex} knex
 */
export async function up(knex) {
  await knex.schema.createTable("product_reviews", (table) => {
    table.increments("id").primary();
    table
      .integer("product_id")
      .unsigned()
      .notNullable()
      .references("id")
      .inTable("products")
      .onDelete("CASCADE");
    table
      .integer("user_id")
      .unsigned()
      .notNullable()
      .references("id")
      .inTable("users")
      .onDelete("CASCADE");
    table.integer("rating").notNullable();
    table.text("review").notNullable();
    table.timestamps(true, true);
    table.unique(["product_id", "user_id"]);
    table.check("rating >= 1 AND rating <= 5");
    table.index(["product_id", "created_at"], "product_reviews_product_created_idx");
  });
}

/**
 * @param {import("knex").Knex} knex
 */
export async function down(knex) {
  await knex.schema.dropTableIfExists("product_reviews");
}

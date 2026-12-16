export const up = async (knex) => {
  await knex.schema.alterTable("users", (table) => {
    table.integer("loyalty_points").notNullable().defaultTo(0);
  });

  await knex.schema.createTable("promotional_campaigns", (table) => {
    table.increments("id").primary();
    table.string("code").notNullable().unique();
    table.string("name").notNullable();
    table.text("description");
    table.string("discount_type").notNullable();
    table.decimal("discount_value", 10, 2).notNullable();
    table.decimal("minimum_order_amount", 10, 2).notNullable().defaultTo(0);
    table.integer("minimum_items").notNullable().defaultTo(0);
    table.jsonb("eligible_tiers").notNullable().defaultTo("[]");
    table.timestamp("starts_at").notNullable();
    table.timestamp("ends_at").nullable();
    table.integer("usage_limit").nullable();
    table.integer("used_count").notNullable().defaultTo(0);
    table.integer("points_reward").notNullable().defaultTo(0);
    table.boolean("is_active").notNullable().defaultTo(true);
    table.timestamps(true, true);
  });

  await knex.schema.createTable("promotional_campaign_uses", (table) => {
    table.increments("id").primary();
    table
      .integer("campaign_id")
      .notNullable()
      .references("id")
      .inTable("promotional_campaigns")
      .onDelete("CASCADE");
    table
      .integer("user_id")
      .notNullable()
      .references("id")
      .inTable("users")
      .onDelete("CASCADE");
    table
      .integer("order_id")
      .nullable()
      .references("id")
      .inTable("orders")
      .onDelete("SET NULL");
    table.decimal("discount_amount", 10, 2).notNullable();
    table.timestamps(true, true);
  });

  await knex.schema.createTable("loyalty_point_transactions", (table) => {
    table.increments("id").primary();
    table
      .integer("user_id")
      .notNullable()
      .references("id")
      .inTable("users")
      .onDelete("CASCADE");
    table
      .integer("order_id")
      .nullable()
      .references("id")
      .inTable("orders")
      .onDelete("SET NULL");
    table.integer("points").notNullable();
    table.string("type").notNullable();
    table.string("description").notNullable();
    table.timestamps(true, true);
  });
};

export const down = async (knex) => {
  await knex.schema.dropTableIfExists("loyalty_point_transactions");
  await knex.schema.dropTableIfExists("promotional_campaign_uses");
  await knex.schema.dropTableIfExists("promotional_campaigns");
  await knex.schema.alterTable("users", (table) => {
    table.dropColumn("loyalty_points");
  });
};

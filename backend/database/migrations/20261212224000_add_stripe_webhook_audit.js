/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
export const up = async (knex) => {
  await knex.schema.createTable("stripe_checkout_sessions", (table) => {
    table.string("session_id").primary();
    table
      .integer("user_id")
      .notNullable()
      .references("id")
      .inTable("users")
      .onDelete("CASCADE");
    table.string("stripe_status").nullable();
    table.string("payment_status").nullable();
    table.string("payment_intent_id").nullable();
    table.bigInteger("amount_total").nullable();
    table.string("currency", 3).nullable();
    table.string("webhook_status").notNullable().defaultTo("not_received");
    table.string("last_event_id").nullable();
    table.string("last_event_type").nullable();
    table.timestamp("last_event_at", { useTz: true }).nullable();
    table.integer("order_id").nullable().references("id").inTable("orders").onDelete("SET NULL");
    table.string("failure_code").nullable();
    table.timestamps(true, true);
  });

  await knex.schema.createTable("stripe_webhook_events", (table) => {
    table.string("event_id").primary();
    table.string("event_type").notNullable();
    table.string("session_id").nullable().index();
    table.string("payment_intent_id").nullable().index();
    table.integer("user_id").nullable().references("id").inTable("users").onDelete("SET NULL");
    table.boolean("livemode").notNullable().defaultTo(false);
    table.bigInteger("amount_total").nullable();
    table.string("currency", 3).nullable();
    table.timestamp("stripe_created_at", { useTz: true }).nullable();
    table.string("status").notNullable().defaultTo("received");
    table.string("failure_code").nullable();
    table.text("failure_message").nullable();
    table.integer("order_id").nullable().references("id").inTable("orders").onDelete("SET NULL");
    table.string("confirmation_status").nullable();
    table.integer("delivery_count").notNullable().defaultTo(1);
    table.timestamp("last_received_at", { useTz: true }).notNullable().defaultTo(knex.fn.now());
    table.timestamp("processed_at", { useTz: true }).nullable();
    table.timestamps(true, true);
  });
};

/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
export const down = async (knex) => {
  await knex.schema.dropTableIfExists("stripe_webhook_events");
  await knex.schema.dropTableIfExists("stripe_checkout_sessions");
};

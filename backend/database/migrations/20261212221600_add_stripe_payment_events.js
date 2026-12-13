/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
export const up = async (knex) => {
  await knex.schema.createTable("stripe_payment_events", (table) => {
    table.string("event_id").notNullable();
    table.string("session_id").notNullable();
    table.integer("user_id").notNullable().references("id").inTable("users").onDelete("CASCADE");
    table.integer("order_id").nullable().references("id").inTable("orders").onDelete("SET NULL");
    table
      .enu("status", ["processing", "succeeded", "failed"], {
        useNative: false,
        enumName: "stripe_payment_event_status",
      })
      .notNullable()
      .defaultTo("processing");
    table.string("failure_code").nullable();
    table.text("failure_message").nullable();
    table.jsonb("unavailable_items").nullable();
    table.timestamp("confirmation_sent_at", { useTz: true }).nullable();
    table.integer("attempt_count").notNullable().defaultTo(1);
    table.timestamps(true, true);

    table.primary(["event_id"]);
    table.unique(["session_id"]);
  });
};

/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
export const down = async (knex) => {
  await knex.schema.dropTableIfExists("stripe_payment_events");
};

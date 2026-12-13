/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
export const up = async (knex) => {
  await knex.schema.alterTable("stripe_checkout_sessions", (table) => {
    table.timestamp("last_stripe_checked_at", { useTz: true }).nullable();
  });
};

/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
export const down = async (knex) => {
  await knex.schema.alterTable("stripe_checkout_sessions", (table) => {
    table.dropColumn("last_stripe_checked_at");
  });
};

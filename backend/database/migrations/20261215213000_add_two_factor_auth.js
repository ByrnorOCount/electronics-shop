export const up = async (knex) => {
  await knex.schema.alterTable("users", (table) => {
    table.text("totp_secret").nullable();
    table.text("totp_pending_secret").nullable();
    table.boolean("totp_enabled").notNullable().defaultTo(false);
    table.jsonb("totp_recovery_codes").notNullable().defaultTo("[]");
  });

  await knex.schema.createTable("two_factor_challenges", (table) => {
    table.increments("id").primary();
    table
      .integer("user_id")
      .notNullable()
      .references("id")
      .inTable("users")
      .onDelete("CASCADE");
    table.string("challenge_hash", 64).notNullable().unique();
    table.timestamp("expires_at").notNullable();
    table.timestamps(true, true);
  });
};

export const down = async (knex) => {
  await knex.schema.dropTableIfExists("two_factor_challenges");
  await knex.schema.alterTable("users", (table) => {
    table.dropColumn("totp_recovery_codes");
    table.dropColumn("totp_enabled");
    table.dropColumn("totp_pending_secret");
    table.dropColumn("totp_secret");
  });
};

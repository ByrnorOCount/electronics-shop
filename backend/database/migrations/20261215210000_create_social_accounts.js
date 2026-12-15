export const up = async (knex) => {
  await knex.schema.createTable("social_accounts", (table) => {
    table.increments("id").primary();
    table
      .integer("user_id")
      .notNullable()
      .references("id")
      .inTable("users")
      .onDelete("CASCADE");
    table.string("provider").notNullable();
    table.string("provider_id").notNullable();
    table.timestamps(true, true);
    table.unique(["provider", "provider_id"]);
    table.unique(["user_id", "provider"]);
  });

  await knex.raw(`
    INSERT INTO social_accounts (user_id, provider, provider_id, created_at, updated_at)
    SELECT id, provider, provider_id, NOW(), NOW()
    FROM users
    WHERE provider IS NOT NULL
      AND provider <> 'local'
      AND provider_id IS NOT NULL
    ON CONFLICT DO NOTHING
  `);

  await knex.schema.createTable("oauth_link_states", (table) => {
    table.increments("id").primary();
    table.integer("user_id").notNullable()
      .references("id").inTable("users").onDelete("CASCADE");
    table.string("provider").notNullable();
    table.string("nonce_hash", 64).notNullable().unique();
    table.timestamp("expires_at").notNullable();
    table.timestamps(true, true);
  });

  await knex.schema.createTable("oauth_login_states", (table) => {
    table.increments("id").primary();
    table.string("provider").notNullable();
    table.string("nonce_hash", 64).notNullable().unique();
    table.timestamp("expires_at").notNullable();
    table.timestamps(true, true);
  });
};

export const down = (knex) => {
  return knex.schema
    .dropTableIfExists("oauth_login_states")
    .dropTableIfExists("oauth_link_states")
    .dropTableIfExists("social_accounts");
};

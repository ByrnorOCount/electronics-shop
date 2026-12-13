export function up(knex) {
  return knex.schema.alterTable("users", (table) => {
    table
      .jsonb("saved_checkout_information")
      .notNullable()
      .defaultTo(knex.raw("'[]'::jsonb"));
  });
}

export function down(knex) {
  return knex.schema.alterTable("users", (table) => {
    table.dropColumn("saved_checkout_information");
  });
}

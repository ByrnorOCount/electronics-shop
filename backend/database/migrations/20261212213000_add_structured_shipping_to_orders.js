export const up = async (knex) => {
  await knex.schema.alterTable("orders", (table) => {
    table.jsonb("shipping_address_details");
    table.jsonb("shipping_quote");
    table.string("shipping_provider").notNullable().defaultTo("local");
    table.string("ghn_order_code");
    table.string("ghn_status");
    table.timestamp("estimated_delivery", { useTz: true });
  });
};

export const down = async (knex) => {
  await knex.schema.alterTable("orders", (table) => {
    table.dropColumn("estimated_delivery");
    table.dropColumn("ghn_status");
    table.dropColumn("ghn_order_code");
    table.dropColumn("shipping_provider");
    table.dropColumn("shipping_quote");
    table.dropColumn("shipping_address_details");
  });
};

export const up = async (knex) => {
  await knex.raw("UPDATE products SET stock = 0 WHERE stock IS NULL OR stock < 0");
  await knex.raw(`
    DO $$
    BEGIN
      IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'products_stock_nonnegative'
      ) THEN
        ALTER TABLE products
          ADD CONSTRAINT products_stock_nonnegative CHECK (stock >= 0);
      END IF;
    END $$;
  `);
  await knex.raw(`
    DO $$
    BEGIN
      IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'cart_items_quantity_positive'
      ) THEN
        ALTER TABLE cart_items
          ADD CONSTRAINT cart_items_quantity_positive CHECK (quantity >= 1);
      END IF;
    END $$;
  `);
};

export const down = async (knex) => {
  await knex.raw("ALTER TABLE cart_items DROP CONSTRAINT IF EXISTS cart_items_quantity_positive");
  await knex.raw("ALTER TABLE products DROP CONSTRAINT IF EXISTS products_stock_nonnegative");
};

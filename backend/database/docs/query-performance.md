# Query Performance Verification

Run these queries against a representative development or test database after migrations.
The test database check asserts that each migration index exists; PostgreSQL may still choose
a sequential scan on a tiny table, so use seeded or production-like row counts for timings.

> **Development database note:** This check is not yet useful for measuring real index
> performance because the development database is intentionally tiny. PostgreSQL can read
> these tables in one sequential pass faster than loading an index and then fetching table
> rows. Re-run these plans only for a benchmark after seeding substantial representative data.

```sql
EXPLAIN ANALYZE
SELECT *
FROM products
WHERE stock > 0
ORDER BY created_at DESC
LIMIT 20;

EXPLAIN ANALYZE
SELECT *
FROM orders
WHERE user_id = 1
ORDER BY created_at DESC;

EXPLAIN ANALYZE
SELECT *
FROM cart_items
WHERE user_id = 1;

EXPLAIN ANALYZE
SELECT *
FROM notifications
WHERE user_id = 1 AND is_read = false
ORDER BY created_at DESC;

EXPLAIN ANALYZE
SELECT *
FROM support_tickets
WHERE user_id = 1
  AND status = 'Open'
ORDER BY created_at DESC;
```

```sql
EXPLAIN ANALYZE SELECT * FROM products WHERE stock > 0 ORDER BY created_at DESC LIMIT 20;
EXPLAIN ANALYZE SELECT * FROM orders WHERE user_id = 1 ORDER BY created_at DESC;
EXPLAIN ANALYZE SELECT * FROM cart_items WHERE user_id = 1;
EXPLAIN ANALYZE SELECT * FROM notifications WHERE user_id = 1 AND is_read = false ORDER BY created_at DESC;
EXPLAIN ANALYZE SELECT * FROM support_tickets WHERE user_id = 1 AND status = 'Open' ORDER BY created_at DESC;
```

Regression target:

- Index-backed lookup/scan plans are used for representative non-trivial row counts.
- No sequential scan is added for a small, high-cardinality lookup that is already covered by a primary or unique key.
- Execution time and row count are captured after the same cold/warm setup on a repeatable dataset.

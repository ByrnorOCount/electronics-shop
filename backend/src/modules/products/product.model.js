import db from "../../config/db.js";

/**
 * Builds a query for products with optional filters.
 * @param {object} filters - The filter criteria.
 * @param {string} [filters.search] - Search term for product name.
 * @param {string} [filters.category] - Filter by category.
 * @param {string} [filters.brand] - Filter by brand.
 * @param {boolean} [filters.is_featured] - Filter for featured products.
 * @param {number} [filters.min_price] - Minimum price.
 * @param {number} [filters.max_price] - Maximum price.
 * @param {boolean} [filters.hide_out_of_stock] - If true, only returns products with stock > 0.
 * @returns {import("knex").Knex.QueryBuilder} A Knex query builder instance.
 */
const buildQuery = (filters = {}) => {
  const query = db("products").select(
    "products.*",
    "categories.name as category_name"
  );

  query.leftJoin("categories", "products.category_id", "categories.id");

  if (filters.search && filters.search.trim() !== "") {
    query.where("products.name", "ilike", `%${filters.search}%`);
  }

  if (filters.category_id) {
    query.where({ category_id: filters.category_id });
  }

  if (filters.comparison_type) {
    query.whereRaw(
      "(products.specifications::jsonb ->> 'comparisonType') = ?",
      [filters.comparison_type],
    );
  }

  if (filters.brand) {
    query.where({ brand: filters.brand });
  }

  if (filters.is_featured) {
    query.where({ is_featured: filters.is_featured });
  }

  if (filters.min_price) {
    query.where("price", ">=", filters.min_price);
  }

  if (filters.max_price) {
    query.where("price", "<=", filters.max_price);
  }

  if (filters.hide_out_of_stock) {
    query.where("stock", ">", 0);
  }

  return query;
};

/**
 * Fetches a list of products from the database.
 * Can be filtered by various criteria and paginated.
 * @param {object} filters - The filter criteria.
 * @param {object} pagination - Pagination options.
 * @param {number} pagination.limit - Number of items per page.
 * @param {number} pagination.offset - Number of items to skip.
 * @param {object} sort - Sorting options.
 * @param {string} sort.sortBy - The column to sort by.
 * @param {string} sort.sortOrder - The sort order ('asc' or 'desc').
 * @returns {Promise<Array>} A promise that resolves to an array of products.
 */
export const find = async (filters = {}, pagination = {}, sort = {}) => {
  const query = buildQuery(filters);

  if (pagination.limit) {
    query.limit(pagination.limit);
  }
  if (pagination.offset) {
    query.offset(pagination.offset);
  }

  const { sortBy = "created_at", sortOrder = "desc" } = sort;
  const sortColumns = {
    created_at: "products.created_at",
    name: "products.name",
    price: "products.price",
    stock: "products.stock",
  };
  const sortColumn = sortColumns[sortBy] || "products.created_at";
  const normalizedSortOrder = sortOrder === "asc" ? "asc" : "desc";

  return query
    .orderBy(sortColumn, normalizedSortOrder)
    .orderBy("products.id", normalizedSortOrder);
};

/**
 * Counts the total number of products matching the filters.
 * @param {object} filters - The filter criteria.
 * @returns {Promise<number>} The total count of matching products.
 */
export const count = async (filters = {}) => {
  // Clone the query, remove existing select columns, and then apply the count.
  const query = buildQuery(filters);
  const result = await query
    .clearSelect()
    .count("products.id as total")
    .first();
  return result ? parseInt(result.total, 10) : 0;
};

/**
 * Fetches a single product by its ID from the database.
 * @param {number} id - The ID of the product to find.
 * @returns {Promise<object|undefined>} A promise that resolves to the product object or undefined if not found.
 */
export const findById = async (id) => {
  return db("products")
    .select("products.*", "categories.name as category_name")
    .leftJoin("categories", "products.category_id", "categories.id")
    .where("products.id", id)
    .first();
};

export const findReviewsByProductId = async (productId) => {
  return db("product_reviews")
    .join("users", "product_reviews.user_id", "users.id")
    .where("product_reviews.product_id", productId)
    .select(
      "product_reviews.id",
      "product_reviews.product_id",
      "product_reviews.user_id",
      "product_reviews.rating",
      "product_reviews.review",
      "product_reviews.created_at",
      "users.first_name",
      "users.last_name"
    )
    .orderBy("product_reviews.created_at", "desc");
};

export const findReviewByUserAndProduct = (productId, userId) => {
  return db("product_reviews")
    .where({ product_id: productId, user_id: userId })
    .first();
};

export const hasDeliveredPurchase = async (productId, userId) => {
  const purchase = await db("order_items")
    .join("orders", "order_items.order_id", "orders.id")
    .where({
      "order_items.product_id": productId,
      "orders.user_id": userId,
    })
    .whereRaw("LOWER(orders.status) = 'delivered'")
    .select("order_items.id")
    .first();
  return Boolean(purchase);
};

export const createReview = async (productId, userId, rating, review) => {
  const [created] = await db("product_reviews")
    .insert({ product_id: productId, user_id: userId, rating, review })
    .returning("*");
  return created;
};

/**
 * Fetches multiple products by their IDs within a transaction and locks them for update.
 * @param {Array<number>} ids - An array of product IDs.
 * @param {import("knex").Knex.Transaction} trx - The Knex transaction object.
 * @returns {Promise<Array<object>>} A promise that resolves to an array of products.
 */
export const findByIdsForUpdate = (ids, trx) => {
  return trx("products")
    .whereIn("id", ids)
    .forUpdate() // This locks the selected rows until the transaction is committed or rolled back.
    .select("*");
};

/**
 * Fetches all product categories from the database.
 * @returns {Promise<Array>} A promise that resolves to an array of category objects.
 */
export const findAllCategories = () => {
  return db("categories").orderBy("name", "asc");
};

export const findAllSubcategories = () => {
  return db("products")
    .leftJoin("categories", "products.category_id", "categories.id")
    .whereNotNull("products.specifications")
    .whereRaw("(products.specifications::jsonb ->> 'comparisonType') IS NOT NULL")
    .select(
      "products.category_id",
      "categories.name as category_name",
      db.raw(
        "products.category_id || ':' || (products.specifications::jsonb ->> 'comparisonType') as value",
      ),
      db.raw("(products.specifications::jsonb ->> 'productType') as label"),
    )
    .count("products.id as product_count")
    .groupBy(
      "products.category_id",
      "categories.name",
      db.raw("(products.specifications::jsonb ->> 'comparisonType')"),
      db.raw("(products.specifications::jsonb ->> 'productType')"),
    )
    .orderBy("categories.name")
    .orderByRaw("(products.specifications::jsonb ->> 'productType')");
};

export const findBrowsingContext = (productIds) => {
  if (!productIds.length) return Promise.resolve([]);
  return db("products")
    .whereIn("products.id", productIds)
    .join("categories", "products.category_id", "categories.id")
    .select("products.id", "products.category_id", "categories.name as category_name");
};

export const findPurchaseContext = (userId) => {
  if (!userId) return Promise.resolve([]);
  return db("order_items")
    .join("orders", "order_items.order_id", "orders.id")
    .join("products", "order_items.product_id", "products.id")
    .join("categories", "products.category_id", "categories.id")
    .where("orders.user_id", userId)
    .whereNot("orders.status", "Cancelled")
    .select(
      "order_items.product_id",
      "products.category_id",
      "categories.name as category_name"
    );
};

export const findRecommended = ({
  categoryIds = [],
  excludedIds = [],
  limit = 8,
}) => {
  const query = db("products")
    .select("products.*", "categories.name as category_name")
    .leftJoin("categories", "products.category_id", "categories.id")
    .where("products.stock", ">", 0);

  if (categoryIds.length) {
    query.whereIn("products.category_id", categoryIds);
  }
  if (excludedIds.length) {
    query.whereNotIn("products.id", excludedIds);
  }

  return query
    .orderBy("products.is_featured", "desc")
    .orderBy("products.created_at", "desc")
    .limit(limit);
};

/**
 * Finds a category by its name.
 * @param {string} name - The name of the category.
 * @returns {Promise<object|undefined>} The category object or undefined.
 */
export const findCategoryByName = (name) => {
  return db("categories").where({ name }).first();
};

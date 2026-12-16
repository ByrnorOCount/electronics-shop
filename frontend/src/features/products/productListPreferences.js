export const PRODUCT_LIST_PREFERENCES_KEY =
  "electronics-shop:product-list-preferences";
export const PRODUCTS_PER_PAGE_KEY =
  "electronics-shop:products-per-page";

export const DEFAULT_PRODUCT_LIST_PREFERENCES = {
  search: "",
  category: "",
  subcategory: "",
  sortBy: "created_at",
  sortOrder: "desc",
  hide_out_of_stock: true,
  limit: 12,
};

export function readProductListPreferences() {
  try {
    const stored = JSON.parse(
      window.localStorage.getItem(PRODUCT_LIST_PREFERENCES_KEY) || "{}",
    );
    const legacyLimit = Number(
      window.localStorage.getItem(PRODUCTS_PER_PAGE_KEY),
    );

    return {
      search:
        typeof stored.search === "string"
          ? stored.search
          : DEFAULT_PRODUCT_LIST_PREFERENCES.search,
      category:
        typeof stored.category === "string"
          ? stored.category
          : DEFAULT_PRODUCT_LIST_PREFERENCES.category,
      subcategory:
        typeof stored.subcategory === "string"
          ? stored.subcategory
          : DEFAULT_PRODUCT_LIST_PREFERENCES.subcategory,
      sortBy: ["created_at", "name", "price", "stock"].includes(stored.sortBy)
        ? stored.sortBy
        : DEFAULT_PRODUCT_LIST_PREFERENCES.sortBy,
      sortOrder: ["asc", "desc"].includes(stored.sortOrder)
        ? stored.sortOrder
        : DEFAULT_PRODUCT_LIST_PREFERENCES.sortOrder,
      hide_out_of_stock:
        typeof stored.hide_out_of_stock === "boolean"
          ? stored.hide_out_of_stock
          : DEFAULT_PRODUCT_LIST_PREFERENCES.hide_out_of_stock,
      limit: [12, 24, 48].includes(stored.limit)
        ? stored.limit
        : [12, 24, 48].includes(legacyLimit)
          ? legacyLimit
          : DEFAULT_PRODUCT_LIST_PREFERENCES.limit,
    };
  } catch {
    return { ...DEFAULT_PRODUCT_LIST_PREFERENCES };
  }
}

export function writeProductListPreferences(preferences) {
  const normalized = {
    ...DEFAULT_PRODUCT_LIST_PREFERENCES,
    ...preferences,
  };
  if (![12, 24, 48].includes(normalized.limit)) {
    normalized.limit = 12;
  }

  window.localStorage.setItem(
    PRODUCT_LIST_PREFERENCES_KEY,
    JSON.stringify(normalized),
  );
  window.localStorage.setItem(
    PRODUCTS_PER_PAGE_KEY,
    String(normalized.limit),
  );
  return normalized;
}

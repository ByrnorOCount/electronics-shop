import { beforeEach, describe, expect, it } from "vitest";
import {
  DEFAULT_PRODUCT_LIST_PREFERENCES,
  PRODUCT_LIST_PREFERENCES_KEY,
  PRODUCTS_PER_PAGE_KEY,
  readProductListPreferences,
  writeProductListPreferences,
} from "./productListPreferences";

describe("product list preferences", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("returns defaults for new customers", () => {
    expect(readProductListPreferences()).toEqual(
      DEFAULT_PRODUCT_LIST_PREFERENCES,
    );
  });

  it("stores and restores filters, sorting, and page size", () => {
    writeProductListPreferences({
      search: "raspberry",
      category: "Computers",
      subcategory: "1:single-board-computer",
      sortBy: "price",
      sortOrder: "asc",
      hide_out_of_stock: false,
      limit: 48,
    });

    expect(readProductListPreferences()).toEqual({
      search: "raspberry",
      category: "Computers",
      subcategory: "1:single-board-computer",
      sortBy: "price",
      sortOrder: "asc",
      hide_out_of_stock: false,
      limit: 48,
    });
    expect(
      window.localStorage.getItem(PRODUCT_LIST_PREFERENCES_KEY),
    ).not.toBeNull();
    expect(
      window.localStorage.getItem(PRODUCTS_PER_PAGE_KEY),
    ).toBe("48");
  });
});

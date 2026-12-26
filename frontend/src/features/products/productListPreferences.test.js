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

  it.each([12, 24, 48])("accepts valid page size %i", (limit) => {
    writeProductListPreferences({ limit });
    expect(readProductListPreferences().limit).toBe(limit);
  });

  it.each([0, 1, 10, 25, 47, 50, 100, -12, "24", null, undefined])(
    "normalizes unsupported page size %s",
    (limit) => {
      writeProductListPreferences({ limit });
      expect(readProductListPreferences().limit).toBe(12);
    },
  );

  it.each(["created_at", "name", "price", "stock"])(
    "accepts sort field %s",
    (sortBy) => {
      writeProductListPreferences({ sortBy });
      expect(readProductListPreferences().sortBy).toBe(sortBy);
    },
  );

  it.each(["invalid", "", null, 12, {}, []])(
    "normalizes unsupported sort field %j",
    (sortBy) => {
      writeProductListPreferences({ sortBy });
      expect(readProductListPreferences().sortBy).toBe("created_at");
    },
  );

  it.each(["asc", "desc"])("accepts sort order %s", (sortOrder) => {
    writeProductListPreferences({ sortOrder });
    expect(readProductListPreferences().sortOrder).toBe(sortOrder);
  });

  it.each(["ascending", "", null, 1, {}, []])(
    "normalizes unsupported sort order %j",
    (sortOrder) => {
      writeProductListPreferences({ sortOrder });
      expect(readProductListPreferences().sortOrder).toBe("desc");
    },
  );

  it.each([true, false])("restores hide-out-of-stock %s", (hide_out_of_stock) => {
    writeProductListPreferences({ hide_out_of_stock });
    expect(readProductListPreferences().hide_out_of_stock).toBe(hide_out_of_stock);
  });

  it.each(["", "raspberry", "usb", "processor", "  monitor  "])(
    "preserves string search %j",
    (search) => {
      writeProductListPreferences({ search });
      expect(readProductListPreferences().search).toBe(search);
    },
  );

  it.each(["", "Computers", "Accessories", "Components"])(
    "preserves category %j",
    (category) => {
      writeProductListPreferences({ category });
      expect(readProductListPreferences().category).toBe(category);
    },
  );

  it.each(["", "1:single-board-computer", "2:charger", "3:cable"])(
    "preserves subcategory %j",
    (subcategory) => {
      writeProductListPreferences({ subcategory });
      expect(readProductListPreferences().subcategory).toBe(subcategory);
    },
  );

  it.each([
    "not-json",
    "null",
    "[]",
    '{"sortBy":"bad","sortOrder":"bad","limit":999}',
    '{"search":12,"category":false,"subcategory":{},"hide_out_of_stock":"yes"}',
  ])("falls back safely for malformed preference JSON %s", (stored) => {
    window.localStorage.setItem(PRODUCT_LIST_PREFERENCES_KEY, stored);
    expect(readProductListPreferences()).toEqual(DEFAULT_PRODUCT_LIST_PREFERENCES);
  });

  it.each([12, 24, 48])("uses a valid legacy page size %i", (limit) => {
    window.localStorage.setItem(PRODUCTS_PER_PAGE_KEY, String(limit));
    expect(readProductListPreferences().limit).toBe(limit);
  });
});

import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../src/modules/products/product.model.js", () => ({
  count: vi.fn(),
  find: vi.fn(),
  findById: vi.fn(),
  findCategoryByName: vi.fn(),
  findAllCategories: vi.fn(),
  findBrowsingContext: vi.fn(),
  findPurchaseContext: vi.fn(),
  findRecommended: vi.fn(),
  findReviewsByProductId: vi.fn(),
  findReviewByUserAndProduct: vi.fn(),
  hasDeliveredPurchase: vi.fn(),
  createReview: vi.fn(),
}));

import * as productModel from "../../src/modules/products/product.model.js";
import * as productService from "../../src/modules/products/product.service.js";

describe("product service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("maps catalog filters and pagination to model queries", async () => {
    const products = [{ id: 1, name: "Laptop" }];
    productModel.findCategoryByName.mockResolvedValue({ id: 7, name: "Laptops" });
    productModel.count.mockResolvedValue(23);
    productModel.find.mockResolvedValue(products);

    const result = await productService.getProducts({
      search: "laptop",
      category: "Laptops",
      brand: "Contoso",
      featured: true,
      hide_out_of_stock: true,
      page: 3,
      limit: 10,
      sortBy: "price",
      sortOrder: "asc",
    });

    expect(productModel.count).toHaveBeenCalledWith({
      search: "laptop",
      category_id: 7,
      brand: "Contoso",
      is_featured: true,
      hide_out_of_stock: true,
    });
    expect(productModel.find).toHaveBeenCalledWith(
      {
        search: "laptop",
        category_id: 7,
        brand: "Contoso",
        is_featured: true,
        hide_out_of_stock: true,
      },
      { limit: 10, offset: 20 },
      { sortBy: "price", sortOrder: "asc" }
    );
    expect(result).toEqual({ products, page: 3, totalPages: 3 });
  });

  it("returns an empty listing when the requested category does not exist", async () => {
    productModel.findCategoryByName.mockResolvedValue(undefined);

    await expect(
      productService.getProducts({ category: "Unknown" })
    ).resolves.toEqual({ products: [], page: 1, totalPages: 0 });
    expect(productModel.count).not.toHaveBeenCalled();
    expect(productModel.find).not.toHaveBeenCalled();
  });

  it("raises a not-found error for a missing product", async () => {
    productModel.findById.mockResolvedValue(undefined);

    await expect(productService.getProductById("42")).rejects.toMatchObject({
      statusCode: 404,
    });
  });

  it("ranks recommendations by purchase and browsing categories", async () => {
    productModel.findBrowsingContext.mockResolvedValue([
      { id: 1, category_id: 10 },
    ]);
    productModel.findPurchaseContext.mockResolvedValue([
      { product_id: 2, category_id: 20 },
    ]);
    productModel.findRecommended
      .mockResolvedValueOnce([
        { id: 3, name: "Recommended in purchased category" },
      ])
      .mockResolvedValueOnce([
        { id: 4, name: "Featured fallback" },
      ]);

    await expect(
      productService.getRecommendations({
        viewedIds: "1,1",
        limit: 2,
        userId: 7,
      })
    ).resolves.toHaveLength(2);

    expect(productModel.findBrowsingContext).toHaveBeenCalledWith([1]);
    expect(productModel.findPurchaseContext).toHaveBeenCalledWith(7);
    expect(productModel.findRecommended).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        categoryIds: [20, 10],
        excludedIds: [1, 2],
        limit: 2,
      })
    );
  });

  it("rejects review submission when the user has not purchased the product", async () => {
    productModel.findById.mockResolvedValue({ id: 42, name: "Test Product" });
    productModel.findReviewByUserAndProduct.mockResolvedValue(undefined);
    productModel.hasDeliveredPurchase.mockResolvedValue(false);

    await expect(
      productService.submitProductReview(
        42,
        { id: 7, role: "customer", is_verified: true },
        5,
        "This product performed very well."
      )
    ).rejects.toMatchObject({ statusCode: 403 });
    expect(productModel.createReview).not.toHaveBeenCalled();
  });

  it("rejects duplicate reviews and unverified customer reviews", async () => {
    productModel.findById.mockResolvedValue({ id: 42, name: "Test Product" });
    productModel.findReviewByUserAndProduct.mockResolvedValue({ id: 9 });

    await expect(
      productService.submitProductReview(
        42,
        { id: 7, role: "customer", is_verified: true },
        4,
        "A useful and reliable product."
      )
    ).rejects.toMatchObject({ statusCode: 409 });

    await expect(
      productService.submitProductReview(
        42,
        { id: 8, role: "customer", is_verified: false },
        4,
        "A useful and reliable product."
      )
    ).rejects.toMatchObject({ statusCode: 403 });
  });

  it("creates a review for a verified delivered purchase", async () => {
    productModel.findById.mockResolvedValue({ id: 42, name: "Test Product" });
    productModel.findReviewByUserAndProduct.mockResolvedValue(undefined);
    productModel.hasDeliveredPurchase.mockResolvedValue(true);
    productModel.createReview.mockResolvedValue({
      id: 10,
      product_id: 42,
      user_id: 7,
      rating: 5,
      review: "Excellent product.",
    });

    await expect(
      productService.submitProductReview(
        42,
        { id: 7, role: "customer", is_verified: true },
        5,
        "Excellent product."
      )
    ).resolves.toMatchObject({ id: 10, rating: 5 });
    expect(productModel.createReview).toHaveBeenCalledWith(
      42,
      7,
      5,
      "Excellent product."
    );
  });

  it("returns review averages and eligible review state", async () => {
    productModel.findById.mockResolvedValue({ id: 42, name: "Test Product" });
    productModel.findReviewsByProductId.mockResolvedValue([
      { id: 1, rating: 5 },
      { id: 2, rating: 3 },
    ]);
    productModel.findReviewByUserAndProduct.mockResolvedValue(undefined);
    productModel.hasDeliveredPurchase.mockResolvedValue(true);

    await expect(
      productService.getProductReviews(
        42,
        { id: 7, role: "customer", is_verified: true }
      )
    ).resolves.toMatchObject({
      averageRating: 4,
      reviewCount: 2,
      canReview: true,
      reviewReason: null,
    });
  });
});

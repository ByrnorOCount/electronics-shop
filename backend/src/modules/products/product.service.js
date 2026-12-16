import * as productModel from "./product.model.js";
import httpStatus from "http-status";
import ApiError from "../../core/utils/ApiError.js";

/**
 * Get products with optional filtering.
 * @param {object} query - Request query object
 * @returns {Promise<Array>} list of products
 */
export const getProducts = async (query = {}) => {
  const {
    search,
    category,
    brand,
    featured,
    hide_out_of_stock,
    subcategory,
    page = 1,
    limit = 12,
    sortBy = "created_at",
    sortOrder = "desc",
  } = query;

  let categoryId;
  if (category) {
    const categoryRecord = await productModel.findCategoryByName(category);
    // If a category name is provided but not found, return no results.
    // Otherwise, use its ID for filtering.
    if (!categoryRecord) return { products: [], page: 1, totalPages: 0 };
    categoryId = categoryRecord.id;
  }

  let comparisonType = subcategory;
  if (subcategory && subcategory.includes(":")) {
    const [subcategoryCategoryId, ...comparisonTypeParts] =
      subcategory.split(":");
    const parsedCategoryId = Number(subcategoryCategoryId);
    if (Number.isInteger(parsedCategoryId) && parsedCategoryId > 0) {
      categoryId = parsedCategoryId;
    }
    comparisonType = comparisonTypeParts.join(":");
  }

  const filters = {
    search,
    category_id: categoryId,
    comparison_type: comparisonType,
    brand,
    is_featured: featured === "true" || featured === true,
    hide_out_of_stock:
      hide_out_of_stock === "true" || hide_out_of_stock === true,
  };

  const cleanFilters = Object.fromEntries(
    Object.entries(filters).filter(([, value]) => value !== undefined)
  );

  const totalProducts = await productModel.count(cleanFilters);
  const totalPages = Math.ceil(totalProducts / limit);
  const offset = (page - 1) * limit;

  const products = await productModel.find(
    cleanFilters,
    { limit, offset },
    { sortBy, sortOrder }
  );

  return {
    products,
    page: Number(page),
    totalPages,
  };
};

/**
 * Get a single product by id
 * @param {string|number} id
 * @returns {Promise<object>}
 */
export const getProductById = async (id) => {
  const parsed = Number(id);
  if (Number.isNaN(parsed)) {
    throw new ApiError(httpStatus.BAD_REQUEST, "Invalid product id");
  }

  const product = await productModel.findById(parsed);
  if (!product) {
    throw new ApiError(httpStatus.NOT_FOUND, "Product not found");
  }
  return product;
};

export const getProductReviews = async (productId, user = null) => {
  const parsedProductId = Number(productId);
  if (!Number.isInteger(parsedProductId) || parsedProductId <= 0) {
    throw new ApiError(httpStatus.BAD_REQUEST, "Invalid product id");
  }

  const product = await productModel.findById(parsedProductId);
  if (!product) {
    throw new ApiError(httpStatus.NOT_FOUND, "Product not found");
  }

  const reviews = await productModel.findReviewsByProductId(parsedProductId);
  const averageRating =
    reviews.length === 0
      ? 0
      : reviews.reduce((sum, item) => sum + Number(item.rating), 0) /
        reviews.length;

  let canReview = false;
  let reviewReason = "Sign in to write a review.";

  if (user) {
    const role = String(user.role || "").toLowerCase();
    if (role !== "customer") {
      reviewReason = "Only customer accounts can write reviews.";
    } else if (!user.is_verified) {
      reviewReason = "Verify your email before writing a review.";
    } else {
      const existingReview = await productModel.findReviewByUserAndProduct(
        parsedProductId,
        user.id
      );
      if (existingReview) {
        reviewReason = "You have already reviewed this product.";
      } else {
        const purchased = await productModel.hasDeliveredPurchase(
          parsedProductId,
          user.id
        );
        if (purchased) {
          canReview = true;
          reviewReason = null;
        } else {
          reviewReason =
            "Only verified customers who received this product can review it.";
        }
      }
    }
  }

  return {
    reviews,
    averageRating: Number(averageRating.toFixed(1)),
    reviewCount: reviews.length,
    canReview,
    reviewReason,
  };
};

export const submitProductReview = async (
  productId,
  user,
  rating,
  review
) => {
  const parsedProductId = Number(productId);
  const parsedRating = Number(rating);
  if (!Number.isInteger(parsedProductId) || parsedProductId <= 0) {
    throw new ApiError(httpStatus.BAD_REQUEST, "Invalid product id");
  }
  if (!Number.isInteger(parsedRating) || parsedRating < 1 || parsedRating > 5) {
    throw new ApiError(httpStatus.BAD_REQUEST, "Rating must be between 1 and 5.");
  }
  if (typeof review !== "string" || review.trim().length < 10) {
    throw new ApiError(
      httpStatus.BAD_REQUEST,
      "Review text must be at least 10 characters."
    );
  }
  if (review.trim().length > 2000) {
    throw new ApiError(
      httpStatus.BAD_REQUEST,
      "Review text must not exceed 2000 characters."
    );
  }
  if (String(user.role || "").toLowerCase() !== "customer") {
    throw new ApiError(
      httpStatus.FORBIDDEN,
      "Only customer accounts can write reviews."
    );
  }
  if (!user.is_verified) {
    throw new ApiError(
      httpStatus.FORBIDDEN,
      "Verify your email before writing a review."
    );
  }

  const product = await productModel.findById(parsedProductId);
  if (!product) {
    throw new ApiError(httpStatus.NOT_FOUND, "Product not found");
  }
  const existing = await productModel.findReviewByUserAndProduct(
    parsedProductId,
    user.id
  );
  if (existing) {
    throw new ApiError(
      httpStatus.CONFLICT,
      "You have already reviewed this product."
    );
  }
  const purchased = await productModel.hasDeliveredPurchase(
    parsedProductId,
    user.id
  );
  if (!purchased) {
    throw new ApiError(
      httpStatus.FORBIDDEN,
      "Only verified customers who received this product can review it."
    );
  }

  return productModel.createReview(
    parsedProductId,
    user.id,
    parsedRating,
    review.trim()
  );
};

/**
 * Get all product categories
 */
export const getProductCategories = async () => {
  return productModel.findAllCategories();
};

export const getProductSubcategories = async () => {
  return productModel.findAllSubcategories();
};

export const getRecommendations = async ({
  viewedIds,
  limit = 8,
  userId,
} = {}) => {
  const parsedLimit = Math.min(Number(limit) || 8, 20);
  const parsedViewedIds = String(viewedIds || "")
    .split(",")
    .map(Number)
    .filter((id) => Number.isInteger(id) && id > 0);
  const uniqueViewedIds = [...new Set(parsedViewedIds)];

  const browsingContext = await productModel.findBrowsingContext(uniqueViewedIds);
  const purchaseContext = await productModel.findPurchaseContext(userId);

  const categoryScores = new Map();
  browsingContext.forEach((item) => {
    if (item.category_id) {
      categoryScores.set(
        item.category_id,
        (categoryScores.get(item.category_id) || 0) + 2
      );
    }
  });
  purchaseContext.forEach((item) => {
    if (item.category_id) {
      categoryScores.set(
        item.category_id,
        (categoryScores.get(item.category_id) || 0) + 3
      );
    }
  });

  const categoryIds = [...categoryScores.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([categoryId]) => categoryId);
  const excludedIds = new Set([
    ...uniqueViewedIds,
    ...purchaseContext.map((item) => item.product_id),
  ]);

  const personalized = await productModel.findRecommended({
    categoryIds,
    excludedIds: [...excludedIds],
    limit: parsedLimit,
  });

  if (personalized.length >= parsedLimit) {
    return personalized;
  }

  const seenIds = new Set([
    ...personalized.map((product) => product.id),
    ...excludedIds,
  ]);
  const fallback = await productModel.findRecommended({
    categoryIds: [],
    excludedIds: [...seenIds],
    limit: parsedLimit - personalized.length,
  });

  return [...personalized, ...fallback];
};

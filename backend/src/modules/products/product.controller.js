import * as productService from "./product.service.js";
import httpStatus from "http-status";
import ApiResponse from "../../core/utils/ApiResponse.js";

/**
 * @summary Get all products
 * @route GET /api/products
 * @access Public
 */
export const getProducts = async (req, res, next) => {
  try {
    const result = await productService.getProducts(req.query);
    res
      .status(httpStatus.OK)
      .json(
        new ApiResponse(
          httpStatus.OK,
          result,
          "Products retrieved successfully."
        )
      );
  } catch (error) {
    next(error);
  }
};

/**
 * @summary Get a single product by id
 * @route GET /api/products/:id
 * @access Public
 */
export const getProductById = async (req, res, next) => {
  try {
    const product = await productService.getProductById(req.params.id);
    res
      .status(httpStatus.OK)
      .json(
        new ApiResponse(
          httpStatus.OK,
          product,
          "Product retrieved successfully."
        )
      );
  } catch (error) {
    next(error);
  }
};

/**
 * @summary Get all product categories
 * @route GET /api/products/categories
 * @access Public
 */
export const getProductCategories = async (req, res, next) => {
  try {
    const categories = await productService.getProductCategories();
    res
      .status(httpStatus.OK)
      .json(
        new ApiResponse(
          httpStatus.OK,
          categories,
          "Categories retrieved successfully."
        )
      );
  } catch (error) {
    next(error);
  }
};

export const getProductSubcategories = async (req, res, next) => {
  try {
    const subcategories =
      await productService.getProductSubcategories();
    res
      .status(httpStatus.OK)
      .json(
        new ApiResponse(
          httpStatus.OK,
          subcategories,
          "Product subcategories retrieved successfully.",
        ),
      );
  } catch (error) {
    next(error);
  }
};

export const getRecommendations = async (req, res, next) => {
  try {
    const products = await productService.getRecommendations({
      viewedIds: req.query.viewedIds,
      limit: req.query.limit,
      userId: req.user?.id,
    });
    res
      .status(httpStatus.OK)
      .json(new ApiResponse(httpStatus.OK, products, "Recommendations retrieved."));
  } catch (error) {
    next(error);
  }
};

export const getProductReviews = async (req, res, next) => {
  try {
    const result = await productService.getProductReviews(
      req.params.id,
      req.user || null
    );
    res.status(httpStatus.OK).json(new ApiResponse(httpStatus.OK, result));
  } catch (error) {
    next(error);
  }
};

export const submitProductReview = async (req, res, next) => {
  try {
    const review = await productService.submitProductReview(
      req.params.id,
      req.user,
      req.body.rating,
      req.body.review
    );
    res
      .status(httpStatus.CREATED)
      .json(new ApiResponse(httpStatus.CREATED, review, "Review submitted."));
  } catch (error) {
    next(error);
  }
};

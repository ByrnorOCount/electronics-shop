import { Router } from "express";
import {
  getProducts,
  getProductById,
  getProductCategories,
  getProductSubcategories,
} from "./product.controller.js";
import validate from "../../core/middlewares/validation.middleware.js";
import * as productValidation from "./product.validation.js";
import {
  authenticate,
  isAuthenticated,
} from "../../core/middlewares/auth.middleware.js";
import {
  getProductReviews,
  submitProductReview,
  getRecommendations,
} from "./product.controller.js";

const router = Router();

// GET /api/products - Get all products with optional filters
router.get("/", validate(productValidation.getProducts), getProducts);

// GET /api/products/categories - Get all product categories
router.get("/categories", getProductCategories);

// GET /api/products/subcategories - Get comparison subcategories
router.get("/subcategories", getProductSubcategories);

// GET /api/products/recommendations - Personalized product suggestions
router.get(
  "/recommendations",
  authenticate,
  validate(productValidation.getRecommendations),
  getRecommendations
);

// GET /api/products/:id - Get a single product by ID
router.get("/:id", validate(productValidation.getProductById), getProductById);

router.get(
  "/:id/reviews",
  authenticate,
  validate(productValidation.getProductReviews),
  getProductReviews
);

router.post(
  "/:id/reviews",
  authenticate,
  isAuthenticated,
  validate(productValidation.submitProductReview),
  submitProductReview
);

export default router;

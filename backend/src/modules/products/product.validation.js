import Joi from "joi";

export const getProducts = {
  query: Joi.object().keys({
    search: Joi.string().allow("", null),
    category: Joi.string(),
    brand: Joi.string(),
    featured: Joi.alternatives().try(
      Joi.boolean(),
      Joi.string().valid("true", "false")
    ),
    hide_out_of_stock: Joi.alternatives().try(
      Joi.boolean(),
      Joi.string().valid("true", "false")
    ),
    subcategory: Joi.string(),
    limit: Joi.number().integer().min(1).max(50),
    page: Joi.number().integer().min(1),
    sortBy: Joi.string().valid("name", "price", "stock", "created_at"),
    sortOrder: Joi.string().valid("asc", "desc"),
  }),
};

export const getProductById = {
  params: Joi.object().keys({
    id: Joi.number().integer().required(),
  }),
};

export const getRecommendations = {
  query: Joi.object().keys({
    viewedIds: Joi.string()
      .pattern(/^\d+(,\d+)*$/)
      .max(200),
    limit: Joi.number().integer().min(1).max(20),
  }),
};

export const getProductReviews = {
  params: Joi.object().keys({
    id: Joi.number().integer().positive().required(),
  }),
};

export const submitProductReview = {
  params: Joi.object().keys({
    id: Joi.number().integer().positive().required(),
  }),
  body: Joi.object().keys({
    rating: Joi.number().integer().min(1).max(5).required(),
    review: Joi.string().trim().min(10).max(2000).required(),
  }),
};

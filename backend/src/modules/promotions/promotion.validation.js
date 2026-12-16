import Joi from "joi";

export const validateCode = {
  body: Joi.object({
    code: Joi.string().trim().uppercase().min(3).max(32).required(),
  }),
};

const campaignBody = {
  code: Joi.string().trim().uppercase().min(3).max(32).required(),
  name: Joi.string().trim().min(2).max(255).required(),
  description: Joi.string().allow("").max(2000),
  discount_type: Joi.string().valid("percent", "fixed").required(),
  discount_value: Joi.number().positive().required(),
  minimum_order_amount: Joi.number().min(0).default(0),
  minimum_items: Joi.number().integer().min(0).default(0),
  eligible_tiers: Joi.array().items(Joi.string().valid("Standard", "Silver", "Premium")).default([]),
  starts_at: Joi.date().iso().required(),
  ends_at: Joi.date().iso().allow(null),
  usage_limit: Joi.number().integer().positive().allow(null),
  points_reward: Joi.number().integer().min(0).default(0),
  is_active: Joi.boolean().default(true),
};

export const createCampaign = { body: Joi.object(campaignBody) };

export const updateCampaign = {
  params: Joi.object({
    campaignId: Joi.number().integer().positive().required(),
  }),
  body: Joi.object({
    code: Joi.string().trim().uppercase().min(3).max(32),
    name: Joi.string().trim().min(2).max(255),
    description: Joi.string().allow("").max(2000),
    discount_type: Joi.string().valid("percent", "fixed"),
    discount_value: Joi.number().positive(),
    minimum_order_amount: Joi.number().min(0),
    minimum_items: Joi.number().integer().min(0),
    eligible_tiers: Joi.array().items(Joi.string().valid("Standard", "Silver", "Premium")),
    starts_at: Joi.date().iso(),
    ends_at: Joi.date().iso().allow(null),
    usage_limit: Joi.number().integer().positive().allow(null),
    points_reward: Joi.number().integer().min(0),
    is_active: Joi.boolean(),
  }).min(1),
};

export const campaignId = {
  params: Joi.object({
    campaignId: Joi.number().integer().positive().required(),
  }),
};

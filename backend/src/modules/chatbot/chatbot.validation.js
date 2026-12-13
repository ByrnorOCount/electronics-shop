import Joi from "joi";
import env from "../../config/env.js";

export const chat = {
  body: Joi.object({
    message: Joi.string().trim().min(1).max(env.CHATBOT_MAX_MESSAGE_LENGTH).required(),
    productId: Joi.number().integer().positive(),
    history: Joi.array()
      .items(
        Joi.object({
          role: Joi.string().valid("user", "assistant").required(),
          content: Joi.string()
            .trim()
            .min(1)
            .max(env.CHATBOT_MAX_HISTORY_CONTENT_LENGTH)
            .required(),
        }).unknown(false),
      )
      .max(env.CHATBOT_MAX_HISTORY)
      .default([]),
  }).unknown(false),
};

import Joi from "joi";

const deliveryZone = Joi.string()
  .valid("local", "nearby", "regional", "remote")
  .default("local");

const shippingAddress = Joi.object({
  recipientName: Joi.string().trim().min(2).max(100).required(),
  recipientPhone: Joi.string()
    .trim()
    .pattern(/^[+0-9][0-9\s.-]{6,24}$/)
    .required(),
  street: Joi.string().trim().min(3).max(200).required(),
  provinceId: Joi.number().integer().positive().required(),
  wardId: Joi.number().integer().positive().required(),
}).unknown(false);

export const createOrder = {
  body: Joi.object({
    address: shippingAddress.required(),
    zone: deliveryZone,
    paymentMethod: Joi.string().valid("cod").required().messages({
      "any.only":
        'This endpoint only supports "cod" (Cash on Delivery). For online payments, please use the create-payment-session endpoint.',
    }),
    otp: Joi.string().length(6).pattern(/^\d+$/).required(),
    promoCode: Joi.string().trim().uppercase().min(3).max(32).allow(null, ""),
    pointsToRedeem: Joi.number().integer().min(100).allow(0),
  }),
};

export const createPaymentSession = {
  body: Joi.object({
    paymentMethod: Joi.string().valid("stripe").required(),
    address: shippingAddress.required(),
    zone: deliveryZone,
    promoCode: Joi.string().trim().uppercase().min(3).max(32).allow(null, ""),
    pointsToRedeem: Joi.number().integer().min(100).allow(0),
  }),
};

export const preflight = {
  body: Joi.object({
    zone: deliveryZone,
  }),
};

export const getOrders = {
  // No validation needed for this route
};

export const reorder = {
  params: Joi.object({
    orderId: Joi.number().integer().positive().required(),
  }),
};

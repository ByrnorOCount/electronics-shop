import Joi from "joi";

const deliveryZone = Joi.string().valid(
  "local",
  "nearby",
  "regional",
  "remote"
);

const address = Joi.object({
  recipientName: Joi.string().trim().min(2).max(100).required(),
  recipientPhone: Joi.string()
    .trim()
    .pattern(/^[+0-9][0-9\s.-]{6,24}$/)
    .required(),
  street: Joi.string().trim().min(3).max(200).required(),
  provinceId: Joi.number().integer().positive().required(),
  wardId: Joi.number().integer().positive().required(),
}).unknown(false);

export const calculateFee = {
  body: Joi.object({
    address: address.required(),
    zone: deliveryZone.default("local"),
  }),
};

export const provinceWards = {
  params: Joi.object({
    provinceId: Joi.number().integer().positive().required(),
  }),
};

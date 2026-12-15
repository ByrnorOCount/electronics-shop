import Joi from "joi";

const register = {
  body: Joi.object().keys({
    first_name: Joi.string().required(),
    last_name: Joi.string().required(),
    email: Joi.string().email().required(),
    password: Joi.string().min(8).required(),
  }),
};

const login = {
  body: Joi.object().keys({
    email: Joi.string().email().required(),
    password: Joi.string().required(),
  }),
};

const twoFactorCode = {
  body: Joi.object().keys({
    code: Joi.string().pattern(/^\d{6}$/).required(),
  }),
};

const verifyTwoFactor = {
  body: Joi.object().keys({
    challenge: Joi.string().hex().length(64).required(),
    code: Joi.string().pattern(/^\d{6}$/),
    recoveryCode: Joi.string().pattern(/^[A-Za-z0-9-]{10,}$/),
  }).or("code", "recoveryCode"),
};

const disableTwoFactor = {
  body: Joi.object().keys({
    code: Joi.string().pattern(/^\d{6}$/),
    recoveryCode: Joi.string().pattern(/^[A-Za-z0-9-]{10,}$/),
  }).or("code", "recoveryCode"),
};

export default {
  register,
  login,
  twoFactorCode,
  verifyTwoFactor,
  disableTwoFactor,
};

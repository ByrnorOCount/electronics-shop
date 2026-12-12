import express from "express";
import {
  calculateFee,
  getProvider,
  getProvinces,
  getWardsByProvince,
} from "./shipping.controller.js";
import {
  authenticate,
  isAuthenticated,
} from "../../core/middlewares/auth.middleware.js";
import validate from "../../core/middlewares/validation.middleware.js";
import * as shippingValidation from "./shipping.validation.js";

const router = express.Router();

router.use(authenticate, isAuthenticated);

router.get("/provider", getProvider);
router.get("/provinces", getProvinces);
router.get(
  "/provinces/:provinceId/wards",
  validate(shippingValidation.provinceWards),
  getWardsByProvince
);
router.post(
  "/calculate-fee",
  validate(shippingValidation.calculateFee),
  calculateFee
);

export default router;

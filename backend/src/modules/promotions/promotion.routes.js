import express from "express";
import validate from "../../core/middlewares/validation.middleware.js";
import {
  authenticate,
  isAuthenticated,
  isAdmin,
} from "../../core/middlewares/auth.middleware.js";
import * as controller from "./promotion.controller.js";
import * as validation from "./promotion.validation.js";

const router = express.Router();

router.get("/active", controller.getActiveCampaigns);
router.post(
  "/validate",
  authenticate,
  isAuthenticated,
  validate(validation.validateCode),
  controller.validateCampaign
);
router.get(
  "/loyalty",
  authenticate,
  isAuthenticated,
  controller.getLoyaltyStatus
);

router.use(authenticate, isAuthenticated, isAdmin);
router
  .route("/campaigns")
  .get(controller.getAllCampaigns)
  .post(validate(validation.createCampaign), controller.createCampaign);
router
  .route("/campaigns/:campaignId")
  .put(validate(validation.updateCampaign), controller.updateCampaign)
  .delete(validate(validation.campaignId), controller.deleteCampaign);

export default router;

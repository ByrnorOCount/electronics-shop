import { Router } from "express";
import validate from "../../core/middlewares/validation.middleware.js";
import * as chatbotController from "./chatbot.controller.js";
import * as chatbotValidation from "./chatbot.validation.js";
import env from "../../config/env.js";
import { authenticate } from "../../core/middlewares/auth.middleware.js";
import httpStatus from "http-status";
import ApiError from "../../core/utils/ApiError.js";

const router = Router();
const requestWindows = new Map();

router.use(authenticate);
router.get("/health", chatbotController.health);

router.use((req, res, next) => {
  const key = req.user?.id ? `user:${req.user.id}` : `ip:${req.ip}`;
  const now = Date.now();
  const existing = requestWindows.get(key);
  const window = existing && now - existing.startedAt < env.CHATBOT_RATE_LIMIT_WINDOW_MS
    ? existing
    : { startedAt: now, count: 0 };
  window.count += 1;
  requestWindows.set(key, window);
  if (window.count > env.CHATBOT_RATE_LIMIT_MAX) {
    return next(
      new ApiError(
        httpStatus.TOO_MANY_REQUESTS,
        "Too many assistant requests. Please wait a moment and try again.",
      ),
    );
  }
  next();
});

router.post("/", validate(chatbotValidation.chat), chatbotController.chat);

export default router;
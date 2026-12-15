import express from "express";
import passport from "passport";
import {
  register,
  login,
  socialAuthCallback,
  logout,
  getSocialAccounts,
  unlinkSocialAccount,
  socialAccountLinkCallback,
  getTwoFactorStatus,
  setupTwoFactor,
  enableTwoFactor,
  disableTwoFactor,
  verifyTwoFactor,
} from "./auth.controller.js";
import validate from "../../core/middlewares/validation.middleware.js";
import authValidation from "./auth.validation.js";
import env from "../../config/env.js";
import {
  authenticate,
  isAuthenticated,
} from "../../core/middlewares/auth.middleware.js";
import * as authService from "./auth.service.js";

const router = express.Router();

// --- Local Authentication ---
router.post("/register", validate(authValidation.register), register);
router.post("/login", validate(authValidation.login), login);
router.post(
  "/2fa/verify",
  validate(authValidation.verifyTwoFactor),
  verifyTwoFactor
);

// --- Logout ---
router.post("/logout", logout);

router.get(
  "/2fa/status",
  authenticate,
  isAuthenticated,
  getTwoFactorStatus
);
router.post(
  "/2fa/setup",
  authenticate,
  isAuthenticated,
  setupTwoFactor
);
router.post(
  "/2fa/enable",
  authenticate,
  isAuthenticated,
  validate(authValidation.twoFactorCode),
  enableTwoFactor
);
router.post(
  "/2fa/disable",
  authenticate,
  isAuthenticated,
  validate(authValidation.disableTwoFactor),
  disableTwoFactor
);

// --- Social Login Routes ---

router.get("/google", async (req, res, next) => {
  try {
    const state = await authService.createSocialLoginState("google");
    res.cookie("oauth_login_state", state, {
      httpOnly: true,
      secure: env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 10 * 60 * 1000,
    });
    passport.authenticate("google", {
      scope: ["profile", "email"],
      state,
      session: false,
    })(req, res, next);
  } catch (error) {
    next(error);
  }
});

/**
 * @route   GET /api/auth/google/callback
 * @desc    The callback URL that Google redirects to.
 */
router.get(
  "/google/callback",
  passport.authenticate("google", {
    failureRedirect: `${env.FRONTEND_URL}/login?error=social`, // Redirect to login page on failure
    session: false,
  }),
  socialAuthCallback // Use the new controller function
);

router.get("/facebook", async (req, res, next) => {
  try {
    const state = await authService.createSocialLoginState("facebook");
    res.cookie("oauth_login_state", state, {
      httpOnly: true,
      secure: env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 10 * 60 * 1000,
    });
    passport.authenticate("facebook", {
      state,
      scope: ["email"],
      session: false,
    })(req, res, next);
  } catch (error) {
    next(error);
  }
});

/**
 * @route   GET /api/auth/facebook/callback
 * @desc    The callback URL that Facebook redirects to.
 */
router.get(
  "/facebook/callback",
  passport.authenticate("facebook", {
    failureRedirect: `${env.FRONTEND_URL}/login?error=social`,
    session: false,
  }),
  socialAuthCallback // Use the new controller function
);

router.get(
  "/social-accounts",
  authenticate,
  isAuthenticated,
  getSocialAccounts
);

router.delete(
  "/social-accounts/:provider",
  authenticate,
  isAuthenticated,
  unlinkSocialAccount
);

router.get(
  "/google/link",
  authenticate,
  isAuthenticated,
  async (req, res, next) => {
    try {
    const state = await authService.createSocialLinkState(req.user.id, "google");
    res.cookie("oauth_link_state", state, {
      httpOnly: true,
      secure: env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 10 * 60 * 1000,
    });
    passport.authenticate("google-link", {
      scope: ["profile", "email"],
      state,
      session: false,
    })(req, res, next);
    } catch (error) {
      next(error);
    }
  }
);

router.get(
  "/google/link/callback",
  passport.authenticate("google-link", {
    failureRedirect: `${env.FRONTEND_URL}/settings?social_link=error`,
    session: false,
  }),
  socialAccountLinkCallback
);

router.get(
  "/facebook/link",
  authenticate,
  isAuthenticated,
  async (req, res, next) => {
    try {
    const state = await authService.createSocialLinkState(req.user.id, "facebook");
    res.cookie("oauth_link_state", state, {
      httpOnly: true,
      secure: env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 10 * 60 * 1000,
    });
    passport.authenticate("facebook-link", {
      scope: ["email"],
      state,
      session: false,
    })(req, res, next);
    } catch (error) {
      next(error);
    }
  }
);

router.get(
  "/facebook/link/callback",
  passport.authenticate("facebook-link", {
    failureRedirect: `${env.FRONTEND_URL}/settings?social_link=error`,
    session: false,
  }),
  socialAccountLinkCallback
);

export default router;

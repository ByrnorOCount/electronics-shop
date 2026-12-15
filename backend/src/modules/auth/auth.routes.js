import express from "express";
import passport from "passport";
import {
  useGoogleStrategy,
  useFacebookStrategy,
  useGoogleLinkStrategy,
  useFacebookLinkStrategy,
} from "../../config/passport.js";
import {
  register,
  login,
  socialAuthCallback,
  logout,
  getSocialAccounts,
  unlinkSocialAccount,
  socialAccountLinkCallback,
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

// --- Logout ---
router.post("/logout", logout);

// --- Social Login Routes ---

// Google OAuth - Initialize strategy just-in-time
router.get("/google", (req, res, next) => {
  useGoogleStrategy();
  passport.authenticate("google", {
    scope: ["profile", "email"],
    session: false,
  })(req, res, next);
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

// Facebook OAuth - Initialize strategy just-in-time
router.get("/facebook", (req, res, next) => {
  useFacebookStrategy();
  passport.authenticate("facebook", { session: false })(req, res, next);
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
    useGoogleLinkStrategy();
    const state = await authService.createSocialLinkState(req.user.id, "google");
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
    useFacebookLinkStrategy();
    const state = await authService.createSocialLinkState(req.user.id, "facebook");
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

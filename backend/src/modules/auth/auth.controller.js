import * as authService from "./auth.service.js";
import httpStatus from "http-status";
import ApiResponse from "../../core/utils/ApiResponse.js";
import logger from "../../config/logger.js";
import env from "../../config/env.js";

/**
 * @route POST /api/auth/register
 */
export const register = async (req, res, next) => {
  try {
    const user = await authService.register(req.body);
    // In a real app, you would now trigger an email verification flow.
    const { password_hash, ...userWithoutPassword } = user;
    res
      .status(httpStatus.CREATED)
      .json(
        new ApiResponse(
          httpStatus.CREATED,
          userWithoutPassword,
          "Registration successful. Please check your email to verify your account."
        )
      );
  } catch (error) {
    next(error);
  }
};

/**
 * @route POST /api/auth/login
 */
export const login = async (req, res, next) => {
  const { email, password } = req.body;
  try {
    const result = await authService.login(email, password);
    if (result.twoFactorRequired) {
      return res
        .status(httpStatus.OK)
        .json(
          new ApiResponse(
            httpStatus.OK,
            result,
            "Two-factor authentication required."
          )
        );
    }
    const { user, token } = result;
    res
      .status(httpStatus.OK)
      .json(
        new ApiResponse(httpStatus.OK, { user, token }, "Login successful.")
      );
  } catch (error) {
    next(error);
  }
};

/**
 * Handles the redirect from social login providers.
 * This controller is hit after the passport middleware has successfully authenticated the user.
 */
export const socialAuthCallback = async (req, res, next) => {
  try {
    res.clearCookie("oauth_login_state");
    // The passport middleware attaches the user profile to req.user.
    // The service layer handles finding/creating the user and generating the token.
    const result = await authService.handleSocialLogin(req.user);
    if (result.twoFactorRequired) {
      return res.redirect(
        `${env.FRONTEND_URL}/login?status=2fa&challenge=${encodeURIComponent(result.challenge)}`
      );
    }
    const { token } = result;

    // Set the token in a secure, httpOnly cookie for the browser.
    res.cookie("jwt", token, {
      httpOnly: true,
      secure: env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 24 * 60 * 60 * 1000, // 1 day
    });

    // Redirect to the frontend login page with a success status.
    // This is the critical step that tells the frontend to fetch the user's
    // profile and finalize the login state.
    logger.info(
      `Social login successful for user ID: ${req.user.id}. Redirecting to frontend.`
    );
    res.redirect(`${env.FRONTEND_URL}/login?status=success`);
  } catch (error) {
    // If anything goes wrong, redirect to the login page with an error.
    logger.error("Social login error:", error);
    res.redirect(`${env.FRONTEND_URL}/login?error=social_login_failed`);
  }
};

/**
 * @route POST /api/auth/logout
 */
export const logout = (req, res, next) => {
  // Clear the authentication token cookie (used for social login sessions).
  res.clearCookie("jwt");

  // Also clear the CSRF token cookie for a complete and secure logout.
  res.clearCookie("XSRF-TOKEN", { path: "/" });

  // If using passport sessions, this would be the way to log out.
  req.logout((err) => {
    if (err) {
      return next(err);
    }
    res
      .status(httpStatus.OK)
      .json(new ApiResponse(httpStatus.OK, null, "Logged out successfully"));
  });
};

export const getSocialAccounts = async (req, res, next) => {
  try {
    const accounts = await authService.getSocialAccounts(req.user.id);
    res
      .status(httpStatus.OK)
      .json(new ApiResponse(httpStatus.OK, accounts));
  } catch (error) {
    next(error);
  }
};

export const unlinkSocialAccount = async (req, res, next) => {
  try {
    await authService.unlinkSocialAccount(req.user.id, req.params.provider);
    res
      .status(httpStatus.OK)
      .json(new ApiResponse(httpStatus.OK, null, "Social account unlinked."));
  } catch (error) {
    next(error);
  }
};

export const getTwoFactorStatus = async (req, res, next) => {
  try {
    const status = await authService.getTwoFactorStatus(req.user.id);
    res.status(httpStatus.OK).json(new ApiResponse(httpStatus.OK, status));
  } catch (error) {
    next(error);
  }
};

export const setupTwoFactor = async (req, res, next) => {
  try {
    const setup = await authService.setupTwoFactor(req.user.id);
    res.status(httpStatus.OK).json(new ApiResponse(httpStatus.OK, setup));
  } catch (error) {
    next(error);
  }
};

export const enableTwoFactor = async (req, res, next) => {
  try {
    const result = await authService.enableTwoFactor(req.user.id, req.body.code);
    res
      .status(httpStatus.OK)
      .json(new ApiResponse(httpStatus.OK, result, "Two-factor authentication enabled."));
  } catch (error) {
    next(error);
  }
};

export const disableTwoFactor = async (req, res, next) => {
  try {
    await authService.disableTwoFactor(
      req.user.id,
      req.body.code,
      req.body.recoveryCode
    );
    res
      .status(httpStatus.OK)
      .json(new ApiResponse(httpStatus.OK, null, "Two-factor authentication disabled."));
  } catch (error) {
    next(error);
  }
};

export const verifyTwoFactor = async (req, res, next) => {
  try {
    const { user, token } = await authService.verifyTwoFactorChallenge(
      req.body.challenge,
      req.body.code,
      req.body.recoveryCode
    );
    res
      .status(httpStatus.OK)
      .json(
        new ApiResponse(httpStatus.OK, { user, token }, "Login successful.")
      );
  } catch (error) {
    next(error);
  }
};

export const socialAccountLinkCallback = async (req, res, next) => {
  try {
    res.clearCookie("oauth_link_state");
    const { token } = await authService.handleSocialLogin(req.user);
    res.cookie("jwt", token, {
      httpOnly: true,
      secure: env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 24 * 60 * 60 * 1000,
    });
    res.redirect(`${env.FRONTEND_URL}/settings?social_link=success`);
  } catch (error) {
    logger.error("Social account linking callback failed:", error);
    res.redirect(`${env.FRONTEND_URL}/settings?social_link=error`);
  }
};

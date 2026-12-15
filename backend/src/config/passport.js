import passport from "passport";
import { Strategy as GoogleStrategy } from "passport-google-oauth20";
import { Strategy as FacebookStrategy } from "passport-facebook";
import db from "./db.js";
import env from "./env.js";
import logger from "./logger.js";
import jwt from "jsonwebtoken";
import * as authModel from "../modules/auth/auth.model.js";

export const providerEmailVerified = (provider, profile) => {
  if (provider === "google") {
    return (
      profile._json?.email_verified === true ||
      profile.emails?.[0]?.verified === true
    );
  }
  if (provider === "facebook") {
    return (
      profile._json?.verified === true ||
      profile.emails?.[0]?.verified === true
    );
  }
  return false;
};

/**
 * A generic function to find or create a user from a social provider.
 * @param {string} provider - The name of the provider (e.g., 'google', 'facebook').
 * @param {object} profile - The profile object from Passport.
 * @param {function} done - The Passport done callback.
 */
export const findOrCreateUser = async (provider, profile, done) => {
  logger.debug(`[Passport] Received profile from ${provider}`, {
    provider: provider,
    id: profile.id,
    displayName: profile.displayName,
    emails: profile.emails,
  });
  let email =
    profile.emails && profile.emails[0] ? profile.emails[0].value : null;
  const providerId = profile.id;
  if (!email) {
    logger.error(`[Passport] '${provider}' did not return an email address.`, {
      profile,
    });
    return done(
      new Error(`'${provider}' did not return an email address.`),
      null
    );
  }

  try {
    if (!providerEmailVerified(provider, profile)) {
      return done(
        new Error("The social provider did not verify this email address."),
        null
      );
    }
    const user = await authModel.findOrCreateSocialUser({
      provider,
      providerId,
      email,
      firstName:
        profile.name?.givenName ||
        profile.displayName?.split(" ")[0] ||
        "User",
      lastName:
        profile.name?.familyName ||
        profile.displayName?.split(" ").slice(1).join(" ") ||
        ".",
    });
    logger.info("[Passport] Resolved social login user.", {
      userId: user.id,
      provider,
    });
    return done(null, user);
  } catch (error) {
    logger.error(`Error in Passport ${provider} Strategy:`, error);
    return done(error, null);
  }
};

/**
 * Configures and registers the Google OAuth 2.0 strategy with Passport.
 * This function should be called only by the route that needs it.
 */
export const useGoogleStrategy = () => {
  passport.use(
    new GoogleStrategy(
      {
        clientID: env.GOOGLE_CLIENT_ID,
        clientSecret: env.GOOGLE_CLIENT_SECRET,
        callbackURL: `${env.BACKEND_URL}/api/auth/google/callback`,
        proxy: true,
        passReqToCallback: true,
      },
      async (req, accessToken, refreshToken, profile, done) => {
        try {
          await consumeLoginState(req, "google");
          await findOrCreateUser("google", profile, done);
        } catch (error) {
          done(error, null);
        }
      }
    )
  );
};

/**
 * Configures and registers the Facebook strategy with Passport.
 * This function should be called only by the route that needs it.
 */
export const useFacebookStrategy = () => {
  passport.use(
    new FacebookStrategy(
      {
        clientID: env.FACEBOOK_APP_ID,
        clientSecret: env.FACEBOOK_APP_SECRET,
        callbackURL: `${env.BACKEND_URL}/api/auth/facebook/callback`,
        proxy: true,
        profileFields: ["id", "emails", "name"],
        passReqToCallback: true,
      },
      async (req, accessToken, refreshToken, profile, done) => {
        try {
          await consumeLoginState(req, "facebook");
          await findOrCreateUser("facebook", profile, done);
        } catch (error) {
          done(error, null);
        }
      }
    )
  );
};

export const consumeLoginState = async (req, provider) => {
  const state = req.query?.state;
  const stateCookie = req.cookies?.oauth_login_state;
  if (!stateCookie || stateCookie !== state) {
    throw new Error("OAuth state cookie mismatch.");
  }
  if (!state) throw new Error("Missing OAuth state.");

  let payload;
  try {
    payload = jwt.verify(state, env.JWT_SECRET);
  } catch {
    throw new Error("OAuth state is invalid or expired.");
  }
  if (
    payload.purpose !== "social-login" ||
    payload.provider !== provider ||
    !payload.nonce
  ) {
    throw new Error("OAuth state does not match this provider.");
  }

  const consumed = await authModel.consumeOAuthLoginState(
    provider,
    payload.nonce
  );
  if (!consumed) {
    throw new Error("OAuth state is invalid, expired, or already used.");
  }
};

const linkSocialUser = async (req, provider, profile, done) => {
  try {
    if (!providerEmailVerified(provider, profile)) {
      return done(
        new Error("The social provider did not verify this email address."),
        null
      );
    }

    const state = req.query?.state;
    const stateCookie = req.cookies?.oauth_link_state;
    if (!stateCookie || stateCookie !== state) {
      return done(new Error("OAuth link state cookie mismatch."), null);
    }
    if (!state) return done(new Error("Missing social link state."), null);

    let payload;
    try {
      payload = jwt.verify(state, env.JWT_SECRET);
    } catch {
      return done(new Error("Social link state is invalid or expired."), null);
    }
    if (
      payload.purpose !== "social-account-link" ||
      payload.provider !== provider ||
      !payload.userId ||
      !payload.nonce
    ) {
      return done(new Error("Social link state is invalid."), null);
    }

    const consumed = await authModel.consumeOAuthLinkState(
      payload.userId,
      provider,
      payload.nonce
    );
    if (!consumed) {
      return done(
        new Error("Social link state is invalid, expired, or already used."),
        null
      );
    }

    await authModel.linkSocialAccount(
      payload.userId,
      provider,
      profile.id
    );
    const user = await db("users").where({ id: payload.userId }).first();
    return done(null, user);
  } catch (error) {
    return done(error, null);
  }
};

export const useGoogleLinkStrategy = () => {
  passport.use(
    "google-link",
    new GoogleStrategy(
      {
        clientID: env.GOOGLE_CLIENT_ID,
        clientSecret: env.GOOGLE_CLIENT_SECRET,
        callbackURL: `${env.BACKEND_URL}/api/auth/google/link/callback`,
        proxy: true,
        passReqToCallback: true,
      },
      (req, accessToken, refreshToken, profile, done) => {
        linkSocialUser(req, "google", profile, done);
      }
    )
  );
};

export const useFacebookLinkStrategy = () => {
  passport.use(
    "facebook-link",
    new FacebookStrategy(
      {
        clientID: env.FACEBOOK_APP_ID,
        clientSecret: env.FACEBOOK_APP_SECRET,
        callbackURL: `${env.BACKEND_URL}/api/auth/facebook/link/callback`,
        proxy: true,
        profileFields: ["id", "emails", "name"],
        passReqToCallback: true,
      },
      (req, accessToken, refreshToken, profile, done) => {
        linkSocialUser(req, "facebook", profile, done);
      }
    )
  );
};

export const initializePassport = () => {
  useGoogleStrategy();
  useFacebookStrategy();
  useGoogleLinkStrategy();
  useFacebookLinkStrategy();
};

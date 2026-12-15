import passport from "passport";
import { Strategy as GoogleStrategy } from "passport-google-oauth20";
import { Strategy as FacebookStrategy } from "passport-facebook";
import db from "./db.js";
import env from "./env.js";
import logger from "./logger.js";
import jwt from "jsonwebtoken";
import * as authModel from "../modules/auth/auth.model.js";

const providerEmailVerified = (provider, profile) => {
  if (provider === "google") {
    return profile._json?.email_verified === true;
  }
  if (provider === "facebook") {
    return profile._json?.verified === true;
  }
  return false;
};

/**
 * A generic function to find or create a user from a social provider.
 * @param {string} provider - The name of the provider (e.g., 'google', 'facebook').
 * @param {object} profile - The profile object from Passport.
 * @param {function} done - The Passport done callback.
 */
const findOrCreateUserImpl = async (provider, profile, done) => {
  logger.debug(`[Passport] Received profile from ${provider}`, {
    provider: provider,
    id: profile.id,
    displayName: profile.displayName,
    emails: profile.emails,
  });
  let email =
    profile.emails && profile.emails[0] ? profile.emails[0].value : null;
  const providerId = profile.id;
  let isPlaceholderEmail = false;

  // If Facebook doesn't provide an email, create a unique placeholder email.
  if (provider === "facebook" && !email) {
    email = `${providerId}@facebook.placeholder.com`;
    isPlaceholderEmail = true;
  }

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
    const existingIdentity = await authModel.findBySocialAccount(
      provider,
      providerId
    );
    if (existingIdentity) {
      logger.info("[Passport] Found existing user by provider identity.", {
        userId: existingIdentity.id,
        provider,
      });
      return done(null, existingIdentity);
    }

    // Provider identities are only used for login after the provider returns
    // a verified email. Existing local accounts require explicit linking.
    if (!providerEmailVerified(provider, profile)) {
      return done(
        new Error("The social provider did not verify this email address."),
        null
      );
    }

    const legacyUser = await db("users")
      .where({ provider, provider_id: providerId })
      .first();
    let user = legacyUser;
    if (user) {
      await db("social_accounts")
        .insert({
          user_id: user.id,
          provider,
          provider_id: providerId,
        })
        .onConflict(["provider", "provider_id"])
        .ignore();
      logger.info("[Passport] Migrated existing user identity.", {
        userId: user.id,
        provider,
      });
      return done(null, user);
    }

    // Do not silently link a provider to an existing email account.
    if (!isPlaceholderEmail) {
      let existingUser = await db("users").where({ email }).first();
      if (existingUser) {
        const error = new Error(
          "An account already uses this email. Log in and link the provider from Login & Security."
        );
        error.code = "ACCOUNT_LINK_REQUIRED";
        return done(error, null);
      }
    }

    // 3. If no account matches, create a new user.
    const [newUser] = await db("users")
      .insert({
        first_name:
          profile.name?.givenName ||
          profile.displayName?.split(" ")[0] ||
          "User",
        last_name:
          profile.name?.familyName ||
          profile.displayName?.split(" ").slice(1).join(" ") ||
          ".",
        email: email,
        provider: provider,
        provider_id: providerId,
        is_verified: true,
      })
      .returning("*");

    await db("social_accounts").insert({
      user_id: newUser.id,
      provider,
      provider_id: providerId,
    });

    logger.info(`[Passport] Created new user from social login.`, {
      userId: newUser.id,
      provider,
    });
    return done(null, newUser);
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
      },
      (accessToken, refreshToken, profile, done) => {
        findOrCreateUser("google", profile, done);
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
      },
      (accessToken, refreshToken, profile, done) => {
        findOrCreateUser("facebook", profile, done);
      }
    )
  );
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

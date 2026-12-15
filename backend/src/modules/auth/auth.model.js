import db from "../../config/db.js";
import crypto from "crypto";

/**
 * Finds a user by their email address.
 * @param {string} email - The user's email.
 * @returns {Promise<object|undefined>} The user object or undefined if not found.
 */
export const findByEmail = (email) => {
  return db("users").where({ email }).first();
};

/**
 * Finds a user by their social provider ID.
 * @param {string} provider - The name of the provider (e.g., 'google').
 * @param {string} providerId - The user's ID from the provider.
 * @returns {Promise<object|undefined>} The user object or undefined if not found.
 */
export const findByProvider = (provider, providerId) => {
  return db("users").where({ provider, provider_id: providerId }).first();
};

export const findById = (userId) =>
  db("users").where({ id: userId }).first();

/**
 * Creates a new user.
 * @param {object} userData - The user data to insert.
 * @returns {Promise<object>} The newly created user object.
 */
export const create = async (userData) => {
  const [newUser] = await db("users").insert(userData).returning("*");
  return newUser;
};

/**
 * Updates a user by their ID.
 * @param {number} userId - The ID of the user to update.
 * @param {object} updateData - The data to update.
 * @returns {Promise<object>} The updated user object.
 */
export const update = async (userId, updateData) => {
  const [updatedUser] = await db("users")
    .where({ id: userId })
    .update(updateData)
    .returning("*");
  return updatedUser;
};

export const findBySocialAccount = (provider, providerId) => {
  return db("social_accounts")
    .join("users", "social_accounts.user_id", "users.id")
    .where({
      "social_accounts.provider": provider,
      "social_accounts.provider_id": providerId,
    })
    .select("users.*")
    .first();
};

export const findSocialAccountsByUserId = (userId) => {
  return db("social_accounts")
    .where({ user_id: userId })
    .select("provider", "provider_id", "created_at")
    .orderBy("provider", "asc");
};

export const linkSocialAccount = async (userId, provider, providerId) => {
  return db.transaction(async (trx) => {
    const existingIdentity = await trx("social_accounts")
      .where({ provider, provider_id: providerId })
      .first();
    if (existingIdentity && existingIdentity.user_id !== userId) {
      const error = new Error("This social account is already linked to another user.");
      error.code = "SOCIAL_IDENTITY_ALREADY_LINKED";
      throw error;
    }

    const existingProvider = await trx("social_accounts")
      .where({ user_id: userId, provider })
      .first();
    if (existingProvider) {
      if (existingProvider.provider_id === providerId) return existingProvider;
      const error = new Error(`This account is already linked to ${provider}.`);
      error.code = "SOCIAL_PROVIDER_ALREADY_LINKED";
      throw error;
    }

    const [linked] = await trx("social_accounts")
      .insert({ user_id: userId, provider, provider_id: providerId })
      .returning("*");

    const legacy = await trx("users").where({ id: userId }).first();
    if (!legacy.provider || legacy.provider === "local") {
      await trx("users")
        .where({ id: userId })
        .update({ provider, provider_id: providerId, is_verified: true });
    }
    return linked;
  });
};

export const unlinkSocialAccount = async (userId, provider) => {
  return db.transaction(async (trx) => {
    const user = await trx("users").where({ id: userId }).first();
    const accounts = await trx("social_accounts").where({ user_id: userId });
    const socialAccount = accounts.find((account) => account.provider === provider);
    if (!socialAccount) return false;

    if (!user.password_hash && accounts.length <= 1) {
      const error = new Error("Add a password before unlinking your final sign-in method.");
      error.code = "LAST_AUTH_METHOD";
      throw error;
    }

    await trx("social_accounts").where({ user_id: userId, provider }).del();

    if (user.provider === provider) {
      await trx("users")
        .where({ id: userId })
        .update({
          provider: "local",
          provider_id: null,
        });
    }
    return true;
  });
};

export const createOAuthLinkState = async (userId, provider, nonce) => {
  const nonceHash = crypto.createHash("sha256").update(nonce).digest("hex");
  await db("oauth_link_states").insert({
    user_id: userId,
    provider,
    nonce_hash: nonceHash,
    expires_at: db.raw("NOW() + INTERVAL '10 minutes'"),
  });
};

export const consumeOAuthLinkState = async (userId, provider, nonce) => {
  const nonceHash = crypto.createHash("sha256").update(nonce).digest("hex");
  return db.transaction(async (trx) => {
    const state = await trx("oauth_link_states")
      .where({
        user_id: userId,
        provider,
        nonce_hash: nonceHash,
      })
      .where("expires_at", ">", trx.raw("NOW()"))
      .first()
      .forUpdate();
    if (!state) return false;
    await trx("oauth_link_states").where({ id: state.id }).del();
    return true;
  });
};

export const createOAuthLoginState = async (provider, nonce) => {
  const nonceHash = crypto.createHash("sha256").update(nonce).digest("hex");
  await db("oauth_login_states").insert({
    provider,
    nonce_hash: nonceHash,
    expires_at: db.raw("NOW() + INTERVAL '10 minutes'"),
  });
};

export const consumeOAuthLoginState = async (provider, nonce) => {
  const nonceHash = crypto.createHash("sha256").update(nonce).digest("hex");
  return db.transaction(async (trx) => {
    const state = await trx("oauth_login_states")
      .where({ provider, nonce_hash: nonceHash })
      .where("expires_at", ">", trx.raw("NOW()"))
      .first()
      .forUpdate();
    if (!state) return false;
    await trx("oauth_login_states").where({ id: state.id }).del();
    return true;
  });
};

export const setPendingTotpSecret = (userId, secret) =>
  db("users").where({ id: userId }).update({
    totp_pending_secret: secret,
  });

export const enableTotp = (userId, secret, recoveryCodes) =>
  db("users").where({ id: userId }).update({
    totp_secret: secret,
    totp_pending_secret: null,
    totp_enabled: true,
    totp_recovery_codes: JSON.stringify(recoveryCodes),
  });

export const disableTotp = (userId) =>
  db("users").where({ id: userId }).update({
    totp_secret: null,
    totp_pending_secret: null,
    totp_enabled: false,
    totp_recovery_codes: JSON.stringify([]),
  });

export const updateTotpRecoveryCodes = (userId, recoveryCodes) =>
  db("users").where({ id: userId }).update({
    totp_recovery_codes: JSON.stringify(recoveryCodes),
  });

export const createTwoFactorChallenge = async (userId) => {
  const challenge = crypto.randomBytes(32).toString("hex");
  const challengeHash = crypto
    .createHash("sha256")
    .update(challenge)
    .digest("hex");
  await db("two_factor_challenges").insert({
    user_id: userId,
    challenge_hash: challengeHash,
    expires_at: db.raw("NOW() + INTERVAL '10 minutes'"),
  });
  await db("two_factor_challenges")
    .where({ user_id: userId })
    .whereNot({ challenge_hash: challengeHash })
    .del();
  return challenge;
};

export const consumeTwoFactorChallenge = async (challenge) => {
  const challengeHash = crypto
    .createHash("sha256")
    .update(challenge)
    .digest("hex");
  return db.transaction(async (trx) => {
    const row = await trx("two_factor_challenges")
      .where({ challenge_hash: challengeHash })
      .where("expires_at", ">", trx.raw("NOW()"))
      .first()
      .forUpdate();
    if (!row) return null;
    await trx("two_factor_challenges").where({ id: row.id }).del();
    return row.user_id;
  });
};

export const findTwoFactorChallenge = async (challenge) => {
  const challengeHash = crypto
    .createHash("sha256")
    .update(challenge)
    .digest("hex");
  return db("two_factor_challenges")
    .where({ challenge_hash: challengeHash })
    .where("expires_at", ">", db.raw("NOW()"))
    .first();
};

export const findOrCreateSocialUser = async ({
  provider,
  providerId,
  email,
  firstName,
  lastName,
}) => {
  return db.transaction(async (trx) => {
    await trx.raw(
      "SELECT pg_advisory_xact_lock(hashtext(?))",
      [`social:${provider}:${providerId}`]
    );

    const existingIdentity = await trx("social_accounts")
      .join("users", "social_accounts.user_id", "users.id")
      .where({
        "social_accounts.provider": provider,
        "social_accounts.provider_id": providerId,
      })
      .select("users.*")
      .first();
    if (existingIdentity) return existingIdentity;

    const legacyIdentity = await trx("users")
      .where({ provider, provider_id: providerId })
      .first();
    if (legacyIdentity) {
      await trx("social_accounts")
        .insert({
          user_id: legacyIdentity.id,
          provider,
          provider_id: providerId,
        })
        .onConflict(["provider", "provider_id"])
        .ignore();
      return legacyIdentity;
    }

    await trx.raw(
      "SELECT pg_advisory_xact_lock(hashtext(?))",
      [`email:${email.toLowerCase()}`]
    );
    const existingEmail = await trx("users")
      .whereRaw("LOWER(email) = ?", [email.toLowerCase()])
      .first()
      .forUpdate();
    if (existingEmail) {
      const error = new Error(
        "An account already uses this email. Log in and link the provider from Login & Security."
      );
      error.code = "ACCOUNT_LINK_REQUIRED";
      throw error;
    }

    try {
      const [newUser] = await trx("users")
        .insert({
          first_name: firstName,
          last_name: lastName,
          email,
          provider,
          provider_id: providerId,
          is_verified: true,
        })
        .returning("*");
      await trx("social_accounts").insert({
        user_id: newUser.id,
        provider,
        provider_id: providerId,
      });
      return newUser;
    } catch (error) {
      if (error.code === "23505") {
        const racedIdentity = await trx("social_accounts")
          .join("users", "social_accounts.user_id", "users.id")
          .where({
            "social_accounts.provider": provider,
            "social_accounts.provider_id": providerId,
          })
          .select("users.*")
          .first();
        if (racedIdentity) return racedIdentity;

        const racedEmail = await trx("users")
          .whereRaw("LOWER(email) = ?", [email.toLowerCase()])
          .first();
        if (racedEmail) {
          const conflict = new Error(
            "An account already uses this email. Log in and link the provider from Login & Security."
          );
          conflict.code = "ACCOUNT_LINK_REQUIRED";
          throw conflict;
        }
      }
      throw error;
    }
  });
};

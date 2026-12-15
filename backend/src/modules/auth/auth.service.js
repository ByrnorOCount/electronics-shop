import httpStatus from "http-status";
import bcrypt from "bcrypt";
import * as authModel from "./auth.model.js";
import ApiError from "../../core/utils/ApiError.js";
import generateToken from "../../core/utils/generateToken.js";
import { addLoyaltyInfo } from "../loyalty/loyalty.service.js";
import jwt from "jsonwebtoken";
import env from "../../config/env.js";
import crypto from "crypto";
import * as OTPAuth from "otpauth";
import QRCode from "qrcode";

/**
 * Generates a token and returns the user object without the password hash.
 * @param {object} user - The user object.
 * @returns {{user: object, token: string}}
 */
const generateAuthTokens = async (user) => {
  const token = generateToken(user.id, user.role);
  const [userWithLoyalty] = await addLoyaltyInfo([user]);
  // Omit password from the returned user object
  const { password_hash: _, ...userWithoutPassword } = userWithLoyalty;
  return { user: userWithoutPassword, token };
};

/**
 * Register a new user
 * @param {object} userData
 * @returns {Promise<object>}
 */
const register = async (userData) => {
  if (await authModel.findByEmail(userData.email)) {
    throw new ApiError(httpStatus.BAD_REQUEST, "Email already taken");
  }

  const { password, ...userFields } = userData;
  const hashedPassword = await bcrypt.hash(password, 10);
  const newUser = await authModel.create({
    ...userFields,
    password_hash: hashedPassword,
    role: "customer", // Assign default role
  });

  // In a real app, you would send a verification email here.

  return newUser;
};

/**
 * Login a user
 * @param {string} email
 * @param {string} password
 * @returns {Promise<{user: object, token: string}>}
 */
const login = async (email, password) => {
  const user = await authModel.findByEmail(email);

  if (!user) {
    throw new ApiError(httpStatus.UNAUTHORIZED, "Incorrect email or password");
  }

  // Explicitly check for password hash. If it doesn't exist, this is a social-only account.
  if (!user.password_hash) {
    throw new ApiError(httpStatus.UNAUTHORIZED, "Incorrect email or password");
  }

  const isPasswordMatch = await bcrypt.compare(password, user.password_hash);
  if (!isPasswordMatch) {
    throw new ApiError(httpStatus.UNAUTHORIZED, "Incorrect email or password");
  }

  if (user.totp_enabled) {
    const challenge = await createChallengeForUser(user);
    return { twoFactorRequired: true, challenge };
  }

  return generateAuthTokens(user);
};

/**
 * Handle social login/registration
 * @param {object} user - The user object provided by Passport.js after authentication.
 * @returns {Promise<{user: object, token: string}>}
 */
const handleSocialLogin = async (user) => {
  // Passport's `findOrCreateUser` has already found or created the user.
  // All we need to do here is generate the authentication tokens for that user.
  if (user.totp_enabled) {
    const challenge = await createChallengeForUser(user);
    return { twoFactorRequired: true, challenge };
  }
  return generateAuthTokens(user);
};

const getSocialAccounts = (userId) =>
  authModel.findSocialAccountsByUserId(userId);

const unlinkSocialAccount = async (userId, provider) => {
  if (!["google", "facebook"].includes(provider)) {
    throw new ApiError(httpStatus.BAD_REQUEST, "Unsupported social provider.");
  }
  try {
    return await authModel.unlinkSocialAccount(userId, provider);
  } catch (error) {
    if (error.code === "LAST_AUTH_METHOD") {
      throw new ApiError(httpStatus.CONFLICT, error.message);
    }
    throw error;
  }
};

const createSocialLinkState = async (userId, provider) => {
  if (!["google", "facebook"].includes(provider)) {
    throw new ApiError(httpStatus.BAD_REQUEST, "Unsupported social provider.");
  }
  const nonce = crypto.randomBytes(32).toString("hex");
  await authModel.createOAuthLinkState(userId, provider, nonce);
  return jwt.sign(
    { purpose: "social-account-link", userId, provider, nonce },
    env.JWT_SECRET,
    { expiresIn: "10m" }
  );
};

const createSocialLoginState = async (provider) => {
  if (!["google", "facebook"].includes(provider)) {
    throw new ApiError(httpStatus.BAD_REQUEST, "Unsupported social provider.");
  }
  const nonce = crypto.randomBytes(32).toString("hex");
  await authModel.createOAuthLoginState(provider, nonce);
  return jwt.sign(
    { purpose: "social-login", provider, nonce },
    env.JWT_SECRET,
    { expiresIn: "10m" }
  );
};

const deriveTotpKey = () =>
  crypto.createHash("sha256").update(env.JWT_SECRET).digest();

const encryptTotpSecret = (secret) => {
  const iv = crypto.randomBytes(16);
  const cipher = crypto.createCipheriv("aes-256-gcm", deriveTotpKey(), iv);
  const encrypted = Buffer.concat([
    cipher.update(secret, "utf8"),
    cipher.final(),
  ]);
  return [
    iv.toString("base64"),
    cipher.getAuthTag().toString("base64"),
    encrypted.toString("base64"),
  ].join(".");
};

const decryptTotpSecret = (sealed) => {
  const [ivText, tagText, encryptedText] = String(sealed).split(".");
  if (!ivText || !tagText || !encryptedText) {
    throw new ApiError(httpStatus.INTERNAL_SERVER_ERROR, "Invalid 2FA configuration.");
  }
  const decipher = crypto.createDecipheriv(
    "aes-256-gcm",
    deriveTotpKey(),
    Buffer.from(ivText, "base64")
  );
  decipher.setAuthTag(Buffer.from(tagText, "base64"));
  return Buffer.concat([
    decipher.update(Buffer.from(encryptedText, "base64")),
    decipher.final(),
  ]).toString("utf8");
};

const normalizeRecoveryCode = (code) =>
  String(code || "").replace(/[^A-Za-z0-9]/g, "").toUpperCase();

const hashNormalizedRecoveryCode = (code) =>
  crypto.createHash("sha256").update(normalizeRecoveryCode(code)).digest("hex");

const generateRecoveryCodes = () =>
  Array.from({ length: 10 }, () => {
    const raw = crypto.randomBytes(5).toString("hex").toUpperCase();
    return `${raw.slice(0, 5)}-${raw.slice(5)}`;
  });

const getTotp = (sealedSecret) =>
  new OTPAuth.TOTP({
    issuer: "Electronics Shop",
    algorithm: "SHA1",
    digits: 6,
    period: 30,
    secret: OTPAuth.Secret.fromBase32(decryptTotpSecret(sealedSecret)),
  });

const verifyTotp = (sealedSecret, code) => {
  const totp = getTotp(sealedSecret);
  return totp.validate({ token: String(code || ""), window: 1 }) !== null;
};

const setupTwoFactor = async (userId) => {
  const user = await authModel.findById(userId);
  if (!user) throw new ApiError(httpStatus.NOT_FOUND, "User not found.");
  if (user.totp_enabled) {
    throw new ApiError(httpStatus.CONFLICT, "Two-factor authentication is already enabled.");
  }
  const secret = new OTPAuth.Secret({ size: 20 });
  const base32 = secret.base32;
  await authModel.setPendingTotpSecret(userId, encryptTotpSecret(base32));
  const otpauthUrl = new OTPAuth.TOTP({
    issuer: "Electronics Shop",
    label: user.email,
    algorithm: "SHA1",
    digits: 6,
    period: 30,
    secret,
  }).toString();
  return {
    otpauthUrl,
    qrCodeDataUrl: await QRCode.toDataURL(otpauthUrl),
  };
};

const enableTwoFactor = async (userId, code) => {
  const user = await authModel.findById(userId);
  if (!user?.totp_pending_secret) {
    throw new ApiError(httpStatus.BAD_REQUEST, "Start two-factor setup first.");
  }
  if (!verifyTotp(user.totp_pending_secret, code)) {
    throw new ApiError(httpStatus.BAD_REQUEST, "Invalid authenticator code.");
  }

  const sealedSecret = user.totp_pending_secret;
  const recoveryCodes = generateRecoveryCodes();
  const recoveryHashes = recoveryCodes.map(hashNormalizedRecoveryCode);
  await authModel.enableTotp(userId, sealedSecret, recoveryHashes);
  return { recoveryCodes };
};

const disableTwoFactor = async (userId, code, recoveryCode) => {
  const user = await authModel.findById(userId);
  if (!user?.totp_enabled) return;
  if (recoveryCode) {
    const normalizedHash = hashNormalizedRecoveryCode(recoveryCode);
    const recoveryCodes = Array.isArray(user.totp_recovery_codes)
      ? user.totp_recovery_codes
      : JSON.parse(user.totp_recovery_codes || "[]");
    if (!recoveryCodes.includes(normalizedHash)) {
      throw new ApiError(httpStatus.BAD_REQUEST, "Invalid recovery code.");
    }
  } else if (!verifyTotp(user.totp_secret, code)) {
    throw new ApiError(httpStatus.BAD_REQUEST, "Invalid authenticator code.");
  }
  await authModel.disableTotp(userId);
};

const getTwoFactorStatus = async (userId) => {
  const user = await authModel.findById(userId);
  return { enabled: Boolean(user?.totp_enabled) };
};

const createChallengeForUser = async (user) => {
  if (!user.totp_enabled) return null;
  return authModel.createTwoFactorChallenge(user.id);
};

const verifyTwoFactorChallenge = async (challenge, code, recoveryCode) => {
  if (!challenge) {
    throw new ApiError(httpStatus.BAD_REQUEST, "A 2FA challenge is required.");
  }
  const challengeRow = await authModel.findTwoFactorChallenge(challenge);
  if (!challengeRow) {
    throw new ApiError(
      httpStatus.UNAUTHORIZED,
      "The 2FA challenge is invalid or expired."
    );
  }
  const user = await authModel.findById(challengeRow.user_id);
  if (!user?.totp_enabled) {
    throw new ApiError(httpStatus.BAD_REQUEST, "Two-factor authentication is not enabled.");
  }

  let verified = false;
  let usedRecoveryHash = null;
  if (recoveryCode) {
    const recoveryCodes = Array.isArray(user.totp_recovery_codes)
      ? user.totp_recovery_codes
      : JSON.parse(user.totp_recovery_codes || "[]");
    usedRecoveryHash = hashNormalizedRecoveryCode(recoveryCode);
    verified = recoveryCodes.includes(usedRecoveryHash);
  } else {
    verified = verifyTotp(user.totp_secret, code);
  }

  if (!verified) {
    throw new ApiError(httpStatus.UNAUTHORIZED, "Invalid two-factor verification code.");
  }

  const userId = await authModel.consumeTwoFactorChallenge(challenge);
  if (!userId) {
    throw new ApiError(
      httpStatus.UNAUTHORIZED,
      "The 2FA challenge is invalid or expired."
    );
  }

  if (usedRecoveryHash) {
    const recoveryCodes = Array.isArray(user.totp_recovery_codes)
      ? user.totp_recovery_codes
      : JSON.parse(user.totp_recovery_codes || "[]");
    await authModel.updateTotpRecoveryCodes(
      userId,
      recoveryCodes.filter((hash) => hash !== usedRecoveryHash)
    );
  }
  return generateAuthTokens(user);
};

export {
  register,
  login,
  handleSocialLogin,
  getSocialAccounts,
  unlinkSocialAccount,
  createSocialLinkState,
  createSocialLoginState,
  setupTwoFactor,
  enableTwoFactor,
  disableTwoFactor,
  getTwoFactorStatus,
  verifyTwoFactorChallenge,
};

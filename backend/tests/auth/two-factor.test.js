import { beforeEach, describe, expect, it, vi } from "vitest";
import * as OTPAuth from "otpauth";

vi.mock("../../src/modules/auth/auth.model.js", () => ({
  findByEmail: vi.fn(),
  findById: vi.fn(),
  setPendingTotpSecret: vi.fn(),
  enableTotp: vi.fn(),
  disableTotp: vi.fn(),
  updateTotpRecoveryCodes: vi.fn(),
  createTwoFactorChallenge: vi.fn(),
  findTwoFactorChallenge: vi.fn(),
  consumeTwoFactorChallenge: vi.fn(),
}));
vi.mock("../../src/modules/loyalty/loyalty.service.js", () => ({
  addLoyaltyInfo: vi.fn(async (users) => users),
}));

import * as authModel from "../../src/modules/auth/auth.model.js";
import * as authService from "../../src/modules/auth/auth.service.js";

describe("two-factor authentication", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("creates a challenge instead of completing password login", async () => {
    const bcrypt = await import("bcrypt");
    authModel.findByEmail.mockResolvedValue({
      id: 9,
      email: "twofa@example.test",
      role: "customer",
      password_hash: await bcrypt.default.hash("StrongPassword123!", 4),
      totp_enabled: true,
    });
    authModel.createTwoFactorChallenge.mockResolvedValue("challenge-token");

    await expect(
      authService.login("twofa@example.test", "StrongPassword123!")
    ).resolves.toEqual({
      twoFactorRequired: true,
      challenge: "challenge-token",
    });
  });

  it("rejects invalid setup codes", async () => {
    const secret = new OTPAuth.Secret({ size: 20 }).base32;
    const encrypted = {};
    const iv = Buffer.alloc(16);
    const cipher = (await import("crypto")).createCipheriv(
      "aes-256-gcm",
      (await import("crypto")).createHash("sha256").update("test-only-jwt-secret").digest(),
      iv
    );
    const encryptedSecret = Buffer.concat([
      cipher.update(secret, "utf8"),
      cipher.final(),
    ]);
    const pending = [
      iv.toString("base64"),
      cipher.getAuthTag().toString("base64"),
      encryptedSecret.toString("base64"),
    ].join(".");

    authModel.findById.mockResolvedValue({
      id: 9,
      totp_pending_secret: pending,
      totp_enabled: false,
    });

    await expect(authService.enableTwoFactor(9, "not-code")).rejects.toMatchObject({
      statusCode: 400,
    });
  });

  it("verifies a challenge with a valid TOTP code", async () => {
    const secret = new OTPAuth.Secret({ size: 20 }).base32;
    const crypto = await import("crypto");
    const iv = crypto.randomBytes(16);
    const cipher = crypto.createCipheriv(
      "aes-256-gcm",
      crypto.createHash("sha256").update("test-only-jwt-secret").digest(),
      iv
    );
    const encryptedSecret = Buffer.concat([
      cipher.update(secret, "utf8"),
      cipher.final(),
    ]);
    const sealed = [
      iv.toString("base64"),
      cipher.getAuthTag().toString("base64"),
      encryptedSecret.toString("base64"),
    ].join(".");
    const code = new OTPAuth.TOTP({
      secret: OTPAuth.Secret.fromBase32(secret),
      digits: 6,
      period: 30,
    }).generate();

    authModel.findTwoFactorChallenge.mockResolvedValue({ user_id: 9 });
    authModel.findById.mockResolvedValue({
      id: 9,
      email: "twofa@example.test",
      role: "customer",
      totp_enabled: true,
      totp_secret: sealed,
      totp_recovery_codes: [],
    });
    authModel.consumeTwoFactorChallenge.mockResolvedValue(9);

    await expect(
      authService.verifyTwoFactorChallenge("challenge-token", code)
    ).resolves.toMatchObject({
      token: expect.any(String),
      user: expect.objectContaining({ id: 9 }),
    });
  });

  it("consumes a recovery code only after successful verification", async () => {
    const recoveryCode = "ABCDE-F1234";
    const recoveryHash = (await import("crypto"))
      .createHash("sha256")
      .update(recoveryCode.replace(/[^A-Za-z0-9]/g, "").toUpperCase())
      .digest("hex");

    authModel.findTwoFactorChallenge.mockResolvedValue({ user_id: 9 });
    authModel.findById.mockResolvedValue({
      id: 9,
      email: "twofa@example.test",
      role: "customer",
      totp_enabled: true,
      totp_secret: null,
      totp_recovery_codes: [recoveryHash],
    });
    authModel.consumeTwoFactorChallenge.mockResolvedValue(9);

    await expect(
      authService.verifyTwoFactorChallenge(
        "challenge-token",
        undefined,
        recoveryCode
      )
    ).resolves.toMatchObject({ token: expect.any(String) });
    expect(authModel.updateTotpRecoveryCodes).toHaveBeenCalledWith(9, []);
  });
});

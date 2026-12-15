import { describe, expect, it, vi } from "vitest";

vi.mock("../../src/modules/auth/auth.model.js", () => ({
  findOrCreateSocialUser: vi.fn(),
  consumeOAuthLoginState: vi.fn(),
  findBySocialAccount: vi.fn(),
  linkSocialAccount: vi.fn(),
  consumeOAuthLinkState: vi.fn(),
}));

import * as authModel from "../../src/modules/auth/auth.model.js";
import {
  findOrCreateUser,
  providerEmailVerified,
  consumeLoginState,
} from "../../src/config/passport.js";
import jwt from "jsonwebtoken";

describe("social passport hardening", () => {
  it("accepts verified Google and Facebook provider emails", () => {
    expect(
      providerEmailVerified("google", {
        _json: { email_verified: true },
      })
    ).toBe(true);
    expect(
      providerEmailVerified("facebook", {
        emails: [{ value: "user@example.test", verified: true }],
      })
    ).toBe(true);
  });

  it("rejects providers that do not verify the email", () => {
    expect(providerEmailVerified("google", {})).toBe(false);
    expect(providerEmailVerified("facebook", {})).toBe(false);
  });

  it("rejects Facebook profiles with no email instead of creating a placeholder", async () => {
    const done = vi.fn();
    await findOrCreateUser(
      "facebook",
      { id: "fb-1", displayName: "Facebook User", _json: { verified: true } },
      done
    );
    expect(done).toHaveBeenCalledWith(
      expect.objectContaining({
        message: expect.stringContaining("did not return an email"),
      }),
      null
    );
    expect(authModel.findOrCreateSocialUser).not.toHaveBeenCalled();
  });

  it("passes verified provider profiles into transactional account resolution", async () => {
    authModel.findOrCreateSocialUser.mockResolvedValue({
      id: 12,
      email: "google@example.test",
    });
    const done = vi.fn();

    await findOrCreateUser(
      "google",
      {
        id: "google-1",
        displayName: "Google User",
        emails: [{ value: "google@example.test", verified: true }],
        _json: { email_verified: true },
      },
      done
    );

    expect(authModel.findOrCreateSocialUser).toHaveBeenCalledWith(
      expect.objectContaining({
        provider: "google",
        providerId: "google-1",
        email: "google@example.test",
      })
    );
    expect(done).toHaveBeenCalledWith(
      null,
      expect.objectContaining({ id: 12 })
    );
  });

  it("rejects mismatched and replayed OAuth login state", async () => {
    const googleState = jwt.sign(
      { purpose: "social-login", provider: "google", nonce: "nonce-1" },
      "test-only-jwt-secret",
      { expiresIn: "10m" }
    );
    const req = {
      query: { state: googleState },
      cookies: { oauth_login_state: googleState },
    };

    authModel.consumeOAuthLoginState.mockResolvedValueOnce(true);
    await expect(consumeLoginState(req, "google")).resolves.toBeUndefined();

    authModel.consumeOAuthLoginState.mockResolvedValueOnce(false);
    await expect(consumeLoginState(req, "google")).rejects.toThrow(
      "already used"
    );

    await expect(
      consumeLoginState(
        {
          query: { state: googleState },
          cookies: { oauth_login_state: "different-state" },
        },
        "google"
      )
    ).rejects.toThrow("cookie mismatch");
  });
});

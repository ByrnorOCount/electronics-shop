import { afterAll, beforeAll, describe, expect, it } from "vitest";
import db from "../../src/config/db.js";
import { findOrCreateSocialUser } from "../../src/modules/auth/auth.model.js";

describe("social account resolution with PostgreSQL", () => {
  let email;
  let localEmail;

  beforeAll(() => {
    email = `social-race-${Date.now()}-${process.pid}@example.test`;
    localEmail = `local-race-${Date.now()}-${process.pid}@example.test`;
  });

  afterAll(async () => {
    await db("users").where({ email }).del();
    await db("users").where({ email: localEmail }).del();
    await db.destroy();
  });

  it("recovers concurrent provider creation as one user", async () => {
    const profile = {
      provider: "google",
      providerId: `google-race-${Date.now()}`,
      email,
      firstName: "Social",
      lastName: "Race",
    };

    const [first, second] = await Promise.all([
      findOrCreateSocialUser(profile),
      findOrCreateSocialUser(profile),
    ]);

    expect(first.id).toBe(second.id);
    const identities = await db("social_accounts")
      .where({
        provider: "google",
        provider_id: profile.providerId,
      })
      .select("id");
    expect(identities).toHaveLength(1);
  });

  it("does not silently merge a provider with an existing local email", async () => {
    const [existing] = await db("users")
      .insert({
        first_name: "Local",
        last_name: "Account",
        email: localEmail,
        password_hash: "unused-test-password",
        role: "customer",
        provider: "local",
        is_verified: true,
      })
      .returning("*");

    await expect(
      findOrCreateSocialUser({
        provider: "facebook",
        providerId: `facebook-race-${Date.now()}`,
        email: localEmail,
        firstName: "Conflicting",
        lastName: "Account",
      })
    ).rejects.toMatchObject({ code: "ACCOUNT_LINK_REQUIRED" });

    expect(
      await db("users").where({ id: existing.id }).first()
    ).toMatchObject({ provider: "local" });
  });
});

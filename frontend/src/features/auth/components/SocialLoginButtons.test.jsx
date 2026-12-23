import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import GoogleLoginButton from "./GoogleLoginButton";
import FacebookLoginButton from "./FacebookLoginButton";

describe("social login buttons", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("builds provider URLs from the API base fallback", () => {
    vi.stubEnv("VITE_API_BASE_URL", "");

    render(
      <>
        <GoogleLoginButton />
        <FacebookLoginButton />
      </>,
    );

    expect(screen.getByRole("link", { name: "Sign in with Google" }))
      .toHaveAttribute("href", "http://localhost:3001/api/auth/google");
    expect(screen.getByRole("link", { name: "Sign in with Facebook" }))
      .toHaveAttribute("href", "http://localhost:3001/api/auth/facebook");
  });
});

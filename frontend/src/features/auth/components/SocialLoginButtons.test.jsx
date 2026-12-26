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

  it.each([
    ["http://127.0.0.1:3002/api", "http://127.0.0.1:3002"],
    ["http://127.0.0.1:3002/api/", "http://127.0.0.1:3002"],
    ["https://shop.example.com/api", "https://shop.example.com"],
    ["https://shop.example.com/api/", "https://shop.example.com"],
  ])("builds provider URLs for API base %s", (apiBase, origin) => {
    vi.stubEnv("VITE_API_BASE_URL", apiBase);
    render(<><GoogleLoginButton /><FacebookLoginButton /></>);
    expect(screen.getByRole("link", { name: "Sign in with Google" }))
      .toHaveAttribute("href", `${origin}/api/auth/google`);
    expect(screen.getByRole("link", { name: "Sign in with Facebook" }))
      .toHaveAttribute("href", `${origin}/api/auth/facebook`);
  });
});

import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import GoogleLoginButton from "./GoogleLoginButton";
import FacebookLoginButton from "./FacebookLoginButton";

describe("social login buttons", () => {
  it("builds provider URLs from the API base fallback", () => {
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

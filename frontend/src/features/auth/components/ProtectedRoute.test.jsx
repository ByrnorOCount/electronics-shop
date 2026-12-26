import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

const authTestState = vi.hoisted(() => ({ current: null }));

vi.mock("../../../store/hooks", () => ({
  useAppSelector: (selector) => selector(authTestState.current),
}));

import ProtectedRoute from "./ProtectedRoute";

describe("ProtectedRoute", () => {
  beforeEach(() => {
    authTestState.current = {
      auth: {
        user: null,
        token: null,
        status: "idle",
      },
    };
  });

  it("redirects unauthenticated customers to login", () => {
    render(
      <MemoryRouter initialEntries={["/checkout"]}>
        <Routes>
          <Route
            path="/checkout"
            element={
              <ProtectedRoute>
                <p>Checkout</p>
              </ProtectedRoute>
            }
          />
          <Route path="/login" element={<h1>Login</h1>} />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByRole("heading", { name: "Login" })).toBeInTheDocument();
  });

  it("redirects users without the required staff role", () => {
    authTestState.current = {
      auth: {
        user: { id: 1, role: "customer" },
        token: "test-token",
        status: "succeeded",
      },
    };

    render(
      <MemoryRouter initialEntries={["/staff"]}>
        <Routes>
          <Route
            path="/staff"
            element={
              <ProtectedRoute roles={["staff", "admin"]}>
                <p>Staff Dashboard</p>
              </ProtectedRoute>
            }
          />
          <Route path="/" element={<h1>Homepage</h1>} />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByRole("heading", { name: "Homepage" })).toBeInTheDocument();
  });

  it.each(["customer", "staff", "admin"])(
    "allows an authenticated %s user on an unrole-limited route",
    (role) => {
      authTestState.current = {
        auth: {
          user: { id: 1, role },
          token: "test-token",
          status: "succeeded",
        },
      };
      render(
        <MemoryRouter initialEntries={["/account"]}>
          <Routes>
            <Route path="/account" element={<ProtectedRoute><p>Account</p></ProtectedRoute>} />
            <Route path="/login" element={<h1>Login</h1>} />
          </Routes>
        </MemoryRouter>,
      );
      expect(screen.getByText("Account")).toBeInTheDocument();
    },
  );

  it.each([
    ["staff", ["staff", "admin"], true],
    ["admin", ["staff", "admin"], true],
    ["customer", ["staff", "admin"], false],
  ])(
    "applies role %s against allowed roles %j",
    (role, allowedRoles, allowed) => {
      authTestState.current = {
        auth: {
          user: { id: 1, role },
          token: "test-token",
          status: "succeeded",
        },
      };
      render(
        <MemoryRouter initialEntries={["/protected"]}>
          <Routes>
            <Route
              path="/protected"
              element={<ProtectedRoute roles={allowedRoles}><p>Protected</p></ProtectedRoute>}
            />
            <Route path="/" element={<h1>Homepage</h1>} />
          </Routes>
        </MemoryRouter>,
      );
      if (allowed) {
        expect(screen.getByText("Protected")).toBeInTheDocument();
      } else {
        expect(screen.getByRole("heading", { name: "Homepage" })).toBeInTheDocument();
      }
    },
  );

  it("shows loading state while authentication is pending", () => {
    authTestState.current = {
      auth: { user: null, token: null, status: "loading" },
    };
    render(
      <MemoryRouter initialEntries={["/checkout"]}>
        <Routes>
          <Route path="/checkout" element={<ProtectedRoute><p>Checkout</p></ProtectedRoute>} />
        </Routes>
      </MemoryRouter>,
    );
    expect(document.querySelector("svg")).not.toBeNull();
  });
});

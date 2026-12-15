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
});

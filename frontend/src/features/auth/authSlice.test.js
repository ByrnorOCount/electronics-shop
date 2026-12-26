import { beforeEach, describe, expect, it } from "vitest";
import authReducer, {
  logout,
  setCredentials,
  setUser,
  selectToken,
  selectUser,
} from "./authSlice";

describe("authSlice reducers", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it.each(["customer", "staff", "admin"])(
    "stores credentials for role %s",
    (role) => {
      const state = authReducer(
        { user: null, token: null, status: "idle", error: null },
        setCredentials({ user: { id: 1, role }, token: "jwt-token" }),
      );
      expect(state.user.role).toBe(role);
      expect(state.token).toBe("jwt-token");
      expect(state.status).toBe("succeeded");
      expect(localStorage.getItem("token")).toBe("jwt-token");
    },
  );

  it.each([1, 2, 10, 100, 999])("stores user id %i", (id) => {
    const state = authReducer(
      undefined,
      setUser({ id, name: "Test User", role: "customer" }),
    );
    expect(state.user.id).toBe(id);
    expect(JSON.parse(localStorage.getItem("user")).id).toBe(id);
  });

  it.each([null, "", "customer", "staff", "admin"])(
    "does not retain a social placeholder token %j",
    (role) => {
      const state = authReducer(
        { user: { id: 1, role }, token: "social_login", status: "succeeded", error: null },
        setCredentials({ user: { id: 1, role }, token: "social_login" }),
      );
      expect(state.token).toBe("social_login");
      expect(state.status).toBe("succeeded");
      expect(localStorage.getItem("token")).toBeNull();
    },
  );

  it("clears all local authentication state on logout", () => {
    localStorage.setItem("token", "jwt-token");
    localStorage.setItem("user", JSON.stringify({ id: 1, role: "customer" }));
    const state = authReducer(
      { user: { id: 1, role: "customer" }, token: "jwt-token", status: "succeeded", error: null },
      logout(),
    );
    expect(state).toEqual({ user: null, token: null, status: "idle", error: null });
    expect(localStorage.getItem("token")).toBeNull();
    expect(localStorage.getItem("user")).toBeNull();
  });

  it.each([null, "", "jwt-token", "social_login"])(
    "selects token %j",
    (token) => {
      expect(selectToken({ auth: { token } })).toBe(token);
    },
  );

  it.each([
    null,
    { id: 1, role: "customer" },
    { id: 2, role: "staff" },
    { id: 3, role: "admin" },
  ])("selects user %j", (user) => {
    expect(selectUser({ auth: { user } })).toBe(user);
  });
});

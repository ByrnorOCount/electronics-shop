import { test, expect } from "@playwright/test";

const login = async (page, email) => {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill("Password123!");
  await Promise.all([
    page.waitForResponse(
      (response) =>
        response.url().endsWith("/api/auth/login") &&
        response.request().method() === "POST",
    ),
    page.getByRole("button", { name: "Login", exact: true }).click(),
  ]);
  await expect(page).toHaveURL(/\/profile$/);
};

test("customer login route is reachable", async ({ page }) => {
  await page.goto("/login");
  await expect(page.getByRole("heading", { name: "Login" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Login" })).toBeVisible();
});

test("checkout redirects an unauthenticated customer to login", async ({ page }) => {
  await page.goto("/checkout");
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole("heading", { name: "Login" })).toBeVisible();
});

test("unknown routes show the not-found page", async ({ page }) => {
  await page.goto("/route-that-does-not-exist");
  await expect(page.getByRole("heading", { name: "404" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Go to Homepage" })).toBeVisible();
});

test("unauthenticated staff routes redirect to login", async ({ page }) => {
  await page.goto("/staff");
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole("heading", { name: "Login" })).toBeVisible();
});

test("seeded customer can log in and open the profile", async ({ page }) => {
  await login(page, "john.doe@example.com");
  await expect(page).toHaveURL(/\/profile$/);
  await expect(page.getByRole("heading", { name: "Welcome, John Doe!" })).toBeVisible();
});

test("seeded customer can add a catalog product to the cart", async ({ page }) => {
  await login(page, "john.doe@example.com");
  await page.goto("/products/1");
  await expect(
    page.getByRole("heading", {
      name: "Raspberry Pi 4 Model B 4GB",
      exact: true,
    }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Add to Cart" }).click();
  await page.goto("/cart");
  await expect(page.getByRole("heading", { name: "Your Cart" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Raspberry Pi 4 Model B 4GB" })).toBeVisible();
});

test("seeded staff can open the dashboard and staff product list", async ({ page }) => {
  await login(page, "staff@example.com");
  await page.goto("/staff");
  await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
  await page.goto("/staff/products");
  await expect(page.getByRole("heading", { name: "Manage Products" })).toBeVisible();
});

test("seeded staff can open order management", async ({ page }) => {
  await login(page, "staff@example.com");
  await page.goto("/staff/orders");
  await expect(page.getByRole("heading", { name: "Manage Orders" })).toBeVisible();
});

test("seeded admin can open the dashboard and user management", async ({ page }) => {
  await login(page, "admin@example.com");
  await page.goto("/staff");
  await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
  await page.goto("/admin/users");
  await expect(page.getByRole("heading", { name: "Manage Users" })).toBeVisible();
  await expect(page.getByText("admin@example.com").first()).toBeVisible();
});

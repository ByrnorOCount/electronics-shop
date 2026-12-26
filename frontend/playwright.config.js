import { defineConfig, devices } from "@playwright/test";
import dotenv from "dotenv";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const configDir = dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: resolve(configDir, "../backend/.env") });

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 2 : 0,
  reporter: process.env.CI
    ? [["html", { open: "never" }], ["github"]]
    : [["list"]],
  use: {
    baseURL: "http://127.0.0.1:4173",
    trace: "on-first-retry",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
  webServer: [
    {
      command: "npm run start --prefix ../backend",
      url: "http://127.0.0.1:3002/api",
      reuseExistingServer: false,
      timeout: 60_000,
      env: {
        NODE_ENV: "test",
        PORT: "3002",
        DB_HOST: "127.0.0.1",
        DB_PORT: "5432",
        DB_USER: process.env.DB_USER || "postgres",
        DB_PASSWORD: process.env.DB_PASSWORD || "postgres",
        DB_DATABASE: "electronics_shop_test",
        BACKEND_URL: "http://127.0.0.1:3002",
        FRONTEND_URL: "http://127.0.0.1:4173",
        JWT_SECRET: "playwright-only-jwt-secret",
        JWT_EXPIRES_IN: "24h",
        STRIPE_SECRET_KEY: "sk_test_playwright",
        STRIPE_WEBHOOK_SECRET: "whsec_playwright",
        GOOGLE_CLIENT_ID: "playwright-google",
        GOOGLE_CLIENT_SECRET: "playwright-google-secret",
        FACEBOOK_APP_ID: "playwright-facebook",
        FACEBOOK_APP_SECRET: "playwright-facebook-secret",
        SHIPPING_PROVIDER: "local",
      },
    },
    {
      command:
        "npm run build && npm run preview -- --host 127.0.0.1 --port 4173",
      url: "http://127.0.0.1:4173",
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
      env: {
        VITE_API_BASE_URL: "http://127.0.0.1:3002/api",
      },
    },
  ],
});

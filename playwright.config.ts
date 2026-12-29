import { randomUUID } from "node:crypto";
import path from "node:path";
import { defineConfig } from "@playwright/test";

// Never point write tests at a running development server or a remote store.
const baseURL = "https://localhost:3299";
const run = process.env.LIBERTY_TEST_RUN ??= randomUUID();
const env = {
  LIBERTY_TEST_RUN: run,
  LIBERTY_DATA_DIR: path.resolve(".data", "e2e-" + run),
  LANDING_URL: baseURL, ADMIN_USERNAME: "admin@libertyenruta.com", ADMIN_PASSWORD: run,
  ADMIN_SITE_URL: baseURL, ADMIN_ACTIVATION_EMAIL: "gift@example.test", ADMIN_RECOVERY_EMAIL: "admin@libertyenruta.com",
  ADMIN_MAIL_FROM: "sender@example.test", RESEND_API_KEY: randomUUID(),
  RECAPTCHA_API_KEY: "", RECAPTCHA_SITE_KEY: "", RECAPTCHA_PROJECT_ID: "",
  ADMIN_DEMO_ENABLED: "true", RESEND_RECEIVING_API_KEY: "", VERCEL_ENV: "",
  ADMIN_SESSION_SECRET: randomUUID(), VERCEL: "", LIBERTY_SUPABASE_URL: "", LIBERTY_SUPABASE_SECRET_KEY: "",
  PAYLOAD_URL: "",
  INSTAGRAM_PUBLISH_ENABLED: "false", INSTAGRAM_ACCESS_TOKEN: "", PLACE_SEARCH_API_URL: "",
};
Object.assign(process.env, env);

export default defineConfig({
  testDir: "./e2e",
  workers: 1,
  retries: process.env.CI ? 2 : 0,
  timeout: 90_000,
  expect: { timeout: 15_000 },
  outputDir: ".data/playwright-results",
  reporter: "list",
  use: { baseURL, ignoreHTTPSErrors: true, actionTimeout: 20_000, navigationTimeout: 45_000 },
  projects: [
    { name: "chromium", use: { browserName: "chromium" } },
    { name: "firefox", use: { browserName: "firefox" } },
    { name: "webkit", use: { browserName: "webkit" } },
  ],
  webServer: {
    command: "node e2e/server.mjs",
    ignoreHTTPSErrors: true,
    url: baseURL,
    env,
    reuseExistingServer: false,
  },
});

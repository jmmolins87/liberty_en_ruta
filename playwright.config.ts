import { randomUUID } from "node:crypto";
import path from "node:path";
import { defineConfig } from "@playwright/test";

// Never point write tests at a running development server or a remote store.
const baseURL = "https://localhost:3199";
const run = process.env.LIBERTY_TEST_RUN ??= randomUUID();
const env = {
  LIBERTY_DATA_DIR: path.resolve(".data", "e2e-" + run),
  LANDING_URL: baseURL, ADMIN_USERNAME: "test-" + run, ADMIN_PASSWORD: run,
  ADMIN_SITE_URL: baseURL, ADMIN_RECOVERY_EMAIL: "owner@example.test",
  ADMIN_MAIL_FROM: "sender@example.test", RESEND_API_KEY: randomUUID(),
  ADMIN_SESSION_SECRET: randomUUID(), VERCEL: "", BLOB_READ_WRITE_TOKEN: "",
  INBOX_READ_WRITE_TOKEN: "", PAYLOAD_URL: "",
  INSTAGRAM_PUBLISH_ENABLED: "false", INSTAGRAM_ACCESS_TOKEN: "",
};
Object.assign(process.env, env);

export default defineConfig({
  testDir: "./e2e",
  workers: 1,
  outputDir: ".data/playwright-results",
  reporter: "list",
  use: { baseURL, ignoreHTTPSErrors: true },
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

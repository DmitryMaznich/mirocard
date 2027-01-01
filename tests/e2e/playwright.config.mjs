import { defineConfig, devices } from "@playwright/test";

const APP_PORT = process.env.E2E_APP_PORT || "4310";
const MAIL_PORT = process.env.E2E_MAIL_PORT || "4311";

export default defineConfig({
  testDir: ".",
  outputDir: "../../output/test-results",
  timeout: 90_000,
  fullyParallel: false,
  workers: 1,
  reporter: [["list"], ["html", { outputFolder: "../../output/e2e-report", open: "never" }]],
  use: {
    baseURL: `http://127.0.0.1:${APP_PORT}`,
    locale: "ru-RU", // any other language opens the language question first (FirstLanguageScreen.jsx)
    headless: process.env.HEADLESS === "1",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    video: "retain-on-failure",
  },
  webServer: {
    command: `node scripts/test-env/run-prod-like.mjs --app-port ${APP_PORT} --mail-port ${MAIL_PORT}`,
    cwd: "../..",
    url: `http://127.0.0.1:${APP_PORT}/api/healthz`,
    reuseExistingServer: true,
    timeout: 180_000,
  },
  projects: [
    // iPhone viewport/UA/touch on Chrome: Smart App Control blocks WebKit's
    // unsigned DLLs on this machine. Real Safari is covered by docs/testing/device-checklist.md.
    { name: "iphone", use: { ...devices["iPhone 13"], browserName: "chromium", channel: "chrome" } },
    // channel "chrome": the installed, signed Google Chrome. Windows Smart App
    // Control blocks Playwright's freshly downloaded unsigned chromium build.
    { name: "android", use: { ...devices["Pixel 7"], channel: "chrome" } },
  ],
});

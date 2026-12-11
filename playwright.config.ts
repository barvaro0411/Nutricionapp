import { defineConfig, devices } from "@playwright/test";

const externalBaseURL = process.env.PLAYWRIGHT_BASE_URL;
const localBaseURL = "http://localhost:4173";
const chromiumChannel = process.env.PLAYWRIGHT_CHROMIUM_CHANNEL || undefined;

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: "list",
  use: {
    baseURL: externalBaseURL || localBaseURL,
    trace: "on-first-retry",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"], ...(chromiumChannel ? { channel: chromiumChannel } : {}) },
    },
    {
      name: "mobile-chrome",
      use: { ...devices["Pixel 5"], ...(chromiumChannel ? { channel: chromiumChannel } : {}) },
    },
    {
      name: "iphone-webkit",
      use: { ...devices["iPhone 15 Pro"] },
    },
  ],
  webServer: externalBaseURL
    ? undefined
    : {
        command: "sirv dist --single --host localhost --port 4173 --quiet",
        url: localBaseURL,
      },
});

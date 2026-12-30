import { defineConfig } from "@playwright/test";

// Two servers: the normal build (preview mode, the way the site ships) and a test build
// with ordering open and a fake WhatsApp number, so the order flow can be tested.
export default defineConfig({
  testDir: "e2e",
  timeout: 30_000,
  fullyParallel: true,
  reporter: "list",
  use: {
    launchOptions: { executablePath: process.env.CHROME_PATH ?? "/usr/bin/google-chrome", args: ["--no-sandbox"] },
  },
  projects: [
    { name: "preview", testMatch: /(preview|pwa|fit)\.spec\.ts/, use: { baseURL: "http://localhost:3100" } },
    { name: "ordering", testMatch: /(ordering|support|admin)\.spec\.ts/, use: { baseURL: "http://localhost:3101" } },
    { name: "tools", testMatch: /tool\.spec\.ts/ },
  ],
  webServer: [
    { command: "npx next start -p 3100", url: "http://localhost:3100", reuseExistingServer: true, timeout: 60_000 },
    {
      command: "NEXT_DIST_DIR=.next-test NEXT_PUBLIC_SNAGZO_TEST=1 npx next start -p 3101",
      url: "http://localhost:3101",
      reuseExistingServer: true,
      timeout: 60_000,
    },
  ],
});

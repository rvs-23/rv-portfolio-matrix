/** Real browsers against the built site: `npm run test:browser`. */

import { defineConfig, devices } from "@playwright/test";

const PORT = 4390;

export default defineConfig({
  testMatch: "*.browser.js",
  outputDir: "../../node_modules/.cache/browser-tests",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  workers: 2, // the rain is heavy: more at once makes everything slow
  use: { baseURL: `http://localhost:${PORT}` },
  projects: [
    { name: "chromium", use: devices["Desktop Chrome"] },
    { name: "webkit", use: devices["Desktop Safari"] },
  ],
  webServer: {
    command: `npx vite preview --port ${PORT} --strictPort`,
    cwd: "../..",
    port: PORT,
  },
});

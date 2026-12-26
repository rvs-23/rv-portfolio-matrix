/** What every browser test starts from: a silent page, on which any error fails the test. */

import { readFileSync } from "node:fs";
import { test as base, expect } from "@playwright/test";

const headers = readFileSync(new URL("../../public/_headers", import.meta.url), "utf8");
const policy = /Content-Security-Policy: (.+)/.exec(headers)[1];

export const test = base.extend({
  page: async ({ page }, use) => {
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => message.type() === "error" && errors.push(message.text()));
    // Without it nothing can play: a test that tried would fail instead of making a sound.
    await page.addInitScript(() => delete window.AudioContext);
    // Only Cloudflare reads `_headers`, so the policy is added here.
    await page.route("**/*", async (route) => {
      if (route.request().resourceType() !== "document") return route.continue();
      const response = await route.fetch();
      return route.fulfill({ response, headers: { ...response.headers(), "content-security-policy": policy } });
    });
    await use(page);
    expect(errors).toEqual([]);
  },
});

export { expect };

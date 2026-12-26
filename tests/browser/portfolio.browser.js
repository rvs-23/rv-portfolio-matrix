import { readFileSync } from "node:fs";
import { expect, test } from "./page.js";

const sitemap = readFileSync(new URL("../../dist/sitemap.xml", import.meta.url), "utf8");
const pages = [...sitemap.matchAll(/<loc>https:\/\/[^/]+(\/[^<]*)<\/loc>/g)].map(([, path]) => path);

test("every page opens, and fits a narrow phone", async ({ page }) => {
  expect(pages.length).toBeGreaterThan(3);
  await page.setViewportSize({ width: 320, height: 640 });
  for (const path of [...pages, "/fretboard/"]) {
    await page.goto(path);
    await expect(page.locator("h1").first(), path).toBeAttached();
    expect(await page.evaluate(() => document.documentElement.scrollWidth), path).toBeLessThanOrEqual(320);
  }
});

test("an entry opens in place, and closes again", async ({ page }) => {
  await page.goto("/");
  await page.locator('.lists a[href="#nebula"]').click();
  await expect(page.locator(".detail h3")).toContainText("Nebula");
  await expect(page.locator(".hello")).toBeHidden();
  await page.getByRole("button", { name: "Close" }).click();
  await expect(page.locator(".detail")).toHaveCount(0);
  await expect(page.locator(".hello")).toBeVisible();
});

test("a link to an entry opens the timeline there", async ({ page }) => {
  await page.goto("/#nebula");
  await expect(page.locator("#timeline #nebula")).toBeInViewport();
  await expect(page.locator(".swap input")).toBeChecked();
});

test("the checkbox swaps the lists for the timeline", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("#timeline")).toBeHidden();
  await page.locator(".swap input").check();
  await expect(page.locator("#timeline")).toBeVisible();
  await expect(page.locator(".lists")).toBeHidden();
});

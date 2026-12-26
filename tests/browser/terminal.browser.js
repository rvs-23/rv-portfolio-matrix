import { readFileSync } from "node:fs";
import { devices } from "@playwright/test";
import { expect, test } from "./page.js";

const output = (page) => page.locator("#terminal-output");

async function open(page) {
  await page.goto("/matrix/");
  await expect(page.locator("#loading-screen")).toHaveClass(/hidden/);
}

async function type(page, command) {
  await page.locator("#command-input").fill(command);
  await page.locator("#command-input").press("Enter");
}

/** The rain as a small picture, to compare with another. */
const rain = (page) => page.locator("#matrix-canvas").evaluate((canvas) => canvas.toDataURL("image/jpeg", 0.3));

/** How bright the rain is in a square around `x`, `y`, 0 to 255. */
const light = (page, x, y) =>
  page.locator("#matrix-canvas").evaluate(
    (canvas, [x, y]) => {
      const small = document.createElement("canvas");
      small.width = small.height = 40;
      const ctx = small.getContext("2d");
      const dpr = canvas.width / canvas.clientWidth;
      ctx.drawImage(canvas, (x - 80) * dpr, (y - 80) * dpr, 160 * dpr, 160 * dpr, 0, 0, 40, 40);
      const { data } = ctx.getImageData(0, 0, 40, 40);
      return data.reduce((sum, value, i) => (i % 4 === 3 ? sum : sum + value), 0) / (40 * 40 * 3);
    },
    [x, y],
  );

test("the rain falls, and a command answers", async ({ page }) => {
  await open(page);
  const before = await rain(page);
  await expect.poll(() => rain(page)).not.toBe(before);
  await type(page, "help");
  await expect(output(page)).toContainText("whoami");
});

test("text can be selected and copied", async ({ page }) => {
  await open(page);
  await type(page, "whoami");
  await output(page).getByText("Identity").first().click({ clickCount: 3 });
  expect(await page.evaluate(() => String(window.getSelection()))).toContain("Identity");
});

test("the torch lights the rain around the pointer only", async ({ page }) => {
  await open(page);
  await type(page, "rain torch");
  const { height } = page.viewportSize();
  await page.mouse.move(100, height / 2, { steps: 5 });
  await expect.poll(() => light(page, 100, height / 2)).toBeGreaterThan(5);
  await page.mouse.move(page.viewportSize().width - 100, height / 2, { steps: 5 });
  await expect.poll(() => light(page, 100, height / 2)).toBeLessThan(2);
});

test("a wallpaper is saved at the size that was asked for", async ({ page }) => {
  await open(page);
  await type(page, "wallpaper 1280x720");
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Save PNG" }).click();
  const png = readFileSync(await (await download).path());
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1280, 720]);
});

test("with less motion the rain stands still, until asked", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page);
  const still = await rain(page);
  await page.waitForTimeout(500);
  expect(await rain(page)).toBe(still);
  await page.getByRole("button", { name: "Start the rain" }).click();
  await expect.poll(() => rain(page)).not.toBe(still);
});

test.describe("on a phone", () => {
  const { viewport, userAgent, hasTouch, deviceScaleFactor } = devices["iPhone SE"];
  test.use({ viewport, userAgent, hasTouch, deviceScaleFactor });

  test("the terminal fits, and the keyboard stays closed", async ({ page }) => {
    await open(page);
    const box = await page.locator(".content-container").boundingBox();
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(viewport.width);
    await page.locator("#command-chips .command-chip").first().tap();
    await expect(page.locator("#command-input")).not.toBeFocused();
    await page.locator("#command-input").tap();
    await expect(page.locator("#command-input")).toBeFocused();
  });
});

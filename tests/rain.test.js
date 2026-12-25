// The rain's clock: 60 ticks a second on any screen. And its icons and fonts.
import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { RainClock, TICK_MS } from "../js/rain/clock.js";

/** Run a screen of `hz` for ten seconds; returns ticks a second and frames drawn. */
function run(hz) {
  const clock = new RainClock();
  clock.resume(0);
  let ticks = 0;
  let drawn = 0;
  for (let i = 0; i < hz * 10; i++) {
    const due = clock.due((i * 1000) / hz);
    ticks += due;
    if (due) drawn++;
  }
  return { ticks: ticks / 10, drawn: drawn / 10 };
}

describe("rain clock", () => {
  it.each([25, 30, 50, 75, 90, 100, 120, 144, 240])("falls at the same speed at %i Hz", (hz) => {
    const { ticks, drawn } = run(hz);
    expect(Math.abs(ticks - 60)).toBeLessThan(3);
    expect(drawn).toBeLessThanOrEqual(62);
  });

  it("draws every frame of a 60 Hz screen, even an uneven one", () => {
    const clock = new RainClock();
    clock.resume(0);
    let now = 0;
    for (let i = 0; i < 600; i++) {
      expect(clock.due(now), `frame ${i}`).toBe(1);
      now += 1000 / 59.94 + (i % 2 ? 0.8 : -0.8);
    }
  });

  it("carries on after a pause instead of catching up", () => {
    const clock = new RainClock();
    clock.resume(0);
    clock.due(0);
    expect(clock.due(60_000)).toBe(1);
    expect(clock.due(60_000 + TICK_MS)).toBe(1);
  });
});

describe("icons", () => {
  it("every icon the terminal names is in icons.css", () => {
    const css = readFileSync("css/icons.css", "utf8");
    const code = ["matrix/index.html", ...readdirSync("js", { recursive: true }).filter((f) => f.endsWith(".js")).map((f) => `js/${f}`)]
      .map((f) => readFileSync(f, "utf8"))
      .join("\n");
    const used = new Set(code.match(/\bfa-[a-z]+(?:-[a-z]+)*\b/g));
    expect(used.size).toBeGreaterThan(10);
    for (const icon of used) expect(css, icon).toContain(`.${icon}::before`);
  });
});

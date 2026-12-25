// The rain: its clock, its icons, and the wallpapers made of it.
import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { readWallpaperArgs } from "../matrix/js/commands/wallpaper.js";
import { wallpaper } from "../matrix/js/config/index.js";
import { RainClock, TICK_MS } from "../matrix/js/rain/clock.js";
import { composeField } from "../matrix/js/rain/wallpaper.js";

const rainJson = JSON.parse(readFileSync("public/config/rain.json", "utf8"));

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
    const css = readFileSync("matrix/css/icons.css", "utf8");
    const code = ["matrix/index.html", ...readdirSync("matrix/js", { recursive: true }).filter((f) => f.endsWith(".js")).map((f) => `matrix/js/${f}`)]
      .map((f) => readFileSync(f, "utf8"))
      .join("\n");
    const used = new Set(code.match(/\bfa-[a-z]+(?:-[a-z]+)*\b/g));
    expect(used.size).toBeGreaterThan(10);
    for (const icon of used) expect(css, icon).toContain(`.${icon}::before`);
  });
});

describe("wallpaper", () => {
  const read = (...args) => readWallpaperArgs(args, wallpaper);

  it("is 4K unless a size is named", () => {
    expect(read()).toEqual({ width: 3840, height: 2160, scale: 2, seed: undefined });
    expect(read("--4K")).toMatchObject({ width: 3840, height: 2160, scale: 2 });
    expect(read("3440x1440", "#k3f9q2")).toMatchObject({ width: 3440, height: 1440, seed: "k3f9q2" });
    expect(read("#abc")).toMatchObject({ width: 3840, seed: "abc" });
    expect(read("--phone")).toMatchObject({ width: 1440, height: 3200 });
    expect(readWallpaperArgs([], wallpaper, "phone")).toEqual(read("phone"));
  });

  it("refuses what it can't make", () => {
    for (const args of [["big"], ["100x100"], ["99999x1080"], ["4k", "2k"], ["constructor"], ["4k", "abc"], ["#<b>"]]) {
      expect(read(...args), args.join(" ")).toHaveProperty("error");
    }
  });

  const compose = (seed, more = {}) =>
    composeField({
      cols: 60, rows: 50, seed,
      config: { ...rainJson.defaultConfig },
      glyphs: rainJson.fontSets.classic.glyphs,
      phrases: ["There is no spoon", "x".repeat(400)],
      ...more,
    });

  it("makes the same rain from the same seed, and another from another", () => {
    const shape = (field) => JSON.stringify(field.grid);
    expect(shape(compose("abc"))).toBe(shape(compose("abc")));
    expect(shape(compose("abc"))).not.toBe(shape(compose("abd")));
  });

  it("freezes nothing halfway, and hides one whole phrase at most", () => {
    let withPhrase = 0;
    for (let i = 0; i < 40; i++) {
      const cells = compose(`seed${i}`).grid.flat();
      expect(cells.every((c) => c.prevChar === null)).toBe(true);
      const letters = cells.filter((c) => c.brightness > 0 && /[A-Za-y]/.test(c.char));
      if (letters.length) {
        withPhrase++;
        expect(letters.map((c) => c.char).join("")).toBe("Thereisnospoon");
      }
    }
    expect(withPhrase).toBeGreaterThan(8);
    expect(withPhrase).toBeLessThan(32);
  });

  it("composes every preset", () => {
    for (const [name, preset] of Object.entries(rainJson.presets)) {
      if (!preset.config) continue;
      const lit = compose("a", { config: preset.config }).grid.flat().filter((c) => c.brightness > 0.05);
      expect(lit.length, name).toBeGreaterThan(20);
    }
  });
});

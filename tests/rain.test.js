// The rain: its clock, its icons, and the wallpapers made of it.
import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { readWallpaperArgs } from "../matrix/js/commands/wallpaper.js";
import { wallpaper } from "../matrix/js/config/index.js";
import { RainClock, TICK_MS } from "../matrix/js/rain/clock.js";
import RainEngine from "../matrix/js/rain/engine.js";
import { RainField } from "../matrix/js/rain/field.js";
import { Reaction, somewhere } from "../matrix/js/rain/reaction.js";
import { shrinkToFit } from "../matrix/js/rain/sprites.js";
import { composeField, seededRandom } from "../matrix/js/rain/wallpaper.js";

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

describe("the rain itself", () => {
  const fall = (seconds) => {
    const field = new RainField({ config: { ...rainJson.defaultConfig, sentientChance: 0 }, glyphs: "ab", random: seededRandom("fall") });
    field.resize(60, 50);
    for (let i = 1; i <= seconds * 60; i++) field.tick(i * TICK_MS);
    return field;
  };

  it("lights only what falls after a theme change in the new colours", () => {
    const field = fall(3);
    const lit = () => field.grid.flat().filter((c) => c.brightness > 0.05);
    const start = 3 * 60;
    field.era++;
    field.tick((start + 1) * TICK_MS);
    expect(lit().filter((c) => c.era === 0).length).toBeGreaterThan(lit().length * 0.9);
    for (let i = 2; i <= 6 * 60; i++) field.tick((start + i) * TICK_MS);
    expect(lit().every((c) => c.era === 1)).toBe(true);
  });
});

describe("the rain near the terminal", () => {
  const box = /** @type {any} */ ({ left: 0, right: 10, top: 0, bottom: 10 });
  const wait = (reaction, from, to) => {
    for (let t = from; t <= to; t += TICK_MS) reaction.tick(t);
  };

  it("steps back while someone types, and returns", () => {
    const reaction = new Reaction();
    expect(reaction.now(0)).toBeNull();
    reaction.hush(box, 0);
    wait(reaction, 0, 1000);
    expect(reaction.now(1000)?.quiet?.amount).toBeGreaterThan(0.9);
    wait(reaction, 1000, 6000);
    expect(reaction.now(6000)).toBeNull();
  });

  it("lets drops spread and fade, a few at a time", () => {
    const reaction = new Reaction();
    reaction.ripple({ x: 40, y: 60 }, 0);
    const [early, late] = [reaction.now(100)?.drops[0], reaction.now(1500)?.drops[0]];
    expect(late).toMatchObject({ x: 40, y: 60 });
    expect(late.radius).toBeGreaterThan(early.radius);
    expect(late.strength).toBeLessThan(early.strength);
    expect(reaction.now(2000)).toBeNull();

    for (let i = 0; i < 50; i++) reaction.ripple({ x: i, y: i }, 3000);
    expect(reaction.now(3100)?.drops.length).toBeLessThan(10);
  });

  it("finds a new place for each drop, never behind the terminal", () => {
    const random = seededRandom("drops");
    const desktop = { screen: { width: 1440, height: 900 }, box: { left: 220, right: 1220, top: 190, bottom: 650 } };
    const phone = { screen: { width: 390, height: 780 }, box: { left: 20, right: 370, top: 108, bottom: 616 } };
    for (const { screen, box } of [desktop, phone]) {
      const places = Array.from({ length: 5000 }, () => somewhere(/** @type {any} */ (box), screen, random));
      expect(places.every(({ x, y }) => x > 0 && x < screen.width && y > 0 && y < screen.height)).toBe(true);
      expect(places.some(({ x, y }) => x >= box.left && x <= box.right && y >= box.top && y <= box.bottom)).toBe(false);
      expect(new Set(places.map(({ x }) => Math.round((10 * x) / screen.width))).size).toBeGreaterThan(8);
    }
    const full = /** @type {any} */ ({ left: 0, right: 1440, top: 0, bottom: 900 });
    expect(somewhere(full, desktop.screen, random).x).toBeGreaterThan(0);
  });
});

describe("the engine", () => {
  it("changes only the preset for `rain preset default`", () => {
    const engine = Object.assign(Object.create(RainEngine.prototype), {
      presets: rainJson.presets,
      fontSets: rainJson.fontSets,
      defaultConfig: { ...rainJson.defaultConfig, fontFamily: rainJson.fontSets.classic.fontFamily },
      activeFontSet: "combined",
      activePresetName: "storm",
      extras: new Set(["ripple"]),
      motion: true,
      torch: true,
      sound: { follow: vi.fn() },
      start: vi.fn(),
    });
    engine.applyPreset("default");
    expect(engine).toMatchObject({ activePresetName: "default", activeFontSet: "combined", motion: true, torch: true });
    expect(engine.activeConfig.fontFamily).toBe(rainJson.fontSets.combined.fontFamily);
    expect(engine.activeConfig.speed).toBe(rainJson.defaultConfig.speed);
    expect([...engine.extras]).toEqual(["ripple"]);
    expect(engine.sound.follow).toHaveBeenCalledWith("default");
  });
});

describe("the pictures of the glyphs", () => {
  const megabytes = (size, glyphs) => ((glyphs + 60) * 20 * (size * shrinkToFit(size, glyphs)) ** 2 * 4) / 1e6;

  it("are full size for every set at the usual sizes, on a phone and on a 4K screen", () => {
    for (const { glyphs } of Object.values(rainJson.fontSets)) {
      expect(shrinkToFit(78, glyphs.length), "16px at 3x").toBeGreaterThan(0.95);
      expect(shrinkToFit(52, glyphs.length), "16px at 2x").toBe(1);
    }
  });

  it("never take more memory than a phone has", () => {
    for (const size of [60, 100, 170, 300]) {
      for (const { glyphs } of Object.values(rainJson.fontSets)) expect(megabytes(size, glyphs.length)).toBeLessThanOrEqual(151);
    }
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

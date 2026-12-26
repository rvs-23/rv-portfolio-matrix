// @ts-check
/**
 * @file matrix/js/commands/rain.js
 * `rain` shows how the rain is set; `rain <part> <value>` changes one part.
 */

import { closestName } from "../closest.js";
import { choices, done, problem, runLink, title } from "../print.js";
import { load, save } from "../settings.js";
import { own } from "../utils.js";

/** @typedef {import("../rain/engine.js").default} RainEngine */

export const GRAVITY_LEVELS = {
  moon: { value: 0.15, desc: "Barely speeds up." },
  earth: { value: 0.4, desc: "Streams visibly pick up speed." },
  jupiter: { value: 0.75, desc: "Streams crawl at the top and race at the bottom." },
};

const SIZE = { min: 8, max: 40 };
const TORCH = { min: 40, max: 600 };
const GLYPH_SPEED = { min: 1, max: 30 };

/** Small touches the rain draws, and keeps for the next visit. All off until someone asks. */
const EXTRAS = {
  themefall: "A new theme comes down with the rain.",
  focus: "The rain dims around the terminal while you type.",
  ripple: "Enter lets a drop fall somewhere in the rain.",
};

/** Everything that is only on or off. */
const SWITCHES = {
  torch: "A warm light follows the pointer in the dark.",
  sound: "Hear the streams fall.",
  ...EXTRAS,
};

const LESS_MOTION = "Your device asks for less motion.";

/** Why something has no effect now, and the way out. */
const standingStill = (/** @type {string} */ so, /** @type {RainEngine} */ rain) =>
  problem(`The rain is standing still, so there is ${so}.`, `${rain.calm ? `${LESS_MOTION} ` : ""}${runLink("rain motion on", "Start the rain")}`);

/** For a visitor who never asked for a still picture here. Empty if the rain falls. */
export function whyStill(/** @type {RainEngine} */ rain) {
  if (rain.falling || rain.motion !== null) return "";
  return `<div>The rain is standing still. ${LESS_MOTION} ${runLink("rain motion on", "Start the rain")}</div>`;
}

/** A whole number in range, as `20` or `20px`. Anything else is null. */
function wholeNumber(/** @type {string} */ text, { min, max }) {
  const value = /^\d+(px)?$/.test(text) ? parseInt(text, 10) : NaN;
  return value >= min && value <= max ? value : null;
}

/** Keep the look for the next visit. @param {RainEngine} rain */
function remember(rain) {
  const size = rain.activeConfig.font;
  save("preset", rain.activePresetName);
  save("font", rain.activeFontSet);
  save("size", size === rain.presetConfig.font ? null : size);
  save("extras", [...rain.extras].join(" ") || null);
  save("motion", rain.motion === null ? null : rain.motion ? "on" : "off");
}

/** The look of the last visit, if it still exists. @param {RainEngine} rain */
export function restoreRain(rain) {
  const preset = load("preset");
  const font = load("font");
  const size = wholeNumber(load("size") ?? "", SIZE);
  if (preset !== "default" && own(rain.presets, preset)) rain.applyPreset(preset);
  if (font !== rain.activeFontSet && own(rain.fontSets, font)) rain.setFontSet(font);
  if (size) rain.updateParameter("font", size);
  for (const name of (load("extras") ?? "").split(" ")) {
    if (own(EXTRAS, name)) rain.setExtra(name, true);
  }
  const motion = load("motion");
  if (motion === "on" || motion === "off") rain.setMotion(motion === "on");
}

function gravityName(/** @type {RainEngine} */ rain) {
  const now = rain.activeConfig.gravityAccel ?? 0;
  const level = Object.entries(GRAVITY_LEVELS).find(([, l]) => l.value === now);
  return level?.[0] ?? (now ? String(now) : "off");
}

/** The part of an extra: on, off, or the other one if nothing was typed. */
const extra = (/** @type {keyof typeof EXTRAS} */ name) => (/** @type {string | undefined} */ typed, /** @type {RainEngine} */ rain) => {
  if (typed !== undefined && typed !== "on" && typed !== "off") return notOnOff(name, typed);
  const on = typed === undefined ? !rain.extras.has(name) : typed === "on";
  if (on && !rain.falling) return standingStill(`no ${name} to see`, rain);
  rain.setExtra(name, on);
  remember(rain);
  const next = name === "themefall" ? `Pick a ${runLink("theme")} to see it.` : "";
  const label = name[0].toUpperCase() + name.slice(1);
  return on ? done(`${label} on. ${EXTRAS[name]}`, next) : done(`${label} off.`);
};

const notOnOff = (/** @type {string} */ part, /** @type {string} */ typed) =>
  problem(`'${typed}' isn't a ${part} setting.`, `Use ${runLink(`rain ${part} on`)} or ${runLink(`rain ${part} off`)}.`);

/**
 * Each part takes what was typed after it (undefined if nothing was) and
 * returns what to print.
 * @type {Record<string, (typed: string | undefined, rain: RainEngine) => string>}
 */
const PARTS = {
  preset(typed, rain) {
    if (typed === undefined) {
      const items = Object.entries(rain.presets).map(([name, { description }]) => ({
        command: `rain preset ${name}`,
        label: name,
        note: description,
        current: name === rain.activePresetName,
      }));
      return title("Rain presets") + choices(items);
    }
    const preset = own(rain.presets, typed);
    if (!preset) return unknown("preset", typed, rain.presets);
    rain.applyPreset(typed);
    remember(rain);
    return done(`Preset: ${typed}. ${preset.description}`);
  },

  font(typed, rain) {
    if (typed === undefined) {
      const items = Object.entries(rain.fontSets).map(([name, { description }]) => ({
        command: `rain font ${name}`,
        label: name,
        note: description,
        current: name === rain.activeFontSet,
      }));
      return title("Rain fonts") + choices(items);
    }
    const font = own(rain.fontSets, typed);
    if (!font) return unknown("font", typed, rain.fontSets);
    rain.setFontSet(typed);
    remember(rain);
    return done(`Font: ${typed}. ${font.description}`);
  },

  size(typed, rain) {
    const usual = rain.presetConfig?.font;
    if (typed === undefined) {
      const now = rain.activeConfig.font;
      const items = [...new Set([12, 16, 20, 26, usual, now])]
        .sort((a, b) => a - b)
        .map((px) => ({
          command: px === usual ? "rain size reset" : `rain size ${px}`,
          label: `${px}px`,
          current: px === now,
        }));
      return title("Rain size") + choices(items) + `<div>Any size from ${SIZE.min} to ${SIZE.max} works.</div>`;
    }
    const size = typed === "reset" ? usual : wholeNumber(typed, SIZE);
    if (!size) return problem(`'${typed}' isn't a size.`, `Use ${SIZE.min} to ${SIZE.max}, like ${runLink("rain size 20")}.`);
    rain.updateParameter("font", size);
    void rain.start();
    remember(rain);
    return done(`Size: ${size}px.`);
  },

  gravity(typed, rain) {
    if (typed === undefined) {
      const now = gravityName(rain);
      const items = [["off", "Every stream keeps its speed."], ...Object.entries(GRAVITY_LEVELS).map(([name, l]) => [name, l.desc])];
      return title("Gravity") + choices(items.map(([name, note]) => ({ command: `rain gravity ${name}`, label: name, note, current: name === now })));
    }
    const level = typed === "off" ? { value: 0, desc: "" } : own(GRAVITY_LEVELS, typed);
    if (!level) return unknown("gravity", typed, { off: 0, ...GRAVITY_LEVELS });
    rain.activeConfig.gravityAccel = level.value;
    return done(`Gravity: ${typed}. ${level.desc}`.trim());
  },

  glyphspeed(typed, rain) {
    const cfg = rain.activeConfig;
    if (typed === undefined) {
      return `<div>The characters change every ${cfg.glyphSyncInterval} frames. Set it from ${GLYPH_SPEED.min} (fast) to ${GLYPH_SPEED.max} (slow), like ${runLink("rain glyphspeed 15")}, or ${runLink("rain glyphspeed reset")}.</div>`;
    }
    if (typed === "reset") {
      const { glyphSyncInterval, mutationChance } = rain.presetConfig;
      Object.assign(cfg, { glyphSyncInterval, mutationChance });
    } else {
      const frames = wholeNumber(typed, GLYPH_SPEED);
      if (!frames) return problem(`'${typed}' isn't a glyph speed.`, `Use ${GLYPH_SPEED.min} to ${GLYPH_SPEED.max}, like ${runLink("rain glyphspeed 15")}.`);
      cfg.glyphSyncInterval = frames;
      cfg.mutationChance = Math.max(0.005, 0.06 / Math.sqrt(frames));
    }
    return done(`The characters change every ${cfg.glyphSyncInterval} frames.`);
  },

  motion(typed, rain) {
    if (typed !== undefined && typed !== "on" && typed !== "off") return notOnOff("motion", typed);
    const on = typed === undefined ? !rain.falling : typed === "on";
    rain.setMotion(on);
    remember(rain);
    return done(on ? "Motion on. The rain falls." : "Motion off. The rain stands still.");
  },

  torch(typed, rain) {
    const radius = wholeNumber(typed ?? "", TORCH);
    if (typed !== undefined && !radius && typed !== "on" && typed !== "off") {
      return problem(`'${typed}' isn't a torch size.`, `Use ${TORCH.min} to ${TORCH.max}, like ${runLink("rain torch 200")}, or ${runLink("rain torch off")}.`);
    }
    if (radius) rain.setTorchRadius(radius);
    const on = typed === undefined ? !rain.torch : typed !== "off";
    rain.setTorch(on);
    return done(on ? "Torch on. Move across the rain to light it up." : "Torch off.");
  },

  sound(typed, rain) {
    if (typed !== undefined && typed !== "on" && typed !== "off") return notOnOff("sound", typed);
    if (typed === "off" || (typed === undefined && rain.sound.on)) {
      rain.sound.stop();
      return done("Sound off.");
    }
    if (!rain.falling) {
      return standingStill("nothing to hear", rain);
    }
    rain.sound.play(rain.activePresetName);
    return done("Sound on.", `Each preset has its own: ${runLink("rain preset")}`);
  },

  themefall: extra("themefall"),
  focus: extra("focus"),
  ripple: extra("ripple"),

  reset(_typed, rain) {
    rain.resetToDefaults();
    rain.sound.stop();
    remember(rain);
    return done("The rain is back to its defaults.");
  },
};

/** Tab completion offers these too. */
export const RAIN_SUBCOMMANDS = Object.keys(PARTS);
export const RAIN_SWITCHES = Object.keys(SWITCHES);

/** @param {string} part @param {string} typed @param {object} table */
function unknown(part, typed, table) {
  const close = closestName(typed, Object.keys(table));
  return problem(
    `There is no ${part} called '${typed}'.`,
    close ? `Did you mean ${runLink(`rain ${part} ${close}`)}?` : `See them all: ${runLink(`rain ${part}`)}`,
  );
}

/** @param {RainEngine} rain */
function overview(rain) {
  const now = {
    preset: rain.activePresetName,
    font: rain.activeFontSet,
    size: `${rain.activeConfig.font}px`,
    gravity: gravityName(rain),
    motion: rain.falling ? "on" : `off${rain.motion === null ? `. ${LESS_MOTION}` : ""}`,
    reset: "put everything back",
  };
  /** @type {Record<string, boolean>} */
  const on = { torch: rain.torch, sound: rain.sound.on };
  for (const name of rain.extras) on[name] = true;
  const list = (/** @type {string[][]} */ rows) =>
    choices(rows.map(([part, note]) => ({ command: `rain ${part}`, label: part, note })));
  const extras = Object.entries(SWITCHES).map(([part, does]) => [part, `${on[part] ? "on" : "off"}. ${does}`]);
  return `<div class="groups">${title("The rain now")}${list(Object.entries(now))}${title("Extras")}${list(extras)}</div>`;
}

export default function rainCommand(args, { appendToTerminal, rainEngine }) {
  if (!rainEngine) {
    appendToTerminal(problem("The rain is off, because it failed to load.", "Reload the page to try again."));
    return;
  }
  const [part, typed] = args.map((a) => a.toLowerCase());
  if (part === undefined) return appendToTerminal(overview(rainEngine));

  const change = own(PARTS, part);
  if (change) return appendToTerminal(change(typed, rainEngine));

  // `rain storm` is a fair guess at `rain preset storm`.
  const close = own(rainEngine.presets, part) ? `preset ${part}` : closestName(part, RAIN_SUBCOMMANDS);
  appendToTerminal(
    problem(
      `The rain has no '${part}'.`,
      close ? `Did you mean ${runLink(`rain ${close}`)}?` : `See what it has: ${runLink("rain")}`,
    ),
  );
}

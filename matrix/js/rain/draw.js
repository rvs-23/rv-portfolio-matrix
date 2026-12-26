// @ts-check
/**
 * @file draw.js
 * One picture of a rain field, on any canvas at any size: the screen, or a
 * wallpaper.
 */

import { parseColorRGB } from "./palette.js";

/** The rings of a drop: how far apart, in CSS pixels, and their light on lit cells, on dark ones and in between. */
const WAVE = { length: 80, lit: 0.28, dark: 0.14, sheen: 0.16 };

/** A drop has this many rings behind the first. */
const RINGS = 3;

/** How much light a swell adds at its height. */
const SWELL = 0.3;

/** How far from the terminal the rain is quieter, in CSS pixels, and by how much. */
const QUIET = { reach: 260, most: 0.6 };

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {import("./field.js").RainField} field
 * @param {object} look
 * @param {import("./sprites.js").GlyphSprites} look.sprites
 * @param {import("./bloom.js").Bloom} look.bloom
 * @param {string[]} look.lut Colours by brightness, from `rainPalette`.
 * @param {{ background: string, primary: string, glow: string }} look.colors
 * @param {{ width: number, height: number }} look.cell In device pixels.
 * @param {number} look.scale Device pixels per CSS pixel.
 * @param {number} [look.glowScale] How much wider the glow is than on screen.
 * @param {boolean} [look.live] Shimmer from frame to frame.
 * @param {{ height: number, tint: string } | null} [look.swell] A passing brightness, 0 to 1, that may lean toward a colour.
 * @param {import("./sprites.js").GlyphSprites | null} [look.before] The last theme's glyphs, while they fade.
 * @param {import("./reaction.js").Answer | null} [look.answer] What the rain does about the terminal.
 * @returns {boolean} Whether any of the last theme's glyphs are still lit.
 */
export function drawField(ctx, field, look) {
  const { sprites, bloom, lut, colors, cell: size, scale, glowScale = 1, live = false, swell = null, before = null, answer = null } = look;
  const CFG = field.config;

  // Whole device pixels throughout, so copied glyphs stay sharp.
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.fillStyle = colors.background;
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);

  sprites.prepare(CFG, lut, scale, glowScale, field.glyphs.length);

  let fading = false;
  for (let c = 0; c < field.cols; c++) {
    const x = Math.round(c * size.width);
    const middle = ((c + 0.5) * size.width) / scale;
    const col = field.grid[c];

    for (let r = 0; r < field.rows; r++) {
      const cell = col[r];
      let b = cell.brightness;
      let strength = 1;
      if (answer) {
        const height = ((r + 0.5) * size.height) / scale;
        for (const drop of answer.drops) b = Math.max(0, Math.min(1, b + wave(drop, middle, height, b)));
        if (answer.quiet) strength -= hushed(answer.quiet, middle, height);
      }
      if (b <= 0.01) continue;

      if (live) {
        // Ghost flicker: dim cells occasionally spike brighter for one frame
        if (b > 0.05 && b < 0.25 && Math.random() < 0.006) {
          b += 0.15 + Math.random() * 0.1;
        }
        // Temporal dithering, against bands in the dark
        strength += (Math.random() - 0.5) * 0.02;
      }

      const y = Math.round(r * size.height);
      const old = before !== null && cell.era !== field.era && cell.brightness > 0.01;
      const glyphs = old ? before : sprites;
      fading ||= old;
      if (cell.prevChar) {
        strength *= 0.5; // cross-fade to the new glyph
        glyphs.draw(ctx, cell.prevChar, b, x, y, strength);
      }
      glyphs.draw(ctx, cell.char, b, x, y, strength);
    }
  }

  bloom.add(ctx, (CFG.bloomRadius ?? 8) * glowScale, (CFG.bloomIntensity ?? 0.15) + (swell?.height ?? 0) * SWELL);
  if (CFG.landingGlow > 0) drawLandings(ctx, field, look);
  if (swell?.tint) {
    ctx.globalCompositeOperation = "color"; // takes the colour, and leaves the dark dark
    ctx.globalAlpha = swell.height;
    ctx.fillStyle = swell.tint;
    ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    ctx.globalCompositeOperation = "source-over";
  }
  ctx.globalAlpha = 1;
  if (answer) for (const drop of answer.drops) drawSheen(ctx, drop, colors.glow, scale);
  return fading;
}

/** How much dimmer the rain at `x`, `y` is while someone types. */
function hushed(/** @type {{ box: DOMRect, amount: number }} */ { box, amount }, /** @type {number} */ x, /** @type {number} */ y) {
  const distance = Math.hypot(Math.max(box.left - x, 0, x - box.right), Math.max(box.top - y, 0, y - box.bottom));
  return QUIET.most * amount * Math.max(0, 1 - distance / QUIET.reach);
}

/**
 * The height of the water, `behind` ring lengths inside the first ring. As on
 * a pond, the rings that follow are fainter, with a trough before each.
 */
function water(/** @type {number} */ behind) {
  if (behind < -0.5 || behind > RINGS + 0.25) return 0;
  return Math.cos(behind * 2 * Math.PI) * (behind < 0 ? 1 + 2 * behind : Math.exp(-0.7 * behind));
}

/** What a drop adds to a cell at `x`, `y` that is this bright. */
function wave(/** @type {import("./reaction.js").Drop} */ drop, /** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ brightness) {
  const height = drop.strength * water((drop.radius - Math.hypot(x - drop.x, y - drop.y)) / WAVE.length);
  return brightness > 0.05 ? height * WAVE.lit : Math.max(0, height) * WAVE.dark;
}

/** The light on the water itself, between the characters. */
function drawSheen(/** @type {CanvasRenderingContext2D} */ ctx, /** @type {import("./reaction.js").Drop} */ { x, y, radius, strength }, /** @type {string} */ colour, /** @type {number} */ scale) {
  const { r, g, b } = parseColorRGB(colour, { r: 255, g: 255, b: 255 });
  const outer = radius + WAVE.length / 2;
  const inner = Math.max(0, radius - RINGS * WAVE.length);
  const light = ctx.createRadialGradient(x, y, inner, x, y, outer);
  const stops = RINGS * 10;
  for (let i = 0; i <= stops; i++) {
    const height = water((radius - inner - (i / stops) * (outer - inner)) / WAVE.length);
    light.addColorStop(i / stops, `rgba(${r},${g},${b},${Math.max(0, height) * strength * WAVE.sheen})`);
  }
  ctx.save();
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.globalCompositeOperation = "lighter";
  ctx.fillStyle = light;
  ctx.fillRect(x - outer, y - outer, outer * 2, outer * 2);
  ctx.restore();
}

/** The burst's layers: tight core (fast decay), mid bloom, wide halo. */
const LANDING_LAYERS = [
  { size: 0.3, strength: 0.5, halfLife: 80 },
  { size: 0.7, strength: 0.2, halfLife: 140 },
  { size: 1.5, strength: 0.06, halfLife: 220 },
];

/** Elliptical glow where streams hit the bottom, fading like phosphor. */
function drawLandings(ctx, field, { colors, cell, scale }) {
  const { landingGlow, landingGlowSize = 60 } = field.config;
  field.landings = field.landings.filter((l) => field.time - l.birth <= 600);

  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  for (const { col, birth } of field.landings) {
    for (const layer of LANDING_LAYERS) {
      const alpha =
        landingGlow * layer.strength * Math.exp(((birth - field.time) * Math.LN2) / layer.halfLife);
      if (alpha < 0.003) continue;

      const r = landingGlowSize * layer.size;
      const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
      grad.addColorStop(0, colors.glow);
      grad.addColorStop(0.15, colors.glow);
      grad.addColorStop(0.5, colors.primary);
      grad.addColorStop(1, "transparent");

      // Wider than tall
      ctx.setTransform(scale, 0, 0, scale * 0.4, (col + 0.5) * cell.width, ctx.canvas.height);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = grad;
      ctx.fillRect(-r, -r, r * 2, r);
    }
  }
  ctx.restore();
}

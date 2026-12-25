// @ts-check
/**
 * @file wallpaper.js
 * Rain composed for one picture. It runs unseen for a few seconds in the shape
 * of the picture, so nothing is cropped, and the same seed makes the same one.
 */

import { Bloom } from "./bloom.js";
import { TICK_MS } from "./clock.js";
import { drawField } from "./draw.js";
import { RainField } from "./field.js";
import { rainPalette } from "./palette.js";
import { GlyphSprites } from "./sprites.js";

/** Long enough for the trails to look fallen, not placed. */
const TICKS = 300;

/** The glow is tuned on 2x screens; larger pictures widen it to match. */
const TUNED_SCALE = 2;

/** One picture in this many hides a phrase. */
const PHRASE_ODDS = 2;

/** A repeatable Math.random (mulberry32), seeded with a string. */
export function seededRandom(seed) {
  let a = 0;
  for (const char of seed) a = Math.imul(a ^ char.charCodeAt(0), 0x5bd1e995) ^ (a >>> 13);
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}

/** The rain for a picture: settled, and with nothing caught halfway. */
export function composeField({ cols, rows, seed, config, glyphs, phrases, cooling = false }) {
  const random = seededRandom(seed);
  const field = new RainField({ config: { ...config, sentientChance: 0 }, glyphs, random, cooling });
  field.resize(cols, rows);
  for (let i = 1; i <= TICKS; i++) field.tick(i * TICK_MS);

  // A glyph caught changing into another would be a smudge.
  for (const col of field.grid) for (const cell of col) cell.prevChar = null;

  const fitting = phrases.filter((phrase) => phrase.length <= rows - 4);
  if (fitting.length && random() < 1 / PHRASE_ODDS) {
    writePhrase(field, fitting[Math.floor(random() * fitting.length)], random);
  }
  return field;
}

/** One whole phrase, falling like the rest but dimmer, alone in its column. */
function writePhrase(field, phrase, random) {
  const col = field.grid[Math.floor(random() * field.cols)];
  const top = 2 + Math.floor(random() * (field.rows - phrase.length - 3));
  for (const cell of col) cell.brightness = 0;
  [...phrase].forEach((char, i) => {
    col[top + i].char = char;
    col[top + i].brightness = 0.3 + 0.3 * ((i + 1) / phrase.length);
  });
}

/** @returns {HTMLCanvasElement} */
export function composeWallpaper({ width, height, scale, seed, config, glyphs, phrases, colors, cooling }) {
  // Whole columns and rows, stretched by a hair to end exactly at the edges.
  const cols = Math.max(1, Math.round(width / (config.colW * scale)));
  const rows = Math.max(1, Math.round(height / (config.font * config.lineH * scale)));

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("This browser can't draw a picture that large.");

  const sprites = new GlyphSprites();
  drawField(ctx, composeField({ cols, rows, seed, config, glyphs, phrases, cooling }), {
    sprites,
    bloom: new Bloom(),
    lut: rainPalette(colors),
    colors,
    cell: { width: width / cols, height: height / rows },
    scale,
    glowScale: scale / TUNED_SCALE,
  });
  sprites.clear();
  return canvas;
}

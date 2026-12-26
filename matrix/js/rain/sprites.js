// @ts-check
/**
 * @file sprites.js
 * Pictures of every glyph with its glow, at each step of brightness.
 *
 * A glow (canvas `shadowBlur`) is slow to draw, and a full screen has
 * thousands of glyphs. So each one is drawn once here, then copied.
 */

/** Steps of brightness. Opacity stays continuous, so the steps don't show. */
const LEVELS = 20;
const TOP = LEVELS - 1;

/** From this brightness on, a glyph is a head: full colour, full glow. */
const HEAD = 0.85;

/** Dimmer glyphs have no glow of their own. */
const GLOW_FROM = 0.15;

/** The glow stops growing here, so mid-bright glyphs stay sharp. */
const GLOW_CAP = 0.65;

const PAGE_WIDTH = 2048;

/** An iPhone gives all canvases together about 384 MB, and a new theme needs two sets for a while. */
const BUDGET = 150e6;

/** Phrases bring letters of their own. */
const LETTERS = 60;

/**
 * How much smaller than asked to draw the pictures, so that all of them fit.
 * 1 is full size, which every preset gets. Only very large glyphs go below it.
 */
export function shrinkToFit(/** @type {number} */ size, /** @type {number} */ glyphs) {
  return Math.min(1, Math.sqrt(BUDGET / ((glyphs + LETTERS) * LEVELS * size ** 2 * 4)));
}

/** How solid a glyph is: the trail fades in, the lit part is nearly opaque. */
const opacity = (b) => (b >= HEAD ? 1 : b >= 0.2 ? 0.7 + ((b - 0.2) / 0.65) * 0.3 : b * 4);

/** The opacity each step is drawn at: that of its brightest moment. It is part
 *  of the picture, because a glow shines through a glyph that isn't solid. */
const BAKED = Array.from({ length: LEVELS }, (_, i) => opacity(((i + 1) / TOP) * HEAD));

export class GlyphSprites {
  /** @type {Map<string, { page: HTMLCanvasElement, x: number }>} */
  #slots = new Map();
  /** @type {CanvasRenderingContext2D | null} */
  #page = null;
  /** No memory left for more pictures. The rain goes on with the ones it has. */
  #full = false;
  #look = { font: 0, fontFamily: "", blur: 0, glow: "", lut: /** @type {string[]} */ ([]), scale: 0, glyphs: 0 };
  #shrink = 1;
  #pad = 0;
  #size = 0;

  /** Say what the glyphs look like now, and how many there are. Any change throws the pictures away. */
  prepare({ font, fontFamily, blur, headCol }, lut, scale, glowScale = 1, glyphs = 0) {
    const look = { font, fontFamily, blur: blur * glowScale, glow: headCol, lut, scale, glyphs };
    if (Object.keys(look).every((key) => look[key] === this.#look[key])) return;
    this.#look = look;
    const pad = (/** @type {number} */ shrink) => Math.ceil(shrink * (look.blur * GLOW_CAP * 1.6 + font * scale * 0.15));
    this.#shrink = shrinkToFit(Math.ceil(font * scale) + 2 * pad(1), glyphs);
    this.#pad = pad(this.#shrink);
    this.#size = Math.ceil(font * scale * this.#shrink) + 2 * this.#pad;
    this.clear();
  }

  /** Nothing has been drawn with these yet. */
  get unused() {
    return this.#slots.size === 0;
  }

  clear() {
    // Give the memory back now: phones have little of it for canvases.
    for (const { page } of this.#slots.values()) page.width = 0;
    this.#slots.clear();
    this.#page = null;
    this.#full = false;
  }

  /** Copy a glyph to `x`, `y`, in device pixels. */
  draw(ctx, char, brightness, x, y, strength = 1) {
    const slot = this.#slots.get(char) ?? this.#add(char);
    if (!slot) return;
    const { page, x: from } = slot;
    const level = brightness >= HEAD ? TOP : Math.floor((brightness / HEAD) * TOP);
    const size = this.#size;
    ctx.globalAlpha = Math.min(1, (strength * opacity(brightness)) / BAKED[level]);
    const pad = this.#pad / this.#shrink;
    const wide = size / this.#shrink;
    ctx.drawImage(page, from, level * size, size, size, x - pad, y - pad, wide, wide);
  }

  /** Null if the browser has no memory left for it. */
  #add(char) {
    if (this.#full) return null;
    const { font, fontFamily, lut } = this.#look;
    const scale = this.#look.scale * this.#shrink;
    const blur = this.#look.blur * this.#shrink;
    const size = this.#size;
    const perPage = Math.max(1, Math.floor(PAGE_WIDTH / size));
    const place = this.#slots.size % perPage;

    if (!this.#page || place === 0) {
      const canvas = document.createElement("canvas");
      canvas.width = perPage * size;
      canvas.height = LEVELS * size;
      const page = canvas.getContext("2d");
      if (!page) {
        this.#full = true;
        return null;
      }
      this.#page = page;
      this.#page.font = `${font * scale}px ${fontFamily}`;
      this.#page.textBaseline = "top";
      this.#page.shadowColor = this.#look.glow;
    }

    const page = this.#page;
    for (let level = 0; level < LEVELS; level++) {
      const brightness = level === TOP ? 1 : ((level + 0.5) / TOP) * HEAD;
      page.globalAlpha = BAKED[level];
      page.fillStyle = lut[Math.min(lut.length - 1, Math.floor(brightness * lut.length))];
      page.shadowBlur = brightness > GLOW_FROM ? blur * Math.min(brightness, GLOW_CAP) : 0;
      page.fillText(char, place * size + this.#pad, level * size + this.#pad);
    }

    const slot = { page: page.canvas, x: place * size };
    this.#slots.set(char, slot);
    return slot;
  }
}

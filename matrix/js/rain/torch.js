// @ts-check
/**
 * @file torch.js
 * The light of `rain torch`: the rain goes dark, except around a warm lantern
 * that follows the pointer. Where it has been, the dark takes a moment to return.
 */

/** How much of the way to the pointer the light moves in each frame. */
const EASE = 0.18;

/** The light reaches a little past its radius, because its edge is soft. */
const REACH = 1.25;

/** How long the light stays where it was. */
const TRAIL_MS = 1400;

/** The veil is drawn this many times smaller. Soft light needs no detail. */
const SHRINK = 8;

/** The light, from its middle to its edge: how much of the dark it lifts. */
const SOFT = [[0, 1], [0.35, 0.95], [0.6, 0.6], [0.8, 0.2], [1, 0]];

const lift = (/** @type {number} */ strength) => SOFT.map(([at, a]) => [at, `rgba(0,0,0,${a * strength})`]);
const WARMTH = [[0, "rgba(255,170,90,0.045)"], [0.6, "rgba(255,140,60,0.03)"], [1, "rgba(255,120,40,0)"]];

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {{ x: number, y: number }} at
 * @param {number} radius
 * @param {any[][]} stops
 */
function glow(ctx, { x, y }, radius, stops) {
  const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius);
  for (const [at, colour] of stops) gradient.addColorStop(at, colour);
  ctx.fillStyle = gradient;
  ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
}

export class Torch {
  /** @type {{ x: number, y: number } | null} */
  #light = null;
  /** Where the light was. @type {{ x: number, y: number, time: number }[]} */
  #trail = [];
  /** @type {HTMLCanvasElement | null} */
  #veil = null;

  /**
   * Darkens a finished frame. `ctx` is in CSS pixels.
   * @param {CanvasRenderingContext2D} ctx
   * @param {object} now
   * @param {{ x: number, y: number } | null} now.pointer - Null when it left the window: no light.
   * @param {number} now.radius
   * @param {number} now.time - Of the rain, in ms.
   * @param {boolean} now.still - One picture and not a film: the light goes straight to the pointer.
   * @param {string} now.background
   * @param {number} now.scale - Device pixels per CSS pixel.
   */
  draw(ctx, { pointer, radius, time, still, background, scale }) {
    const flicker = 1 + 0.02 * Math.sin(time / 130) + 0.015 * Math.sin(time / 47);
    const reach = radius * REACH * flicker;
    if (pointer) this.#follow(pointer, still ? 1 : EASE);
    this.#trail = still ? [] : this.#trail.filter((spot) => time - spot.time < TRAIL_MS);
    if (pointer && !still) this.#leaveLight(time, reach / 5);

    const width = ctx.canvas.width / scale;
    const height = ctx.canvas.height / scale;
    const veil = (this.#veil ??= document.createElement("canvas"));
    const wide = Math.ceil(width / SHRINK);
    const high = Math.ceil(height / SHRINK);
    if (veil.width !== wide || veil.height !== high) Object.assign(veil, { width: wide, height: high });
    const dark = veil.getContext("2d");
    if (!dark) return;
    dark.setTransform(1, 0, 0, 1, 0, 0);
    dark.globalCompositeOperation = "source-over";
    dark.fillStyle = background;
    dark.fillRect(0, 0, veil.width, veil.height);
    dark.globalCompositeOperation = "destination-out";
    dark.scale(1 / SHRINK, 1 / SHRINK);
    if (pointer && this.#light) glow(dark, this.#light, reach, lift(1));
    for (const spot of this.#trail) glow(dark, spot, reach * 0.8, lift(0.35 * (1 - (time - spot.time) / TRAIL_MS)));

    ctx.save();
    ctx.globalAlpha = 1;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(veil, 0, 0, veil.width * SHRINK, veil.height * SHRINK);
    if (pointer && this.#light) {
      ctx.globalCompositeOperation = "lighter";
      glow(ctx, this.#light, reach, WARMTH);
    }
    ctx.restore();
  }

  #follow(/** @type {{ x: number, y: number }} */ { x, y }, /** @type {number} */ ease) {
    const from = this.#light ?? { x, y };
    this.#light = { x: from.x + (x - from.x) * ease, y: from.y + (y - from.y) * ease };
  }

  #leaveLight(/** @type {number} */ time, /** @type {number} */ apart) {
    if (!this.#light) return;
    const last = this.#trail[this.#trail.length - 1];
    if (last && Math.hypot(last.x - this.#light.x, last.y - this.#light.y) < apart) return;
    this.#trail.push({ ...this.#light, time });
  }
}

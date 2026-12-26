// @ts-check
/**
 * @file bloom.js
 * The soft light around everything bright: a blurred copy of the frame, added
 * on top. It blurs by shrinking the frame in steps and enlarging it again,
 * which is fast and works in every browser (Safari has no canvas filters).
 */

/** How far to shrink, per pixel of blur, to match `blur()` in CSS. */
const SHRINK = 1.8;

export class Bloom {
  /** Ever smaller canvases, each at most half the one before. */
  /** @type {CanvasRenderingContext2D[]} */
  #steps = [];
  #made = "";

  #prepare(width, height, radius) {
    const key = `${width}x${height}/${radius}`;
    if (key === this.#made) return;
    this.clear();
    this.#made = key;
    for (let shrink = Math.max(2, radius * SHRINK); shrink > 1.2; shrink /= 2) {
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(width / shrink));
      canvas.height = Math.max(1, Math.round(height / shrink));
      const ctx = canvas.getContext("2d");
      if (!ctx) return this.clear(); // no memory left: no glow, but rain
      ctx.globalCompositeOperation = "copy";
      this.#steps.unshift(ctx);
    }
  }

  /** Give the memory back now, not when the browser gets around to it. */
  clear() {
    for (const { canvas } of this.#steps) canvas.width = 0;
    this.#steps = [];
  }

  /** Expects `ctx` to be in device pixels. */
  add(ctx, radius, intensity) {
    if (radius <= 0 || intensity <= 0) return;
    const { width, height } = ctx.canvas;
    this.#prepare(width, height, radius);
    if (!this.#steps.length) return;

    let from = ctx.canvas;
    const paint = (/** @type {CanvasRenderingContext2D} */ to) => {
      to.drawImage(from, 0, 0, to.canvas.width, to.canvas.height);
      from = to.canvas;
    };
    this.#steps.forEach(paint);
    this.#steps.slice(0, -1).reverse().forEach(paint);

    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = intensity;
    ctx.drawImage(from, 0, 0, width, height);
    ctx.restore();
  }
}

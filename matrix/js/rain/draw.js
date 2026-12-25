// @ts-check
/**
 * @file draw.js
 * One picture of a rain field, on any canvas at any size: the screen, or a
 * wallpaper.
 */

/** The ring a command sends out: its thickness in CSS pixels, and its light on lit and on dark cells. */
const RING = { width: 20, lit: 0.2, dark: 0.11 };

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
 * @param {import("./sprites.js").GlyphSprites | null} [look.before] The last theme's glyphs, while they fade.
 * @param {import("./reaction.js").Near | null} [look.near] What the rain near the terminal does.
 * @returns {boolean} Whether any of the last theme's glyphs are still lit.
 */
export function drawField(ctx, field, look) {
  const { sprites, bloom, lut, colors, cell: size, scale, glowScale = 1, live = false, before = null, near = null } = look;
  const CFG = field.config;

  // Whole device pixels throughout, so copied glyphs stay sharp.
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.fillStyle = colors.background;
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);

  sprites.prepare(CFG, lut, scale, glowScale);

  let fading = false;
  for (let c = 0; c < field.cols; c++) {
    const x = Math.round(c * size.width);
    const aside = near ? outside(((c + 0.5) * size.width) / scale, near.box.left, near.box.right) : 0;
    const col = field.grid[c];

    for (let r = 0; r < field.rows; r++) {
      const cell = col[r];
      let b = cell.brightness;
      let strength = 1;
      if (near) {
        const distance = Math.hypot(aside, outside(((r + 0.5) * size.height) / scale, near.box.top, near.box.bottom));
        if (near.ring) b = Math.min(1, b + ringLight(near.ring, distance, b));
        strength -= QUIET.most * near.quiet * Math.max(0, 1 - distance / QUIET.reach);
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

  bloom.add(ctx, (CFG.bloomRadius ?? 8) * glowScale, CFG.bloomIntensity ?? 0.15);
  if (CFG.landingGlow > 0) drawLandings(ctx, field, look);
  ctx.globalAlpha = 1;
  return fading;
}

/** How far `at` is outside the span from `from` to `to`. */
const outside = (/** @type {number} */ at, /** @type {number} */ from, /** @type {number} */ to) =>
  Math.max(from - at, 0, at - to);

/** What the ring adds to a cell this far from the terminal. */
function ringLight(/** @type {{ radius: number, strength: number }} */ { radius, strength }, /** @type {number} */ distance, /** @type {number} */ brightness) {
  const off = (distance - radius) / RING.width;
  if (distance === 0 || Math.abs(off) > 3) return 0;
  return strength * Math.exp(-(off ** 2)) * (brightness > 0.05 ? RING.lit : RING.dark);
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

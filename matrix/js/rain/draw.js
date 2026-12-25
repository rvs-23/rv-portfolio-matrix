// @ts-check
/**
 * @file draw.js
 * One picture of a rain field, on any canvas at any size: the screen, or a
 * wallpaper.
 */

/** The ring that leaves on Enter: its thickness in CSS pixels, and its light on lit and on dark cells. */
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
 * @param {import("./reaction.js").Answer | null} [look.answer] What the rain does about the terminal.
 * @returns {boolean} Whether any of the last theme's glyphs are still lit.
 */
export function drawField(ctx, field, look) {
  const { sprites, bloom, lut, colors, cell: size, scale, glowScale = 1, live = false, before = null, answer = null } = look;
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
    const middle = ((c + 0.5) * size.width) / scale;
    const col = field.grid[c];

    for (let r = 0; r < field.rows; r++) {
      const cell = col[r];
      let b = cell.brightness;
      let strength = 1;
      if (answer) {
        const height = ((r + 0.5) * size.height) / scale;
        if (answer.ring) b = Math.min(1, b + ringLight(answer.ring, middle, height, b));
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

  bloom.add(ctx, (CFG.bloomRadius ?? 8) * glowScale, CFG.bloomIntensity ?? 0.15);
  if (CFG.landingGlow > 0) drawLandings(ctx, field, look);
  ctx.globalAlpha = 1;
  return fading;
}

/** How much dimmer the rain at `x`, `y` is while someone types. */
function hushed(/** @type {{ box: DOMRect, amount: number }} */ { box, amount }, /** @type {number} */ x, /** @type {number} */ y) {
  const distance = Math.hypot(Math.max(box.left - x, 0, x - box.right), Math.max(box.top - y, 0, y - box.bottom));
  return QUIET.most * amount * Math.max(0, 1 - distance / QUIET.reach);
}

/** What the ring adds at `x`, `y`, where the rain is this bright. */
function ringLight(/** @type {{ x: number, y: number, radius: number, strength: number }} */ ring, /** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ brightness) {
  const off = (Math.hypot(x - ring.x, y - ring.y) - ring.radius) / RING.width;
  if (Math.abs(off) > 3) return 0;
  return ring.strength * Math.exp(-(off ** 2)) * (brightness > 0.05 ? RING.lit : RING.dark);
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

// @ts-check
/**
 * @file draw.js
 * One picture of a rain field, on any canvas at any size: the screen, or a
 * wallpaper.
 */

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
 */
export function drawField(ctx, field, look) {
  const { sprites, bloom, lut, colors, cell: size, scale, glowScale = 1, live = false } = look;
  const CFG = field.config;

  // Whole device pixels throughout, so copied glyphs stay sharp.
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.fillStyle = colors.background;
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);

  sprites.prepare(CFG, lut, scale, glowScale);

  for (let c = 0; c < field.cols; c++) {
    const x = Math.round(c * size.width);
    const col = field.grid[c];

    for (let r = 0; r < field.rows; r++) {
      const cell = col[r];
      let b = cell.brightness;
      if (b <= 0.01) continue;

      let strength = 1;
      if (live) {
        // Ghost flicker: dim cells occasionally spike brighter for one frame
        if (b > 0.05 && b < 0.25 && Math.random() < 0.006) {
          b += 0.15 + Math.random() * 0.1;
        }
        // Temporal dithering, against bands in the dark
        strength += (Math.random() - 0.5) * 0.02;
      }

      const y = Math.round(r * size.height);
      if (cell.prevChar) {
        strength *= 0.5; // cross-fade to the new glyph
        sprites.draw(ctx, cell.prevChar, b, x, y, strength);
      }
      sprites.draw(ctx, cell.char, b, x, y, strength);
    }
  }

  bloom.add(ctx, (CFG.bloomRadius ?? 8) * glowScale, CFG.bloomIntensity ?? 0.15);
  if (CFG.landingGlow > 0) drawLandings(ctx, field, look);
  ctx.globalAlpha = 1;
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

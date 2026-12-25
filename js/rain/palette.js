// @ts-check
/**
 * @file palette.js
 * From a theme's few colours to the colour of a glyph at any brightness.
 */

/** Size of the brightness→colour lookup table (one entry per ~1.5% of range). */
const LUT_SIZE = 64;
const LUT_LAST = LUT_SIZE - 1;

/**
 * Parse a CSS colour string (#rgb, #rrggbb, or rgb()/rgba()) to {r,g,b}.
 * Falls back to the supplied colour if it can't be parsed. Used only when the
 * palette LUT is (re)built, never on the per-frame render path.
 */
export function parseColorRGB(str, fallback) {
  if (typeof str === "string") {
    const s = str.trim();
    if (s[0] === "#") {
      const hex = s.slice(1);
      if (hex.length === 3) {
        const r = parseInt(hex[0] + hex[0], 16);
        const g = parseInt(hex[1] + hex[1], 16);
        const b = parseInt(hex[2] + hex[2], 16);
        if (!isNaN(r) && !isNaN(g) && !isNaN(b)) return { r, g, b };
      } else if (hex.length === 6) {
        const r = parseInt(hex.slice(0, 2), 16);
        const g = parseInt(hex.slice(2, 4), 16);
        const b = parseInt(hex.slice(4, 6), 16);
        if (!isNaN(r) && !isNaN(g) && !isNaN(b)) return { r, g, b };
      }
    } else {
      const m = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i.exec(s);
      if (m) return { r: +m[1], g: +m[2], b: +m[3] };
    }
  }
  return fallback;
}

/** Format 0..255 channels as a "#rrggbb" string. */
export function rgbToHex(r, g, b) {
  const h = (n) => {
    const v = n < 0 ? 0 : n > 255 ? 255 : Math.round(n);
    return v < 16 ? "0" + v.toString(16) : v.toString(16);
  };
  return "#" + h(r) + h(g) + h(b);
}

/**
 * Build a 64-entry brightness→colour lookup table by linearly interpolating an
 * ordered list of palette stops. Colours below the first stop and above the
 * last clamp to those endpoints (so the head stays a flat cursor colour). Runs
 * only on palette change — the render loop just indexes the result.
 * @param {{at:number, c:{r:number,g:number,b:number}}[]} stops ascending `at`
 * @returns {string[]} LUT_SIZE "#rrggbb" strings
 */
function buildLUT(stops) {
  const lut = new Array(LUT_SIZE);
  const last = stops.length - 1;
  for (let i = 0; i < LUT_SIZE; i++) {
    const pos = i / LUT_LAST; // 0..1 across the table
    // Advance to the segment [stops[s], stops[s+1]] that contains `pos`.
    let s = 0;
    while (s < last && pos > stops[s + 1].at) s++;
    const a = stops[s];
    const bStop = stops[s + 1] ?? a;
    const span = bStop.at - a.at;
    const t = span > 0 ? (pos - a.at) / span : 0;
    const tc = t < 0 ? 0 : t > 1 ? 1 : t;
    lut[i] = rgbToHex(
      a.c.r + (bStop.c.r - a.c.r) * tc,
      a.c.g + (bStop.c.g - a.c.g) * tc,
      a.c.b + (bStop.c.b - a.c.b) * tc,
    );
  }
  return lut;
}

/**
 * The rain's colours for a theme: from the background, through the trail colour
 * and the glow, to a white cursor at the head (flat from 0.85 up). Built only
 * when the palette changes, never per frame.
 */
export function rainPalette(themeColors) {
  return buildLUT([
    { at: 0.0, c: parseColorRGB(themeColors.background, { r: 0, g: 0, b: 0 }) },
    { at: 0.08, c: parseColorRGB(themeColors.primary, { r: 0, g: 255, b: 0 }) },
    { at: 0.5, c: parseColorRGB(themeColors.glow, { r: 159, g: 255, b: 159 }) },
    { at: 0.85, c: { r: 255, g: 255, b: 255 } },
  ]);
}

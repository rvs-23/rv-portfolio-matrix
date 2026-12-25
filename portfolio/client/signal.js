/**
 * @file portfolio/client/signal.js
 * A field of random characters that spells a phrase. No character ever moves:
 * each cell only gets darker or paler, and light falls down the columns, as in
 * the terminal's rain. Cells inside the phrase stay dark.
 */

import { calm, GLYPH_FONT, KANA, whileVisible } from "./light.js";

const GLYPHS = [...KANA, ..."0123456789"];
const INK = "17,19,26";
const TONES = 12; // steps from blank to full ink
const FPS = 30;
const SMALL = 700; // px: below this the cells are smaller and the noise paler

const randomGlyph = () => Math.floor(Math.random() * GLYPHS.length);

/** The most even split of a phrase into two lines, or one line if it has one word. */
function twoLines(text) {
  const words = text.split(" ");
  let best = [text];
  for (let i = 1; i < words.length; i++) {
    const lines = [words.slice(0, i).join(" "), words.slice(i).join(" ")];
    const longest = (l) => Math.max(...l.map((x) => x.length));
    if (best.length === 1 || longest(lines) < longest(best)) best = lines;
  }
  return best;
}

/**
 * Starts the field on a canvas that already has its size. While it is still,
 * a new phrase simply appears.
 * @returns {{ spell(text: string): void, pause(on: boolean): void }}
 */
export function signal(canvas, phrase, paused = false) {
  let still = calm || paused;
  const c = canvas.getContext("2d");
  let dpr, cw, ch, cols, rows, noise; // the grid
  let atlas; // every glyph in every tone, drawn once
  let glyph, tone, painted; // per cell: which glyph, how dark, what is on the canvas
  let goal, next; // per cell: inside the phrase? and inside the one being written?
  let lights; // per column: where its light is, and how fast it falls

  function makeAtlas() {
    atlas = document.createElement("canvas");
    [atlas.width, atlas.height] = [GLYPHS.length * cw, TONES * ch];
    const a = atlas.getContext("2d");
    a.textAlign = "center";
    a.textBaseline = "middle";
    for (let t = 1; t < TONES; t++) {
      a.fillStyle = `rgba(${INK},${t / (TONES - 1)})`;
      a.font = `${t > TONES * 0.6 ? 700 : 400} ${ch * 0.98}px ${GLYPH_FONT}`;
      GLYPHS.forEach((g, i) => a.fillText(g, (i + 0.5) * cw, (t + 0.5) * ch));
    }
  }

  /** Which cells a phrase covers: draw it at four pixels a row, read it back. */
  function shape(text) {
    const S = 4;
    const p = document.createElement("canvas");
    [p.width, p.height] = [Math.round(((cols * cw) / ch) * S), rows * S];
    const x = p.getContext("2d", { willReadFrequently: true });
    const font = (px) => `700 ${px}px "Alegreya Sans", sans-serif`;
    const fit = (lines) => {
      x.font = font(100);
      const width = Math.max(...lines.map((l) => x.measureText(l).width / 100));
      return Math.min((p.width * 0.98) / width, (p.height * (lines.length > 1 ? 1.12 : 1.05)) / lines.length);
    };
    const [one, two] = [[text], twoLines(text)];
    const lines = fit(two) > fit(one) ? two : one;
    x.font = font(fit(lines));
    x.textBaseline = "middle";
    lines.forEach((l, i) => x.fillText(l, 0, p.height * ((i + 0.5) / lines.length)));

    const ink = x.getImageData(0, 0, p.width, p.height).data;
    const cells = new Uint8Array(cols * rows);
    for (let r = 0; r < rows; r++) {
      for (let k = 0; k < cols; k++) {
        const from = Math.floor((k / cols) * p.width);
        const to = Math.max(from + 1, Math.floor(((k + 1) / cols) * p.width));
        let sum = 0;
        for (let py = r * S; py < (r + 1) * S; py++) for (let px = from; px < to; px++) sum += ink[(py * p.width + px) * 4 + 3];
        cells[r * cols + k] = sum / ((to - from) * S) > 110 ? 1 : 0;
      }
    }
    return cells;
  }

  /** Lays the grid out for the canvas's size, and starts the phrase again. */
  function layout() {
    const [W, H] = [canvas.clientWidth, canvas.clientHeight];
    if (!W || !H) return; // not on show; the observer below calls again
    dpr = devicePixelRatio || 1;
    [canvas.width, canvas.height] = [Math.round(W * dpr), Math.round(H * dpr)];
    const row = W < SMALL ? 5.5 : 9;
    noise = W < SMALL ? 0.09 : 0.13;
    rows = Math.floor(H / row);
    cols = Math.floor(W / (row * 0.6));
    // Whole pixels per cell, so repainting one never smears its neighbours.
    ch = Math.floor(canvas.height / rows);
    cw = Math.floor(canvas.width / cols);
    cols = Math.floor(canvas.width / cw);
    rows = Math.floor(canvas.height / ch);
    makeAtlas();
    const cells = cols * rows;
    const shaped = shape(phrase);
    glyph = Uint8Array.from({ length: cells }, randomGlyph);
    painted = new Uint16Array(cells);
    goal = still ? shaped : new Uint8Array(cells);
    next = still ? null : shaped;
    tone = Float32Array.from(goal, (on) => (on ? 1 : noise));
    lights = Array.from({ length: cols }, () => ({ y: -Math.random() * rows * 1.1, v: 0.7 + Math.random() * 0.6 }));
    paint();
  }

  /** Repaints the cells that look different from what is on the canvas. */
  function paint() {
    for (let i = 0; i < tone.length; i++) {
      const t = Math.round(tone[i] * (TONES - 1));
      const look = t * GLYPHS.length + glyph[i] + 1;
      if (look === painted[i]) continue;
      painted[i] = look;
      const [x, y] = [(i % cols) * cw, Math.floor(i / cols) * ch];
      c.clearRect(x, y, cw, ch);
      if (t) c.drawImage(atlas, glyph[i] * cw, t * ch, cw, ch, x, y, cw, ch);
    }
  }

  /** The finished phrase, with no light on its way. */
  function finish(cells) {
    [goal, next] = [cells, null];
    tone = Float32Array.from(cells, (on) => (on ? 1 : noise));
    paint();
  }

  function tick() {
    for (let k = 0; k < cols; k++) {
      const light = lights[k];
      const from = Math.max(0, Math.floor(light.y));
      light.y += light.v;
      // The light writes the new phrase into each cell as it reaches it.
      for (let r = from; r < Math.min(rows, Math.floor(light.y)); r++) {
        const i = r * cols + k;
        if (next) goal[i] = next[i];
        tone[i] = 1;
        glyph[i] = randomGlyph();
      }
      // Once a column is written, light returns to it only now and then.
      if (light.y > rows && Math.random() < 0.0012) [light.y, light.v] = [0, 0.35 + Math.random() * 0.4];
    }
    for (let i = 0; i < tone.length; i++) {
      tone[i] += ((goal[i] ? 1 : noise) - tone[i]) * 0.13;
      if (!goal[i] && Math.random() < 0.002) glyph[i] = randomGlyph();
    }
    paint();
  }

  layout();
  let width = canvas.clientWidth;
  new ResizeObserver(() => {
    if (canvas.clientWidth === width) return;
    width = canvas.clientWidth;
    layout();
  }).observe(canvas);

  let before = 0;
  const pause = !calm && whileVisible(canvas, (now) => {
    if (!tone || now - before < 1000 / FPS - 2) return;
    before = now;
    tick();
  }, paused);

  return {
    spell(text) {
      if (text === phrase) return;
      phrase = text;
      if (!tone) return;
      const cells = shape(text);
      if (still) return finish(cells);
      next = cells;
      for (const light of lights) [light.y, light.v] = [-Math.random() * rows * 0.35, 1.6 + Math.random() * 1.2];
    },
    pause(on) {
      if (calm) return;
      still = on;
      pause(on);
      if (on && tone) finish(next ?? goal);
    },
  };
}

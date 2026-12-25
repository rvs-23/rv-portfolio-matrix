// @ts-check
/**
 * @file glass.js
 * The two notes the rain plays, worked out as short buffers: no audio files.
 * A swell is glass played backwards: it grows from nothing, then stops dead.
 */

const TAU = 2 * Math.PI;

/** Seconds a full swell takes. A shorter note starts further into it. */
export const SWELL = 0.75;

/** @typedef {[hz: number, level: number][]} Partials */

export const between = (/** @type {number} */ min, /** @type {number} */ max) => min + (max - min) * Math.random();

/** A few echoes of the sound itself, so it has a room around it. Silent when the sound is. */
function addEchoes(/** @type {Float32Array} */ dry, /** @type {Float32Array} */ out, /** @type {number} */ rate, { wet, seconds }) {
  const count = 32;
  for (let k = 0; k < count; k++) {
    const delay = 0.017 + seconds * Math.random() ** 1.3;
    const sign = Math.random() < 0.5 ? -1 : 1;
    const level = (sign * wet * Math.exp(-delay / (seconds * 0.35)) * 2.2) / Math.sqrt(count);
    const from = Math.floor(delay * rate);
    const end = Math.min(dry.length, out.length - from);
    for (let i = 0; i < end; i++) out[from + i] += level * dry[i];
  }
  fadeEnd(out, Math.ceil(0.05 * rate));
}

function fadeEnd(/** @type {Float32Array} */ samples, /** @type {number} */ length) {
  const fade = Math.min(samples.length, length);
  for (let i = 0; i < fade; i++) samples[samples.length - 1 - i] *= i / fade;
}

/** A sine as a recurrence: no trigonometry per sample, so a long note is quick to make. */
function sine(/** @type {number} */ step, /** @type {number} */ phase) {
  const twice = 2 * Math.cos(step);
  let last = Math.sin(phase - step);
  let before = Math.sin(phase - 2 * step);
  return () => {
    const next = twice * last - before;
    before = last;
    last = next;
    return next;
  };
}

/**
 * A plate of glass, backwards. Every partial grows until `SWELL`, and all stop together.
 * @param {BaseAudioContext} ctx
 * @param {Partials} partials
 * @param {{ grow: number, tail: number, wet: number, room: number, edge: number }} shape
 *   `grow`: seconds for the swell to grow about threefold. `edge`: how hard it stops.
 */
export function swell(ctx, partials, { grow, tail, wet, room, edge }) {
  const rate = ctx.sampleRate;
  const stop = Math.floor(SWELL * rate);
  const end = stop + Math.ceil(0.045 * rate);
  const buffer = ctx.createBuffer(2, Math.ceil((SWELL + tail) * rate), rate);
  const sides = [new Float32Array(end), new Float32Array(end)];
  const fall = Math.exp(-1 / (0.0065 * rate));

  for (const [hz, level] of partials) {
    const shake = (TAU * between(14, 34)) / rate;
    const slope = Math.max(0.055, Math.min(0.2, grow * Math.sqrt(3000 / hz)));
    const lean = between(-0.45, 0.45);
    const split = between(5, 17) * (Math.random() < 0.5 ? -1 : 1);
    const twin = between(0.2, 0.5);
    const rise = Math.exp(1 / (slope * rate));
    for (const [side, out] of sides.entries()) {
      const loud = level * (1 + (side ? lean : -lean));
      const step = (TAU * (hz + between(-1.3, 1.3))) / rate;
      const twinStep = (TAU * (hz + split + between(-1.3, 1.3))) / rate;
      const phase = Math.random() * 7;
      const main = sine(step, phase);
      const second = sine(twinStep, Math.random() * 7);
      const tremble = sine(shake, phase * 3);
      let size = Math.exp(-SWELL / slope);
      for (let n = 0; n < end; n++) {
        out[n] += loud * size * (1 + 0.22 * tremble()) * (main() + twin * second());
        size *= n < stop ? rise : fall;
      }
    }
  }

  // The edge: a few milliseconds of brittle high partials right at the stop.
  const lead = 0.002 * rate;
  for (let k = 0; edge && k < 18; k++) {
    const step = (TAU * between(3800, 10800)) / rate;
    const out = sides[k % 2];
    for (let n = stop - Math.ceil(lead); n < end; n++) {
      const after = n - stop;
      out[n] += edge * Math.min(1, (after + lead) / lead) * Math.exp(-Math.max(0, after) / (0.004 * rate)) * Math.sin(step * after + k);
    }
  }

  for (const [side, dry] of sides.entries()) {
    fadeEnd(dry, Math.ceil(0.006 * rate));
    const out = buffer.getChannelData(side);
    out.set(dry);
    addEchoes(dry, out, rate, { wet, seconds: room });
  }
  return buffer;
}

/** One glyph: a tiny tick of glass. */
export function tick(/** @type {BaseAudioContext} */ ctx, /** @type {number} */ hz) {
  const rate = ctx.sampleRate;
  const buffer = ctx.createBuffer(2, Math.ceil(0.3 * rate), rate);
  for (let side = 0; side < 2; side++) {
    const [a, b] = [Math.random() * 7, Math.random() * 7];
    const dry = new Float32Array(Math.ceil(0.045 * rate)).map((_, n) => {
      const t = n / rate;
      return Math.min(1, t / 0.0015) * Math.exp(-t / 0.008) * (Math.sin(TAU * hz * t + a) + 0.5 * Math.sin(TAU * hz * 1.593 * t + b));
    });
    const out = buffer.getChannelData(side);
    out.set(dry);
    addEchoes(dry, out, rate, { wet: 0.22, seconds: 0.24 });
  }
  return buffer;
}

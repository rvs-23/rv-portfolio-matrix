// @ts-check
/**
 * @file glass.js
 * The notes the rain plays, worked out as short buffers: no audio files. Most
 * are glass played backwards: a note swells up from nothing, then stops dead.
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

/** How a shard's partials sit above its pitch: uneven, like a struck bar. */
const BAR = [1, 1.23, 1.58, 2.12, 2.76];

/** A thin splinter of a note, about a tenth of a second long. */
export function shard(/** @type {BaseAudioContext} */ ctx, /** @type {number} */ pitch) {
  const rate = ctx.sampleRate;
  const partials = [];
  for (const [i, ratio] of BAR.entries()) {
    const hz = pitch * ratio * between(0.995, 1.005);
    if (hz < 11000) partials.push({ hz, level: 1 / (1 + i * 0.35), late: i * 0.1 * Math.random(), curve: between(1.6, 3.1) });
  }
  const length = Math.floor(between(0.09, 0.19) * rate);
  const buffer = ctx.createBuffer(1, length, rate);
  const out = buffer.getChannelData(0);

  for (const [i, { hz, level, late, curve }] of partials.entries()) {
    const from = Math.floor(late * length);
    let phase = Math.random() * TAU;
    let twin = Math.random() * TAU; // the lowest partial has one, a hair sharp, so it shimmers
    const shake = { phase: twin, step: (TAU * between(0.5, 3)) / rate };
    for (let n = 0; n < length - from; n++) {
      phase += (TAU * hz) / rate;
      twin += (TAU * hz * 1.003) / rate;
      const wave = i === 0 ? 0.62 * Math.sin(phase) + 0.38 * Math.sin(twin) : Math.sin(phase);
      out[from + n] += level * (n / (length - from)) ** curve * (1 + 0.08 * Math.sin(shake.phase + n * shake.step)) * wave;
    }
  }

  const peak = out.reduce((top, v) => Math.max(top, Math.abs(v)), 0);
  for (let n = 0; n < length; n++) out[n] /= peak;
  const stop = Math.floor(0.0015 * rate);
  for (let n = 0; n < stop; n++) out[length - 1 - n] *= 0.5 - 0.5 * Math.cos((Math.PI * n) / stop);

  // The snap as it stops: four milliseconds of noise with the low end taken out.
  const snap = Math.floor(0.004 * rate);
  let last = 0;
  for (let n = 0; n < snap; n++) {
    const noise = between(-1, 1);
    out[length - snap + n] += 0.015 * (noise - last) * Math.exp((-5 * n) / snap) * Math.min(1, n / 8);
    last = noise;
  }
  return buffer;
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

/** Chops a swell into slices that get shorter towards the stop. `speed`: how many. */
export function stutter(/** @type {AudioBuffer} */ buffer, /** @type {number} */ speed) {
  for (let side = 0; side < buffer.numberOfChannels; side++) {
    const out = buffer.getChannelData(side);
    for (let n = 0; n < SWELL * buffer.sampleRate; n++) {
      const left = SWELL - n / buffer.sampleRate;
      if (left < 0.012) break;
      const slice = (speed * Math.log((left + 0.14) / 0.14)) % 1;
      out[n] *= 0.06 + 0.94 * Math.max(0, Math.min(1, slice / 0.12, (0.62 - slice) / 0.12));
    }
  }
  return buffer;
}

/**
 * Something struck: each side worked out alone, then given a room.
 * @param {BaseAudioContext} ctx
 * @param {{ seconds: number, dry: number, wet: number, room: number }} size
 * @param {(side: number) => (t: number) => number} makeSide
 */
function struck(ctx, { seconds, dry, wet, room }, makeSide) {
  const rate = ctx.sampleRate;
  const buffer = ctx.createBuffer(2, Math.ceil(seconds * rate), rate);
  for (let side = 0; side < 2; side++) {
    const sampleAt = makeSide(side);
    const hit = new Float32Array(Math.ceil(dry * rate)).map((_, n) => sampleAt(n / rate));
    fadeEnd(hit, 400);
    const out = buffer.getChannelData(side);
    out.set(hit);
    addEchoes(hit, out, rate, { wet, seconds: room });
  }
  return buffer;
}

/** One glyph: a tiny tick of glass. */
export function tick(/** @type {BaseAudioContext} */ ctx, /** @type {number} */ hz) {
  return struck(ctx, { seconds: 0.3, dry: 0.045, wet: 0.22, room: 0.24 }, () => {
    const [a, b] = [Math.random() * 7, Math.random() * 7];
    return (t) =>
      Math.min(1, t / 0.0015) * Math.exp(-t / 0.008) * (Math.sin(TAU * hz * t + a) + 0.5 * Math.sin(TAU * hz * 1.593 * t + b));
  });
}

/** A lock snapping shut: a bright strike. */
export function lock(/** @type {BaseAudioContext} */ ctx, /** @type {Partials} */ partials) {
  return struck(ctx, { seconds: 0.55, dry: 0.2, wet: 0.12, room: 0.42 }, (side) => {
    const parts = partials.map(([hz, level]) => ({
      level,
      step: TAU * (hz + (side ? 2 : -2)),
      phase: Math.random() * 7,
      fade: 0.028 * Math.sqrt(5000 / hz),
    }));
    return (t) =>
      Math.min(1, t / 0.001) * parts.reduce((sum, p) => sum + p.level * Math.exp(-t / p.fade) * Math.sin(p.step * t + p.phase), 0);
  });
}

/** Lake ice, cracking far away: a bright note that sags as it fades. */
export function chirp(/** @type {BaseAudioContext} */ ctx) {
  const from = between(4500, 8800);
  const to = between(900, 2200);
  const sag = between(0.02, 0.07);
  const fade = between(0.07, 0.16);
  const flutter = { depth: between(0.15, 0.5), step: TAU * between(35, 85) };
  // Some come down in steps, as if a machine were counting.
  const hold = Math.random() < 0.4 ? 0.011 : 0;
  return struck(ctx, { seconds: 0.9, dry: 0.5, wet: 0.2, room: 0.6 }, () => {
    let phase = Math.random() * TAU;
    let last = 0;
    return (t) => {
      const when = hold ? Math.floor(t / hold) * hold : t;
      phase += TAU * (to + (from - to) * Math.exp(-when / sag)) * (t - last);
      last = t;
      const size = (1 - Math.exp(-t / 0.0005)) * Math.exp(-t / fade) * (1 + flutter.depth * Math.sin(flutter.step * t));
      return size * (Math.sin(phase) + 0.3 * Math.sin(2.01 * phase));
    };
  });
}

// @ts-check
/**
 * @file voices.js
 * What each preset sounds like. They all play the same glass, the way the comet
 * does. A preset only sets how fast, how high, how long and how loud.
 */

import { between, swell, SWELL, tick } from "./glass.js";

/** @typedef {import("./conductor.js").Voice} Voice */
/** @typedef {import("./conductor.js").Note} Note */
/** @typedef {import("./glass.js").Partials} Partials */

/** @type {Partials[]} */
const PLATES = [
  [[2140, 0.15], [3710, 0.6], [5230, 1], [6890, 0.65], [8370, 0.4]],
  [[2480, 0.18], [4160, 0.75], [5870, 1], [7920, 0.6], [9420, 0.2]],
  [[1760, 0.12], [3330, 0.45], [4710, 0.7], [6240, 1], [9110, 0.35]],
  [[2870, 0.22], [4430, 0.8], [6610, 1], [7480, 0.6]],
  [[1980, 0.12], [3120, 0.3], [5560, 1], [7150, 0.8], [8830, 0.3]],
  [[2320, 0.15], [3940, 0.55], [4980, 1], [8040, 0.55]],
];

/** From the lowest to the highest. */
const TICKS = [3710, 4160, 4710, 5230, 5870, 6610];

/** Dynamics below this are not worth playing. */
const FAINTEST = 0.03;

/** Seconds from one tick to the next where a stream lands. */
const TICK_GAP = /** @type {const} */ ([0.045, 0.075]);

/**
 * How a preset plays the comet's notes.
 * @typedef {object} Style
 * @property {number} volume
 * @property {number} singers - The most streams heard at once.
 * @property {[number, number]} rest - Seconds from one stream's start to the next.
 * @property {number} every - Rows between notes: the speed.
 * @property {[number, number]} pitch - Where a slow and a fast stream start. 1 is the glass as it is.
 * @property {[number, number]} step - What the pitch is multiplied by after each note.
 * @property {number} longest - Seconds. A shorter note lasts until the next one.
 * @property {(note: Note) => number} loud - The dynamics: 0 to 1, as the stream falls.
 * @property {number} [near] - How bright a stream must be to sound close.
 * @property {number} [skip] - The share of notes left out.
 * @property {boolean} [stuck] - The same piece of glass all the way down.
 * @property {{ ticks: [number, number], loud: number, pitch: number, spread: number }} [land]
 *   The glyphs that scatter where it lands.
 */

const chance = (/** @type {number} */ odds) => Math.random() < odds;

/**
 * Makes a note the first time it is played. All of them at once would hold up the rain.
 * @template T
 * @param {T[]} kinds
 * @param {(kind: T) => AudioBuffer} make
 * @returns {(() => AudioBuffer)[]}
 */
const whenNeeded = (kinds, make) =>
  kinds.map((kind) => {
    /** @type {AudioBuffer | undefined} */
    let buffer;
    return () => (buffer ??= make(kind));
  });

/** Any of `count` but the last one, so nothing plays twice in a row. */
function another(/** @type {number} */ count, /** @type {number | undefined} */ last) {
  let i;
  do i = Math.floor(Math.random() * count);
  while (i === last);
  return i;
}

/**
 * Plays a buffer once.
 * @param {AudioNode} out
 * @param {AudioBuffer} buffer
 * @param {{ at: number, level: number, pan: number, rate: number, skip?: number, fadeIn?: number }} how
 *   `skip` starts it that many seconds in.
 */
function play(out, buffer, { at, level, pan, rate, skip = 0, fadeIn = 0 }) {
  const { context } = out;
  const source = context.createBufferSource();
  source.buffer = buffer;
  source.playbackRate.value = rate;
  const gain = context.createGain();
  gain.gain.value = level;
  if (fadeIn) {
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(level, at + fadeIn);
  }
  const place = context.createStereoPanner();
  place.pan.value = Math.max(-1, Math.min(1, pan));
  source.connect(gain).connect(place).connect(out);
  source.start(at, skip);
}

/** Where a stream is, from left to right, short of the very edges. */
const side = (/** @type {Note} */ note) => note.x * 1.7 - 0.85;

/**
 * A stream sings as the comet does: swells that step down in pitch, each one
 * stopping dead as the next begins, and glyphs that scatter where it lands.
 * @param {Style} style
 * @returns {Voice}
 */
function glass({ volume, singers, rest, every, pitch, step, longest, loud, near = 0.5, skip = 0, stuck = false, land }) {
  return {
    singers,
    rest,
    every,
    make(ctx, dest) {
      const out = ctx.createGain();
      out.gain.value = volume;
      out.connect(dest);
      const close = whenNeeded(PLATES, (plate) =>
        swell(ctx, plate, { grow: 0.11, tail: 0.8, wet: 0.065, room: 0.65, edge: 0.06 }),
      );
      // Far away, the high partials are lost and the room is larger.
      const far = whenNeeded(PLATES, (plate) => {
        const dull = plate.map(([hz, level]) => [hz, level * Math.min(1, (5000 / hz) ** 1.1)]);
        return swell(ctx, /** @type {Partials} */ (dull), { grow: 0.13, tail: 1, wet: 0.26, room: 0.9, edge: 0.015 });
      });
      const ticks = whenNeeded(TICKS, (hz) => tick(ctx, hz));

      const sing = (/** @type {Note} */ note) => {
        const { song } = note;
        const loudness = loud(note);
        if (loudness < FAINTEST) return;
        if (!stuck || song.plate === undefined) song.plate = another(PLATES.length, song.plate);
        const length = Math.min(longest, note.gap * between(0.95, 1.05), (SWELL / song.rate) * 0.98);
        play(out, (song.close ? close : far)[song.plate](), {
          at: note.at,
          level: song.level * loudness,
          pan: side(note),
          rate: song.rate,
          skip: SWELL - length * song.rate,
          fadeIn: Math.min(0.16, length * 0.6),
        });
        song.rate *= between(...step);
      };

      return {
        start(note) {
          const { song } = note;
          song.close = note.near > near || (near < 1 && chance(0.3));
          song.level = song.close ? between(0.5, 1) : 0.1 * 3 ** Math.random();
          song.rate = pitch[0] + (pitch[1] - pitch[0]) * note.quick;
          sing(note);
        },
        step(note) {
          if (note.left > 0.12 && !chance(note.song.close ? skip : Math.max(skip, 0.4))) sing(note);
        },
        land(note) {
          if (!land) return;
          let at = note.at;
          const count = Math.round(between(...land.ticks));
          for (let i = 0; i < count; i++) {
            const pan = side(note) + between(-land.spread, land.spread);
            const level = note.song.level * land.loud * 0.78 ** i;
            play(out, ticks[ticks.length - 1 - (i % ticks.length)](), { at, level, pan, rate: land.pitch });
            at += between(...TICK_GAP) / land.pitch;
          }
        },
      };
    },
  };
}

/** By preset name. @type {Record<string, Voice>} */
export const VOICES = {
  /** The one they all come from. */
  comet: glass({
    volume: 0.135,
    singers: 2,
    rest: [0.8, 2.2],
    every: 5,
    pitch: [1.08, 1.2],
    step: [0.9, 0.955],
    longest: 0.66,
    loud: ({ k }) => 0.93 ** k,
    land: { ticks: [3, 6], loud: 0.5, pitch: 1, spread: 0.1 },
  }),

  /** Lighter and a little quicker, with more streams far away. */
  default: glass({
    volume: 0.14,
    singers: 2,
    rest: [0.7, 1.9],
    every: 4,
    pitch: [1.05, 1.3],
    step: [0.93, 0.97],
    longest: 0.3,
    loud: ({ k }) => 0.9 ** k,
    near: 0.7,
    skip: 0.15,
    land: { ticks: [1, 3], loud: 0.35, pitch: 1.1, spread: 0.1 },
  }),

  /** Fast and restless: short notes, with sudden loud ones. */
  storm: glass({
    volume: 0.17,
    singers: 3,
    rest: [0.3, 1.1],
    every: 3,
    pitch: [1.15, 1.55],
    step: [0.94, 0.985],
    longest: 0.14,
    loud: ({ k }) => (chance(0.18) ? 1 : 0.4) * 0.92 ** k,
    skip: 0.3,
    land: { ticks: [3, 7], loud: 0.6, pitch: 1.35, spread: 0.3 },
  }),

  /** It grows louder all the way down, and breaks where the light is. */
  rainfall: glass({
    volume: 0.15,
    singers: 3,
    rest: [0.7, 1.8],
    every: 5,
    pitch: [1, 1.15],
    step: [0.94, 0.975],
    longest: 0.5,
    loud: ({ y }) => 0.15 + 0.85 * y ** 2,
    land: { ticks: [6, 10], loud: 1, pitch: 1, spread: 0.5 },
  }),

  /** A bright flare that drops fast and is gone before the floor. */
  emberfall: glass({
    volume: 0.17,
    singers: 3,
    rest: [0.4, 1.2],
    every: 3,
    pitch: [1.3, 1.6],
    step: [0.86, 0.93],
    longest: 0.22,
    loud: ({ k }) => 0.72 ** k,
  }),

  /** Large and old: low, slow and long, and heavy when it lands. */
  ancient: glass({
    volume: 0.105,
    singers: 2,
    rest: [2.4, 4.6],
    every: 5,
    pitch: [0.52, 0.64],
    step: [0.93, 0.97],
    longest: 1.4,
    loud: () => 1,
    skip: 0.1,
    land: { ticks: [2, 4], loud: 1.4, pitch: 0.42, spread: 0.1 },
  }),

  /** All of it far away. */
  whisper: glass({
    volume: 0.24,
    singers: 3,
    rest: [1, 2.6],
    every: 9,
    pitch: [0.85, 1.05],
    step: [0.95, 0.985],
    longest: 0.8,
    loud: () => between(0.4, 1),
    near: 1,
  }),

  /** One piece of glass, stuck: the same slow note again and again, until it cracks. */
  frozen: glass({
    volume: 0.17,
    singers: 3,
    rest: [2, 4.5],
    every: 8,
    pitch: [0.78, 0.98],
    step: [0.985, 1],
    longest: 0.95,
    loud: ({ y }) => 0.5 + 0.5 * y,
    stuck: true,
    land: { ticks: [8, 12], loud: 1, pitch: 1.5, spread: 0.6 },
  }),
};

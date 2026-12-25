// @ts-check
/**
 * @file voices.js
 * One sound for each preset, all of the same glass. The falling streams play
 * them (conductor.js), so what you hear is what you see.
 */

import { between, chirp, lock, shard, stutter, swell, SWELL, tick } from "./glass.js";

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

/** Harder and brighter, for the storm. @type {Partials[]} */
const BRIGHT_PLATES = [
  [[1850, 0.06], [5108, 0.5], [6450, 0.35], [8285, 1], [9800, 0.7]],
  [[2560, 0.11], [5095, 0.25], [7010, 0.9], [8725, 1], [9990, 0.7]],
  [[2632, 0.1], [5108, 0.45], [6575, 0.45], [7240, 0.85], [9985, 1]],
  PLATES[1],
  PLATES[2],
];

/** @type {Partials[]} */
const LOCKS = [
  [[3710, 0.8], [6575, 1], [9990, 0.4]],
  [[2560, 0.6], [5108, 1], [8285, 0.6]],
  [[3095, 0.7], [7015, 1], [8725, 0.5]],
  [[4160, 1], [5870, 0.7], [8450, 0.5]],
];

const TICKS = [3710, 4160, 4710, 5230, 5870, 6610];
const SHARD_PITCHES = [3000, 3300, 3700, 4100, 4500, 5000, 5500, 6100, 6700, 7400];

const chance = (/** @type {number} */ odds) => Math.random() < odds;
const decibels = (/** @type {number} */ db) => 10 ** (db / 20);
const pick = (/** @type {any[]} */ list) => list[Math.floor(Math.random() * list.length)];

/** Any of the list but the last one picked, so nothing plays twice in a row. */
function another(/** @type {number} */ count, /** @type {number | undefined} */ last) {
  let i;
  do i = Math.floor(Math.random() * count);
  while (i === last);
  return i;
}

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

/** Where a stream is, from left to right, short of the very edges. */
const side = (/** @type {Note} */ note, spread = 0) => note.x * 1.7 - 0.85 + between(-spread, spread);

/**
 * Plays a note once.
 * @param {AudioNode} out
 * @param {() => AudioBuffer} note
 * @param {{ at: number, level: number, pan: number, rate?: number, cutoff?: number, skip?: number, fadeIn?: number }} how
 *   `cutoff` dulls it, as distance does. `skip` starts it that many seconds in.
 */
function play(out, note, { at, level, pan, rate = 1, cutoff = 0, skip = 0, fadeIn = 0 }) {
  const { context } = out;
  const source = context.createBufferSource();
  source.buffer = note();
  source.playbackRate.value = rate;
  const gain = context.createGain();
  gain.gain.value = level;
  if (fadeIn) {
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(level, at + fadeIn);
  }
  const place = context.createStereoPanner();
  place.pan.value = Math.max(-1, Math.min(1, pan));
  if (cutoff) {
    const dull = context.createBiquadFilter();
    dull.type = "lowpass";
    dull.frequency.value = cutoff;
    dull.Q.value = 0.5;
    source.connect(dull).connect(gain);
  } else {
    source.connect(gain);
  }
  gain.connect(place).connect(out);
  source.start(at, skip);
}

/** Plays a swell so that it stops dead `seconds` from now. */
function swellFor(out, note, seconds, { at, level, pan, rate = 1 }) {
  const length = Math.min(seconds, (SWELL / rate) * 0.98);
  play(out, note, { at: at + (seconds - length), level, pan, rate, skip: SWELL - length * rate, fadeIn: Math.min(0.16, length * 0.6) });
}

/** The volume of a whole voice. */
function volume(/** @type {BaseAudioContext} */ ctx, /** @type {AudioNode} */ out, /** @type {number} */ level) {
  const gain = ctx.createGain();
  gain.gain.value = level;
  gain.connect(out);
  return gain;
}

/** `count` shards, from the highest to the lowest. */
function shards(/** @type {BaseAudioContext} */ ctx, /** @type {number} */ count) {
  const pitches = Array.from({ length: count }, (_, i) => SHARD_PITCHES[i % SHARD_PITCHES.length] * between(0.98, 1.02));
  return whenNeeded(pitches.sort((a, b) => b - a), (pitch) => shard(ctx, pitch));
}

const nearSwell = (ctx, plate) => swell(ctx, plate, { grow: 0.11, tail: 0.8, wet: 0.065, room: 0.65, edge: 0.06 });
const farSwell = (ctx, plate) =>
  swell(ctx, plate.map(([hz, level]) => [hz, level * Math.min(1, (5000 / hz) ** 1.1)]), { grow: 0.13, tail: 1, wet: 0.26, room: 0.9, edge: 0.015 });

/** Ticks that scatter from one place, each fainter than the last. */
function scatter(out, ticks, { at, level, pan, count, spread, rate = 1 }) {
  let when = at;
  for (let i = 0; i < count; i++) {
    play(out, ticks[ticks.length - 1 - (i % ticks.length)], { at: when, level: level * 0.78 ** i, pan: pan + between(-spread, spread), rate });
    when += between(0.045, 0.075);
  }
}

/** Splinters that step down in pitch as the stream falls. */
const falling = {
  singers: 2,
  rest: [0.9, 2.1],
  every: 3,
  make(ctx, dest) {
    const out = volume(ctx, dest, 0.85);
    const pool = shards(ctx, 22);
    const note = (n, i, db, near) =>
      play(out, pool[i], { at: n.at, level: decibels(db), pan: side(n), rate: between(0.975, 1.025), cutoff: 4000 + 7000 * near });
    return {
      start(n) {
        const s = n.song;
        // Some streams are far away: only a stray note or two is heard.
        s.far = chance(0.35);
        s.near = 0.35 + 0.65 * Math.max(n.near, Math.random());
        s.strayAt = 2 + Math.floor(Math.random() * 10);
        s.first = s.last = Math.floor(Math.random() * 5);
        if (!s.far) note(n, s.first, -22 * (1 - s.near) - 3, s.near);
      },
      step(n) {
        const s = n.song;
        if (s.far) {
          if (n.k === s.strayAt || n.k === s.strayAt + 3) note(n, another(pool.length, -1), between(-34, -26), 0.15);
          return;
        }
        if (chance(0.22)) return;
        const place = s.first + n.y * (pool.length - 1 - s.first);
        s.last = Math.max(s.last + 1, Math.round(place + between(-0.5, 1.5)));
        if (s.last >= pool.length) return;
        const near = s.near * 0.94 ** n.k;
        note(n, s.last, -22 * (1 - near) - 3 - n.k * 0.7, near);
      },
    };
  },
};

/** Long swells that each stop on the comet's next step. Glyphs scatter where it lands. */
const comet = {
  singers: 2,
  rest: [0.8, 2.2],
  every: 5,
  make(ctx, dest) {
    const out = volume(ctx, dest, 0.135);
    const near = whenNeeded(PLATES, (plate) => nearSwell(ctx, plate));
    const far = whenNeeded(PLATES, (plate) => farSwell(ctx, plate));
    const ticks = whenNeeded(TICKS, (hz) => tick(ctx, hz));
    const next = (n) => {
      const s = n.song;
      s.plate = another(PLATES.length, s.plate);
      const seconds = Math.min(0.66, n.gap * between(0.95, 1.05));
      swellFor(out, (s.close ? near : far)[s.plate], seconds, { at: n.at, level: s.level * 0.93 ** n.k, pan: side(n), rate: s.rate });
      s.rate *= between(0.9, 0.955);
    };
    return {
      start(n) {
        const s = n.song;
        s.close = n.near > 0.5 || chance(0.3);
        s.level = s.close ? between(0.5, 1) : 0.1 * 3 ** Math.random();
        s.rate = between(1.08, 1.2);
        next(n);
      },
      step(n) {
        if (n.left > 0.12 && (n.song.close || chance(0.6))) next(n);
      },
      land(n) {
        scatter(out, ticks, { at: n.at, level: n.song.level * 0.5, pan: side(n), count: 3 + Math.floor(Math.random() * 4), spread: 0.1 });
      },
    };
  },
};

/** Fast runs of code. Some streams stutter down instead, and lock shut on the floor. */
const storm = {
  singers: 3,
  rest: [0.3, 0.95],
  every: 2,
  make(ctx, dest) {
    const out = volume(ctx, dest, 0.145);
    const broken = whenNeeded(BRIGHT_PLATES, (plate) =>
      stutter(swell(ctx, plate, { grow: 0.17, tail: 0.6, wet: 0.03, room: 0.45, edge: 0 }), between(5.5, 9.5)),
    );
    const locks = whenNeeded(LOCKS, (partials) => lock(ctx, partials));
    return {
      start(n) {
        const s = n.song;
        s.locks = chance(0.42);
        s.level = s.locks ? between(0.6, 1) : between(0.08, 0.2);
        s.rate = between(1.3, 1.55);
        s.notes = 8 + Math.floor(Math.random() * 9);
        s.seconds = between(0.42, 0.7);
        if (!s.locks) play(out, locks[3], { at: n.at, level: s.level, pan: side(n), rate: s.rate });
      },
      step(n) {
        const s = n.song;
        if (s.locks) {
          if (s.begun || n.left > s.seconds) return;
          s.begun = true;
          swellFor(out, pick(broken), n.left, { at: n.at, level: s.level, pan: side(n) });
        } else if (n.k <= s.notes) {
          s.rate *= 0.945;
          play(out, locks[n.k % 2 ? 0 : 3], { at: n.at, level: s.level * (1 - (0.7 * n.k) / s.notes), pan: side(n), rate: s.rate });
        }
      },
      land(n) {
        if (n.song.locks) play(out, pick(locks), { at: n.at, level: n.song.level * 0.55, pan: side(n) * 0.8, rate: between(0.97, 1.03) });
      },
    };
  },
};

/** Quiet on the way down. Then a swell stops on the floor, and breaks into glyphs where the light is. */
const rainfall = {
  singers: 3,
  rest: [0.7, 1.7],
  every: 5,
  make(ctx, dest) {
    const out = volume(ctx, dest, 0.13);
    const pool = shards(ctx, 14);
    const swells = whenNeeded(PLATES, (plate) => nearSwell(ctx, plate));
    const locks = whenNeeded(LOCKS, (partials) => lock(ctx, partials));
    const ticks = whenNeeded(TICKS, (hz) => tick(ctx, hz));
    return {
      start(n) {
        const s = n.song;
        s.level = 0.3 + 0.7 * Math.max(n.near, Math.random() ** 2);
        s.seconds = between(0.45, 0.7);
        s.rate = between(0.86, 1.08);
      },
      step(n) {
        const s = n.song;
        if (s.begun) return;
        if (n.left <= s.seconds + n.gap / 2) {
          s.begun = true;
          s.plate = another(swells.length, -1);
          swellFor(out, swells[s.plate], n.left, { at: n.at, level: s.level * 0.8, pan: side(n), rate: s.rate });
        } else if (chance(0.7)) {
          const i = Math.min(pool.length - 1, Math.round(n.y * pool.length + between(-1, 1)));
          play(out, pool[Math.max(0, i)], { at: n.at, level: s.level * decibels(-7), pan: side(n), rate: between(0.97, 1.03), cutoff: 5000 });
        }
      },
      land(n) {
        const { level } = n.song;
        play(out, pick(locks), { at: n.at, level: level * 0.7, pan: side(n), rate: between(0.8, 0.95) });
        scatter(out, ticks, { at: n.at + 0.03, level: level * 0.6, pan: side(n), count: 4 + Math.floor(Math.random() * 4), spread: 0.45, rate: between(0.9, 1.2) });
      },
    };
  },
};

/** Sparks: a bright flare at the top that cools, thins out and is gone before the floor. */
const emberfall = {
  singers: 3,
  rest: [0.4, 1.2],
  every: 2,
  make(ctx, dest) {
    const out = volume(ctx, dest, 0.42);
    const pool = shards(ctx, 18);
    const ticks = whenNeeded(TICKS, (hz) => tick(ctx, hz));
    const glow = (n) => {
      const s = n.song;
      const heat = s.heat ** n.k;
      play(out, pool[Math.min(pool.length - 1, s.place)], { at: n.at + between(0, 0.05), level: s.level * heat, pan: side(n, 0.06), rate: between(1, 1.12) * (0.72 + 0.28 * heat), cutoff: 2500 + 8500 * heat });
      s.place += 1 + Math.floor(Math.random() * 3);
    };
    return {
      start(n) {
        const s = n.song;
        s.level = 0.3 + 0.7 * Math.max(n.near, Math.random());
        s.heat = between(0.74, 0.86);
        s.place = Math.floor(Math.random() * 4);
        scatter(out, ticks, { at: n.at, level: s.level * 0.35, pan: side(n), count: 2 + Math.floor(Math.random() * 3), spread: 0.15, rate: between(1.2, 1.5) });
        glow(n);
      },
      step(n) {
        const heat = n.song.heat ** n.k;
        if (heat > 0.12 && chance(0.35 + 0.65 * heat)) glow(n);
      },
    };
  },
};

/** The comet's glass, large and old: slow, an octave lower, and heavy when it lands. */
const ancient = {
  singers: 2,
  rest: [2.4, 4.6],
  every: 5,
  make(ctx, dest) {
    const out = volume(ctx, dest, 0.1);
    const near = whenNeeded(PLATES, (plate) => nearSwell(ctx, plate));
    const far = whenNeeded(PLATES, (plate) => farSwell(ctx, plate));
    const locks = whenNeeded(LOCKS, (partials) => lock(ctx, partials));
    const toll = (n) => {
      const s = n.song;
      s.plate = another(PLATES.length, s.plate);
      swellFor(out, (s.close ? near : far)[s.plate], Math.min(1.4, n.gap), { at: n.at, level: s.level, pan: side(n) * 0.7, rate: s.rate });
      s.rate *= between(0.93, 0.97);
    };
    return {
      start(n) {
        const s = n.song;
        s.close = n.near > 0.4;
        s.level = s.close ? between(0.6, 1) : between(0.2, 0.4);
        s.rate = between(0.56, 0.64);
        toll(n);
      },
      step(n) {
        if (n.left > 0.2 && chance(0.85)) toll(n);
      },
      land(n) {
        const { level } = n.song;
        play(out, pick(locks), { at: n.at, level, pan: side(n) * 0.7, rate: 0.36 });
        play(out, pick(locks), { at: n.at + between(0.07, 0.12), level: level * 0.4, pan: side(n) * 0.4, rate: 0.29 });
      },
    };
  },
};

/** The same splinters as the usual rain, a long way off. */
const whisper = {
  singers: 3,
  rest: [1, 2.4],
  every: 7,
  make(ctx, dest) {
    const out = volume(ctx, dest, 0.42);
    const pool = shards(ctx, 16);
    return {
      step(n) {
        if (chance(0.3)) return;
        const i = Math.max(0, Math.min(pool.length - 1, Math.round(n.y * pool.length + between(-2, 2))));
        play(out, pool[i], { at: n.at + between(0, 0.2), level: decibels(-5 - 9 * Math.random()), pan: side(n), rate: between(0.78, 0.9), cutoff: 4200 });
      },
    };
  },
};

/** Lake ice: a chirp that sticks and slows, as if the frame had frozen. It cracks on the floor. */
const frozen = {
  singers: 3,
  rest: [2.2, 4.5],
  every: 8,
  make(ctx, dest) {
    const out = volume(ctx, dest, 0.145);
    const chirps = whenNeeded(Array(8).fill(null), () => chirp(ctx));
    const locks = whenNeeded(LOCKS, (partials) => lock(ctx, partials));
    const ticks = whenNeeded(TICKS, (hz) => tick(ctx, hz));
    return {
      start(n) {
        n.song.level = 0.35 + 0.65 * n.near;
        play(out, pick(ticks), { at: n.at, level: n.song.level * 0.3, pan: side(n), rate: 1.4 });
      },
      step(n) {
        const s = n.song;
        s.chirp = another(chirps.length, s.chirp);
        const rate = (1.12 - 0.45 * n.y) * between(0.97, 1.03);
        const repeats = chance(0.45) ? 2 + Math.floor(Math.random() * 4) : 0;
        let at = n.at;
        let wait = between(0.07, 0.11);
        for (let i = 0; i <= repeats; i++) {
          play(out, chirps[s.chirp], { at, level: s.level * 0.62 ** i, pan: side(n), rate, cutoff: 4500 + 5500 * n.near });
          at += wait;
          wait *= 1.55;
        }
      },
      land(n) {
        const { level } = n.song;
        play(out, pick(locks), { at: n.at, level: level * 0.8, pan: side(n), rate: 0.62 });
        let at = n.at + 0.02;
        for (let i = 0; i < 5; i++) {
          play(out, pick(chirps), { at, level: level * 0.7 * 0.8 ** i, pan: side(n, 0.4), rate: between(0.9, 1.3) });
          at += between(0.03, 0.13);
        }
        scatter(out, ticks, { at: at + 0.1, level: level * 0.35, pan: side(n), count: 6, spread: 0.5, rate: 1.3 });
      },
    };
  },
};

/** By preset name. @type {Record<string, Voice>} */
export const VOICES = /** @type {any} */ ({ default: falling, comet, storm, whisper, ancient, emberfall, rainfall, frozen });

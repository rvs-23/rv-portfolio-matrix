/** The sound of the rain, without a browser: who sings, when, and how much. */

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { Conductor } from "../matrix/js/rain/sound/conductor.js";
import { VOICES } from "../matrix/js/rain/sound/voices.js";

const { presets } = JSON.parse(readFileSync(new URL("../public/config/rain.json", import.meta.url), "utf8"));

const ROWS = 40;
const PACE = 0.05;

/** Streams that enter `apart` seconds from each other and fall at one speed. */
function rain(conductor, { streams, apart }) {
  const moves = [];
  for (let s = 0; s < streams; s++) {
    const stream = {};
    for (let row = 0; row <= ROWS; row++) moves.push([s * apart + row * PACE, stream, row]);
  }
  moves.sort((a, b) => a[0] - b[0]);
  for (const [at, stream, row] of moves) conductor.move(stream, { row, rows: ROWS, x: 0.5, near: 1, pace: PACE }, at);
}

describe("the conductor", () => {
  it("lets few streams sing at once, and rests between songs", () => {
    const starts = [];
    let singing = 0;
    let most = 0;
    const singer = {
      start: ({ at }) => { starts.push(at); most = Math.max(most, ++singing); },
      land: () => { singing--; },
    };
    rain(new Conductor({ singers: 2, rest: [0.5, 0.5], every: 4 }, singer), { streams: 200, apart: 0.05 });
    expect(starts.length).toBeGreaterThan(5);
    expect(most).toBe(2);
    for (let i = 1; i < starts.length; i++) expect(starts[i] - starts[i - 1]).toBeGreaterThanOrEqual(0.5);
  });

  it("follows one stream from the top to the floor", () => {
    const notes = [];
    const singer = { start: (n) => notes.push(n), step: (n) => notes.push(n), land: (n) => notes.push(n) };
    rain(new Conductor({ singers: 1, rest: [9, 9], every: 8 }, singer), { streams: 1, apart: 1 });
    expect(notes.map((n) => n.y)).toEqual([0, 0.2, 0.4, 0.6, 0.8, 1]);
    expect(notes.map((n) => n.k)).toEqual([0, 1, 2, 3, 4, 5]);
    for (const n of notes) expect(n.at + n.left).toBeCloseTo(ROWS * PACE);
    expect(new Set(notes.map((n) => n.song)).size).toBe(1);
  });

  it("forgets a stream that vanished halfway", () => {
    const starts = [];
    const conductor = new Conductor({ singers: 1, rest: [0, 0], every: 4 }, { start: ({ at }) => starts.push(at) });
    const place = { row: 0, rows: ROWS, x: 0, near: 1, pace: PACE };
    conductor.move({}, place, 0);
    conductor.move({}, place, 1);
    conductor.move({}, place, 5);
    expect(starts).toEqual([0, 5]);
  });
});

/** Enough of Web Audio to count what a voice plays. */
function fakeAudio() {
  const played = [];
  const param = () => ({ value: 0, setValueAtTime() {}, linearRampToValueAtTime() {} });
  const node = () => ({ context: ctx, gain: param(), pan: param(), frequency: param(), Q: param(), connect: (to) => to });
  const ctx = {
    sampleRate: 8000,
    createBuffer(channels, length, sampleRate) {
      const data = Array.from({ length: channels }, () => new Float32Array(length));
      return { numberOfChannels: channels, length, sampleRate, getChannelData: (i) => data[i] };
    },
    createGain: node,
    createStereoPanner: node,
    createBiquadFilter: node,
    createBufferSource() {
      const source = { ...node(), playbackRate: param(), start: (at, skip) => played.push({ at, skip, rate: source.playbackRate.value, buffer: source.buffer }) };
      return source;
    },
  };
  return { ctx, out: node(), played };
}

describe("the voices", () => {
  it("has one for every preset", () => {
    expect(Object.keys(VOICES).sort()).toEqual(Object.keys(presets).sort());
  });

  it.each(Object.keys(VOICES))("%s plays, on time and not too much", (name) => {
    const { ctx, out, played } = fakeAudio();
    const voice = VOICES[name];
    const singer = voice.make(ctx, out);
    let now = 0;
    const timed = Object.fromEntries(Object.entries(singer).map(([when, play]) => [when, (n) => { now = n.at; const before = played.length; play(n); for (const p of played.slice(before)) expect(p.at).toBeGreaterThanOrEqual(now); }]));
    rain(new Conductor(voice, timed), { streams: 300, apart: 0.1 });
    expect(played.length).toBeGreaterThan(5);
    expect(played.length / 32).toBeLessThan(40);
    for (const { skip, rate, buffer } of played) {
      expect(skip).toBeGreaterThanOrEqual(0);
      expect(rate).toBeGreaterThan(0.2);
      expect(buffer.getChannelData(0).every(Number.isFinite)).toBe(true);
    }
  });
});

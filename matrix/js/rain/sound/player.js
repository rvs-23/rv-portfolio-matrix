// @ts-check
/**
 * @file player.js
 * Turns the sound of the rain on and off. Silent until someone asks.
 */

import { Conductor } from "./conductor.js";
import { VOICES } from "./voices.js";

/** Seconds to fade in and out. */
const FADE = 0.4;

/** Notes are booked this many seconds ahead, so none starts late. */
const AHEAD = 0.03;

export class RainSound {
  /** @type {AudioContext | null} */
  #ctx = null;
  /** @type {{ preset: string, out: GainNode, conductor: Conductor } | null} */
  #playing = null;

  get on() {
    return this.#playing !== null;
  }

  /** Call it from a key press or a tap: browsers allow no sound before one. */
  play(/** @type {string} */ preset) {
    void this.#ctx?.resume(); // a phone call may have silenced it
    if (this.#playing?.preset === preset) return;
    this.stop();
    const voice = VOICES[preset];
    if (!voice) return;
    const ctx = (this.#ctx ??= new AudioContext());
    void ctx.resume();
    const out = ctx.createGain();
    out.connect(ctx.destination);
    out.gain.setValueAtTime(0, ctx.currentTime);
    out.gain.linearRampToValueAtTime(1, ctx.currentTime + FADE);
    this.#playing = { preset, out, conductor: new Conductor(voice, voice.make(ctx, out)) };
  }

  /** The rain changed: if it can be heard, it changes its sound too. */
  follow(/** @type {string} */ preset) {
    if (this.on) this.play(preset);
  }

  stop() {
    if (!this.#playing || !this.#ctx) return;
    const { out } = this.#playing;
    const { currentTime } = this.#ctx;
    out.gain.cancelScheduledValues(currentTime);
    out.gain.setValueAtTime(out.gain.value, currentTime);
    out.gain.linearRampToValueAtTime(0, currentTime + FADE);
    setTimeout(() => {
      out.disconnect();
      if (!this.#playing) void this.#ctx?.suspend();
    }, FADE * 1000 + 100);
    this.#playing = null;
  }

  /** A lit stream moved down a row. */
  fall(/** @type {any} */ stream, /** @type {import("../field.js").RainField} */ field) {
    if (!this.#playing || this.#ctx?.state !== "running") return;
    const { layers, speed } = field.config;
    this.#playing.conductor.move(
      stream,
      {
        row: stream.head,
        rows: stream.rows,
        x: field.cols > 1 ? stream.col / (field.cols - 1) : 0.5,
        near: layers > 1 ? 1 - stream.layer / (layers - 1) : 1,
        quick: Math.max(0, Math.min(1, 1.5 - stream.baseSpeed / speed)), // each falls within half of `speed`
        pace: stream.baseSpeed / 1000,
      },
      this.#ctx.currentTime + AHEAD,
    );
  }

  /** Quiet while the tab is hidden. */
  pause(/** @type {boolean} */ hidden) {
    if (this.#playing) void (hidden ? this.#ctx?.suspend() : this.#ctx?.resume());
  }
}

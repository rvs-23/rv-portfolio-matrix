// @ts-check
/**
 * @file reaction.js
 * How the rain answers the terminal: it steps back while someone types, and a
 * thin ring of light leaves when they run a command.
 */

/** The rain stays back this long after the last key. */
const QUIET_MS = 1200;

/** How long the ring lasts, and how fast it spreads, in CSS pixels per ms. */
const RING_MS = 1100;
const RING_SPEED = 0.7;

/**
 * What the rain near the terminal does now.
 * @typedef {object} Near
 * @property {DOMRect} box - Where the terminal is.
 * @property {number} quiet - 0 to 1: how far the rain has stepped back.
 * @property {{ radius: number, strength: number } | null} ring
 */

export class Reaction {
  /** @type {DOMRect | null} */
  #box = null;
  #quiet = 0;
  #quietUntil = 0;
  #ringStart = -Infinity;

  /** Someone is typing in `box`. */
  hush(/** @type {DOMRect} */ box, /** @type {number} */ time) {
    this.#box = box;
    this.#quietUntil = time + QUIET_MS;
  }

  /** Someone ran a command in `box`. */
  ripple(/** @type {DOMRect} */ box, /** @type {number} */ time) {
    this.#box = box;
    this.#ringStart = time;
  }

  /** Back quickly, and in again slowly. */
  tick(/** @type {number} */ time) {
    this.#quiet += time < this.#quietUntil ? (1 - this.#quiet) * 0.12 : -this.#quiet * 0.03;
  }

  /** @returns {Near | null} */
  now(/** @type {number} */ time) {
    const age = time - this.#ringStart;
    const ring = age < RING_MS ? { radius: age * RING_SPEED, strength: 1 - age / RING_MS } : null;
    const quiet = this.#quiet > 0.01 ? this.#quiet : 0;
    return this.#box && (ring || quiet) ? { box: this.#box, quiet, ring } : null;
  }
}

// @ts-check
/**
 * @file reaction.js
 * How the rain answers the terminal, when asked to: `rain focus` dims it around
 * the terminal while someone types, `rain ripple` sends out a ring on Enter.
 */

/** The rain stays back this long after the last key. */
const QUIET_MS = 1200;

/** How long the ring lasts, and how fast it spreads, in CSS pixels per ms. */
const RING_MS = 1100;
const RING_SPEED = 0.7;

/**
 * What the rain does now, in CSS pixels.
 * @typedef {object} Answer
 * @property {{ box: DOMRect, amount: number } | null} quiet - Around `box`, by 0 to 1.
 * @property {{ x: number, y: number, radius: number, strength: number } | null} ring
 */

export class Reaction {
  /** @type {DOMRect | null} */
  #box = null;
  #quiet = 0;
  #quietUntil = 0;
  /** @type {{ x: number, y: number, start: number } | null} */
  #drop = null;

  /** Someone is typing in `box`. */
  hush(/** @type {DOMRect} */ box, /** @type {number} */ time) {
    this.#box = box;
    this.#quietUntil = time + QUIET_MS;
  }

  /** Someone pressed Enter at `x`, `y`. */
  ripple(/** @type {{ x: number, y: number }} */ { x, y }, /** @type {number} */ time) {
    this.#drop = { x, y, start: time };
  }

  /** Back quickly, and in again slowly. */
  tick(/** @type {number} */ time) {
    this.#quiet += time < this.#quietUntil ? (1 - this.#quiet) * 0.12 : -this.#quiet * 0.03;
  }

  /** @returns {Answer | null} */
  now(/** @type {number} */ time) {
    const quiet = this.#box && this.#quiet > 0.01 ? { box: this.#box, amount: this.#quiet } : null;
    const ring = this.#ring(time);
    return quiet || ring ? { quiet, ring } : null;
  }

  #ring(/** @type {number} */ time) {
    if (!this.#drop) return null;
    const { x, y, start } = this.#drop;
    const age = time - start;
    return age < RING_MS ? { x, y, radius: age * RING_SPEED, strength: 1 - age / RING_MS } : null;
  }
}

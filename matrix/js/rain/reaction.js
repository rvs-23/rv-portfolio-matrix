// @ts-check
/**
 * @file reaction.js
 * How the rain answers the terminal, when asked to: `rain focus` dims it around
 * the terminal while someone types, `rain ripple` lets a drop fall on Enter.
 */

/** The rain stays back this long after the last key. */
const QUIET_MS = 1200;

/** How long a drop's rings last, and how fast they spread, in CSS pixels per ms. */
const DROP_MS = 1900;
const DROP_SPEED = 0.42;

/** Someone holding Enter gets this many at once. */
const MOST_DROPS = 6;

/**
 * What the rain does now, in CSS pixels.
 * @typedef {object} Answer
 * @property {{ box: DOMRect, amount: number } | null} quiet - Around `box`, by 0 to 1.
 * @property {Drop[]} drops
 *
 * @typedef {{ x: number, y: number, radius: number, strength: number }} Drop
 */

/**
 * A place for a drop: anywhere in the rain, but not behind the terminal.
 * @param {DOMRect} box - Where the terminal is.
 * @param {{ width: number, height: number }} screen
 */
export function somewhere(box, { width, height }, random = Math.random) {
  let x = 0;
  let y = 0;
  // A terminal that fills the screen leaves no such place, so it stops looking.
  for (let i = 0; i < 100; i++) {
    x = width * (0.06 + 0.88 * random());
    y = height * (0.06 + 0.88 * random());
    if (x < box.left || x > box.right || y < box.top || y > box.bottom) break;
  }
  return { x, y };
}

export class Reaction {
  /** @type {DOMRect | null} */
  #box = null;
  #quiet = 0;
  #quietUntil = 0;
  /** @type {{ x: number, y: number, start: number }[]} */
  #drops = [];

  /** Someone is typing in `box`. */
  hush(/** @type {DOMRect} */ box, /** @type {number} */ time) {
    this.#box = box;
    this.#quietUntil = time + QUIET_MS;
  }

  /** A drop falls at `x`, `y`. */
  ripple(/** @type {{ x: number, y: number }} */ { x, y }, /** @type {number} */ time) {
    this.#drops = [...this.#drops, { x, y, start: time }].slice(-MOST_DROPS);
  }

  /** Back quickly, and in again slowly. */
  tick(/** @type {number} */ time) {
    this.#quiet += time < this.#quietUntil ? (1 - this.#quiet) * 0.12 : -this.#quiet * 0.03;
  }

  /** @returns {Answer | null} */
  now(/** @type {number} */ time) {
    const quiet = this.#box && this.#quiet > 0.01 ? { box: this.#box, amount: this.#quiet } : null;
    this.#drops = this.#drops.filter(({ start }) => time - start < DROP_MS);
    const drops = this.#drops.map(({ x, y, start }) => {
      const age = time - start;
      return { x, y, radius: age * DROP_SPEED, strength: (1 - age / DROP_MS) ** 1.5 };
    });
    return quiet || drops.length ? { quiet, drops } : null;
  }
}

// @ts-check
/**
 * @file clock.js
 * The rain's own time. It moves in ticks, 60 a second, whatever the screen
 * does: a 120 Hz screen draws every other frame, a slow computer catches up.
 */

export const TICK_MS = 1000 / 60;

/** After a longer gap (a hidden tab, a stall) carry on instead of catching up. */
const MAX_TICKS = 6;

/** Screens near 60 Hz follow the screen exactly, so no frame is ever skipped. */
const SNAP = 0.1;

export class RainClock {
  /** Milliseconds of rain so far. Stands still whenever the loop does. */
  time = 0;
  #seen = 0;

  /** Call before the first frame, and after a pause. */
  resume(now) {
    this.#seen = now - TICK_MS;
  }

  /** How many ticks are due at `now`. 0 means there is nothing new to draw. */
  due(now) {
    const owed = (now - this.#seen) / TICK_MS;
    if (owed > MAX_TICKS) {
      this.#seen = now;
      return 1;
    }
    const ticks = Math.max(0, Math.floor(owed + SNAP));
    if (ticks) {
      this.#seen = Math.abs(owed - ticks) <= SNAP ? now : this.#seen + ticks * TICK_MS;
    }
    return ticks;
  }

  tick() {
    this.time += TICK_MS;
    return this.time;
  }
}

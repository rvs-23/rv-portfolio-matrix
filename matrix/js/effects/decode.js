/**
 * @file matrix/js/effects/decode.js
 * Decode text reveal — characters start as random glyphs and resolve
 * left-to-right in a wave, like a movie decryption sequence.
 */

const GLYPHS = "アァカサタナハマヤャラワガザダバパ0123456789ABCDEF";

/** True when the visitor asked for reduced motion. */
export function prefersReducedMotion() {
  return Boolean(
    globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches,
  );
}

/**
 * Animate text decoding into a DOM element.
 * @param {HTMLElement} element — target element (textContent will be overwritten)
 * @param {string} text — final decoded string
 * @param {object} [opts]
 * @param {number} [opts.duration=1000] — total animation time in ms
 * @param {number} [opts.stagger=0.65] — 0-1, how much left-to-right wave spread
 * @param {AbortSignal} [opts.signal] — aborting shows the final text at once
 * @returns {Promise<void>} resolves when animation completes
 */
export function decodeReveal(element, text, opts = {}) {
  const { duration = 1000, stagger = 0.65, signal } = opts;
  // Reduced motion: no scramble, just the final text.
  if (prefersReducedMotion() || signal?.aborted) {
    element.textContent = text;
    return Promise.resolve();
  }
  const chars = [...text];
  const len = chars.length;
  const totalFrames = 22;
  const frameMs = duration / totalFrames;
  let frame = 0;

  // Hidden from screen readers, so a live region only reads out the final text.
  const scramble = document.createElement("span");
  scramble.setAttribute("aria-hidden", "true");
  element.replaceChildren(scramble);

  return new Promise((resolve) => {
    const finish = () => {
      clearInterval(interval);
      signal?.removeEventListener("abort", finish);
      element.textContent = text;
      resolve();
    };
    signal?.addEventListener("abort", finish);
    const interval = setInterval(() => {
      let output = "";
      const progress = frame / totalFrames;

      for (let i = 0; i < len; i++) {
        if (chars[i] === " ") {
          output += " ";
          continue;
        }

        const charDelay = (i / len) * stagger;
        const charProgress =
          charDelay >= 1 ? progress : Math.max(0, (progress - charDelay) / (1 - charDelay));

        if (charProgress >= 1) {
          output += chars[i];
        } else if (charProgress > 0.5 && Math.random() < charProgress) {
          output += chars[i];
        } else {
          output += GLYPHS[Math.floor(Math.random() * GLYPHS.length)];
        }
      }

      scramble.textContent = output;
      frame++;

      if (frame >= totalFrames) finish();
    }, frameMs);
  });
}

/** @param {number} ms @param {AbortSignal} [signal] — aborting ends the wait */
export function sleep(ms, signal) {
  return new Promise((resolve) => {
    if (signal?.aborted) return resolve();
    const done = () => {
      clearTimeout(timer);
      signal?.removeEventListener("abort", done);
      resolve();
    };
    const timer = setTimeout(done, ms);
    signal?.addEventListener("abort", done);
  });
}

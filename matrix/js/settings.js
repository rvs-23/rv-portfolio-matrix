// @ts-check
/**
 * @file matrix/js/settings.js
 * What the visitor chose, kept in this browser for the next visit.
 */

const KEYS = {
  theme: "rv_theme",
  preset: "rv_preset",
  font: "rv_font",
  size: "rv_size",
  extras: "rv_extras",
  motion: "rv_motion",
  opacity: "rv_opacity",
  fontsize: "rv_fontsize",
  window: "rv_window",
};

/** @param {keyof typeof KEYS} name @returns {string | null} */
export function load(name) {
  try {
    return localStorage.getItem(KEYS[name]);
  } catch {
    return null; // storage is blocked
  }
}

/** @param {keyof typeof KEYS} name @param {string | number | null} value - null forgets it. */
export function save(name, value) {
  try {
    if (value === null) localStorage.removeItem(KEYS[name]);
    else localStorage.setItem(KEYS[name], String(value));
  } catch {
    // Storage is blocked: the choice lasts until the page closes.
  }
}

export function forgetAll() {
  for (const name of Object.keys(KEYS)) save(/** @type {keyof typeof KEYS} */ (name), null);
}

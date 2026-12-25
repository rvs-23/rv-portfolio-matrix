// @ts-check
/**
 * @file matrix/js/closest.js
 * The name a typo was probably meant to be.
 */

import { getLevenshteinDistance, getLongestCommonSubsequence } from "./utils.js";

/** 0 is the same word, 1 has nothing in common. */
function difference(typed, name, distance) {
  if (typed.length >= 2 && name.startsWith(typed)) {
    return ((name.length - typed.length) / name.length) * 0.3;
  }
  if (typed.startsWith(name)) return 0.25;
  return distance / Math.max(typed.length, name.length);
}

/**
 * @param {string} typed
 * @param {string[]} names
 * @returns {string | null}
 */
export function closestName(typed, names) {
  const ranked = names.map((name) => {
    const distance = getLevenshteinDistance(typed, name);
    return { name, distance, score: difference(typed, name, distance) };
  });
  const lowest = Math.min(...ranked.map((r) => r.score));
  const shared = (/** @type {{ name: string }} */ r) => getLongestCommonSubsequence(typed, r.name);
  // Nearly equal scores are decided by the letters they share.
  const best = ranked
    .filter((r) => r.score <= lowest + 0.05)
    .sort((a, b) => shared(b) - shared(a) || a.distance - b.distance)[0];
  if (!best) return null;
  // In a word of four, two slips are common.
  const close = best.score <= 0.5 || (typed.length <= 4 && best.distance <= 2);
  return close ? best.name : null;
}

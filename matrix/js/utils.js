// @ts-check
// matrix/js/utils.js

/**
 * A collection of generic utility functions for the application.
 */

/**
 * Length of the longest common subsequence between two strings.
 * Used as a tiebreaker when Levenshtein scores are close.
 * @param {string} s1 The first string.
 * @param {string} s2 The second string.
 * @returns {number} LCS length.
 */
export function getLongestCommonSubsequence(s1, s2) {
  s1 = s1.toLowerCase();
  s2 = s2.toLowerCase();
  const m = s1.length;
  const n = s2.length;
  const dp = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      dp[i][j] =
        s1[i - 1] === s2[j - 1]
          ? dp[i - 1][j - 1] + 1
          : Math.max(dp[i - 1][j], dp[i][j - 1]);
    }
  }
  return dp[m][n];
}

/**
 * Calculates the Levenshtein distance between two strings for fuzzy searching.
 * @param {string} s1 The first string.
 * @param {string} s2 The second string.
 * @returns {number} The Levenshtein distance.
 */
export function getLevenshteinDistance(s1, s2) {
  s1 = s1.toLowerCase();
  s2 = s2.toLowerCase();
  const costs = [];
  for (let i = 0; i <= s1.length; i++) {
    let lastValue = i;
    for (let j = 0; j <= s2.length; j++) {
      if (i === 0) {
        costs[j] = j;
      } else {
        if (j > 0) {
          let newValue = costs[j - 1];
          if (s1.charAt(i - 1) !== s2.charAt(j - 1)) {
            newValue = Math.min(Math.min(newValue, lastValue), costs[j]) + 1;
          }
          costs[j - 1] = lastValue;
          lastValue = newValue;
        }
      }
    }
    if (i > 0) {
      costs[s2.length] = lastValue;
    }
  }
  return costs[s2.length];
}

/**
 * Renders a hierarchical data structure (with `name` and `children` fields)
 * as a text-based tree, pushing HTML lines into an output array.
 * @param {{ name?: string, children?: Array<object> }} node - The current node.
 * @param {string} prefix - The visual prefix for the current line.
 * @param {boolean} isLast - Whether this node is the last sibling.
 * @param {string[]} outputLines - Array to push formatted lines into.
 * @param {boolean} _isRoot - Whether this is the root node (unused, kept for call-site compat).
 */
export function renderTree(node, prefix, isLast, outputLines, _isRoot) {
  const connector = isLast ? "└── " : "├── ";
  const name = node.name ? escapeHtml(node.name) : "Unnamed";
  outputLines.push(`${prefix}${connector}${name}`);
  if (node.children && node.children.length > 0) {
    const newPrefix = prefix + (isLast ? "    " : "│   ");
    node.children.forEach((child, index) => {
      renderTree(
        child,
        newPrefix,
        index === node.children.length - 1,
        outputLines,
        false,
      );
    });
  }
}

/** A phone or tablet, where a finger is the only pointer. */
export const isTouch = () =>
  Boolean(globalThis.matchMedia?.("(hover: none) and (pointer: coarse)").matches);

/**
 * Own-property lookup for user-typed keys. A plain `obj[key]` walks the
 * prototype chain, so "constructor" or "__proto__" would resolve to
 * Object.prototype members instead of missing.
 * @param {object | null | undefined} obj The lookup table.
 * @param {string | null | undefined} key The (untrusted) key.
 * @returns {any} The own property value, or undefined.
 */
export function own(obj, key) {
  return obj != null && key != null && Object.hasOwn(obj, key)
    ? obj[key]
    : undefined;
}

/**
 * Escapes a string for safe insertion into HTML.
 * @param {string} str The string to escape.
 * @returns {string} The escaped string.
 */
export function escapeHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}


// @ts-check
/**
 * @file matrix/js/print.js
 * The few shapes a command prints in, so they all look and read the same.
 */

import { escapeHtml } from "./utils.js";

/**
 * A name that runs a command when tapped. The terminal listens for `data-run`.
 * @param {string} command
 * @param {string} [label]
 * @param {boolean} [current] - It is the one in use now.
 */
export const runLink = (command, label = command, current = false) =>
  `<button type="button" class="run" data-run="${escapeHtml(command)}"${current ? ' aria-current="true"' : ""}>${escapeHtml(label)}</button>`;

/** @param {string} text */
export const title = (text) =>
  `<div class="output-section-title">${escapeHtml(text)}</div>`;

/**
 * What changed, and what to try next.
 * @param {string} what
 * @param {string} [next] - HTML, so it can hold a runLink.
 */
export const done = (what, next = "") =>
  `<div class="output-success">${escapeHtml(what)}</div>${next ? `<div>${next}</div>` : ""}`;

/**
 * What was wrong, then what works.
 * @param {string} what
 * @param {string} [works] - HTML, so it can hold a runLink.
 */
export const problem = (what, works = "") =>
  `<div class="output-error">${escapeHtml(what)}</div>${works ? `<div>${works}</div>` : ""}`;

/**
 * Names to pick from: a line each when they have notes, side by side when not.
 * @param {{ command: string, label?: string, note?: string, current?: boolean }[]} items
 */
export function choices(items) {
  const withNotes = items.some((item) => item.note);
  const rows = items.map(({ command, label, note = "", current }) => {
    const mark = current ? ' <span class="output-success" aria-hidden="true">◄</span>' : "";
    const after = withNotes ? `<span>${escapeHtml(note)}${mark}</span>` : mark;
    return `<div>${runLink(command, label, current)}${after}</div>`;
  });
  return `<div class="choices${withNotes ? " choices-noted" : ""}">${rows.join("")}</div>`;
}

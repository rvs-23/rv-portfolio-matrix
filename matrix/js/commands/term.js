// @ts-check
/**
 * @file matrix/js/commands/term.js
 * `term` shows how the terminal looks; `term <part> <value>` changes one part.
 */

import { closestName } from "../closest.js";
import { choices, done, problem, runLink, title } from "../print.js";
import { load, save } from "../settings.js";
import { own } from "../utils.js";

/** The smallest window that can still be read and typed in, in px. */
const MIN_WINDOW = { width: 220, height: 160 };

/** @param {string} text - `75`, `75%` or `0.75`, but `1` is 1% @returns {number | null} 0 to 1 */
function parseOpacity(text) {
  if (!/^\d+(\.\d+)?%?$/.test(text)) return null;
  const value = parseFloat(text);
  const isShare = value <= 1 && text.includes(".") && !text.endsWith("%");
  const share = isShare ? value : value / 100;
  return share <= 1 ? share : null;
}

/**
 * Resolve a `term fontsize` argument to a CSS size. Pure, so the contract test
 * can feed it hostile keys.
 * @param {string} text
 * @param {Record<string, any>} sizes
 * @returns {{ size: string } | { error: string }}
 */
export function resolveTerminalFontSize(text, sizes) {
  const named = own(sizes, text);
  if (typeof named === "string") return { size: named };
  const range = `Use ${sizes.minPx}px to ${sizes.maxPx}px.`;
  if (!/^\d+(\.\d+)?(px|em|rem)$/.test(text)) return { error: `'${text}' isn't a text size. ${range}` };
  const px = parseFloat(text) * (text.endsWith("px") ? 1 : 16);
  if (px < sizes.minPx || px > sizes.maxPx) return { error: `'${text}' is out of range. ${range}` };
  return { size: text };
}

/** A CSS length in px, near enough to judge whether it is too small. */
function toPx(/** @type {string} */ length, /** @type {number} */ along) {
  const value = parseFloat(length);
  if (length.endsWith("vw")) return (value * window.innerWidth) / 100;
  if (length.endsWith("vh")) return (value * window.innerHeight) / 100;
  if (length.endsWith("%")) return (value * along) / 100;
  return length.endsWith("em") ? value * 16 : value;
}

/** @returns {string | null} What is wrong with this window size, if anything. */
function windowError(/** @type {string} */ width, height = "") {
  const units = /^\d+(\.\d+)?(px|%|vw|vh|em|rem)$/;
  if (!units.test(width) || !units.test(height)) return "A window size is a width and a height, in px, %, vw or vh.";
  const tooSmall =
    toPx(width, window.innerWidth) < MIN_WINDOW.width ||
    toPx(height, window.innerHeight) < MIN_WINDOW.height;
  return tooSmall ? `Too small to use. The least is ${MIN_WINDOW.width}px by ${MIN_WINDOW.height}px.` : null;
}

/** The opacity the visitor asked for (kept as 0 to 1), or the default. */
export function chosenOpacity({ config }) {
  const saved = parseFloat(load("opacity") ?? "");
  return saved >= 0 && saved <= 1 ? saved : config.terminal.initialOpacity;
}

/** The look of the last visit, if it still fits this screen. */
export function restoreTerm({ config, terminalController }) {
  terminalController.setTerminalOpacity(chosenOpacity({ config }));
  const text = resolveTerminalFontSize(load("fontsize") ?? "", config.terminal.fontSizes);
  if ("size" in text) terminalController.setTerminalFontSize(text.size);
  const [width, height] = (load("window") ?? "").split(" ");
  if (!windowError(width, height)) terminalController.setTerminalSize(width, height);
}

const percent = (/** @type {number} */ share) => Math.round(share * 100);

/** Each part takes the words typed after it and returns what to print. */
const PARTS = {
  opacity([typed], { config, terminalController }) {
    const { initialOpacity } = config.terminal;
    if (!typed) {
      const now = percent(terminalController.getTerminalOpacity());
      const items = [30, percent(initialOpacity), 80, 100].map((n) => ({
        command: `term opacity ${n}`,
        label: `${n}%`,
        current: n === now,
      }));
      return title("Terminal opacity") + choices(items) + "<div>Any number from 0 to 100 works.</div>";
    }
    const share = typed === "reset" ? initialOpacity : parseOpacity(typed);
    if (share === null) return problem(`'${typed}' isn't an opacity.`, `Use 0 to 100, like ${runLink("term opacity 80")}.`);
    terminalController.setTerminalOpacity(share);
    save("opacity", typed === "reset" ? null : share);
    return done(`Opacity: ${percent(share)}%.`);
  },

  fontsize([typed], { config, terminalController }) {
    const sizes = config.terminal.fontSizes;
    if (!typed) {
      const now = terminalController.getTerminalFontSize() || sizes.default;
      const items = ["small", "default", "large"].map((name) => ({
        command: `term fontsize ${name}`,
        label: name,
        note: sizes[name],
        current: sizes[name] === now,
      }));
      return title("Text size") + choices(items) + `<div>Any size from ${sizes.minPx}px to ${sizes.maxPx}px works.</div>`;
    }
    if (typed === "default" || typed === "reset") {
      terminalController.setTerminalFontSize("");
      save("fontsize", null);
      return done(`Text size: ${sizes.default}.`);
    }
    const result = resolveTerminalFontSize(typed, sizes);
    if ("error" in result) return problem(result.error, `Like ${runLink("term fontsize large")}.`);
    terminalController.setTerminalFontSize(result.size);
    save("fontsize", result.size);
    return done(`Text size: ${result.size}.`);
  },

  size([width, height], { terminalController }) {
    if (!width) {
      return (
        title("Window size") +
        choices([
          { command: "term size 75vw 70vh", label: "medium", note: "75vw 70vh" },
          { command: "term size 90vw 85vh", label: "large", note: "90vw 85vh" },
          { command: "term size reset", label: "reset", note: "the size it came with" },
        ])
      );
    }
    if (width === "reset") {
      terminalController.setTerminalSize("", "");
      save("window", null);
      return done("Window size: back to the default.");
    }
    const error = windowError(width, height);
    if (error) return problem(error, `Like ${runLink("term size 75vw 70vh")}.`);
    terminalController.setTerminalSize(width, height);
    save("window", `${width} ${height}`);
    return done(`Window size: ${width} × ${height}.`);
  },
};

/** Tab completion offers these too. */
export const TERM_SUBCOMMANDS = Object.keys(PARTS);

function overview({ config, terminalController }) {
  const { width, height } = terminalController.getTerminalSize();
  return (
    title("The terminal now") +
    choices([
      { command: "term opacity", label: "opacity", note: `${percent(terminalController.getTerminalOpacity())}%` },
      { command: "term fontsize", label: "fontsize", note: terminalController.getTerminalFontSize() || config.terminal.fontSizes.default },
      { command: "term size", label: "size", note: width ? `${width} × ${height}` : "default" },
    ])
  );
}

export default function termCommand(args, context) {
  const { appendToTerminal } = context;
  const [part, ...typed] = args.map((a) => a.toLowerCase());
  if (part === undefined) return appendToTerminal(overview(context));

  const change = own(PARTS, part);
  if (change) return appendToTerminal(change(typed, context));

  const close = closestName(part, TERM_SUBCOMMANDS);
  appendToTerminal(
    problem(
      `The terminal has no '${part}'.`,
      close ? `Did you mean ${runLink(`term ${close}`)}?` : `See what it has: ${runLink("term")}`,
    ),
  );
}

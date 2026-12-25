// @ts-check
/**
 * @file matrix/js/commands/man.js
 * One command's manual page, from manPages.json. `help <command>` shows it.
 */

import { closestName } from "../closest.js";
import { choices, problem, runLink } from "../print.js";
import { escapeHtml, own } from "../utils.js";
import { ALIASES, HIDDEN_COMMANDS } from "./0_index.js";

/**
 * Man page names safe to advertise: hidden eggs (decode, sudo) keep their
 * pages for `help decode` typed in full, but never appear in lists,
 * suggestions or completion.
 * @param {object | null | undefined} manPages
 * @returns {string[]} Sorted page names.
 */
export function listedManPages(manPages) {
  return Object.keys(manPages || {})
    .filter((key) => !HIDDEN_COMMANDS.has(key))
    .sort();
}

/** "theme amber   - Switches to amber." is a command to tap, and its note. */
function example(/** @type {string} */ line) {
  const [, command, note] = /^(.+?)\s+- (.+)$/.exec(line) ?? [null, line, ""];
  return { command, note };
}

const SECTIONS = ["name", "synopsis", "description", "arguments", "examples", "notes"];

/** @param {string} name @param {any} context */
export function showManual(name, { appendToTerminal, manPages }) {
  const page = own(manPages, own(ALIASES, name) ?? name);
  if (!page) {
    const close = closestName(name, listedManPages(manPages));
    appendToTerminal(
      problem(
        `There is no command called '${name}'.`,
        close ? `Did you mean ${runLink(`help ${close}`)}?` : `Try ${runLink("help")}.`,
      ),
    );
    return;
  }

  const sections = SECTIONS.filter((key) => page[key]).map((key) => {
    const body =
      key === "examples"
        ? choices(page.examples.map(example))
        : escapeHtml(page[key]);
    return (
      `<div class="output-manpage-header" data-section="${key}">${key}</div>` +
      `<div class="output-manpage-section-body">${body}</div>`
    );
  });
  appendToTerminal(`<div class="output-manpage-wrapper">${sections.join("")}</div>`);
}

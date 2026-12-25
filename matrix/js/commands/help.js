/**
 * @file matrix/js/commands/help.js
 * `help` lists the commands; `help <command>` shows one command's manual.
 */

import { choices, runLink, title } from "../print.js";
import { showManual } from "./man.js";

export default function helpCommand(args, context) {
  if (args.length) return showManual(args[0].toLowerCase(), context);

  const groups = context.config.help.groups.map(
    (group) => title(group.title) + choices(group.commands),
  );
  context.appendToTerminal(
    `<div class="help">${groups.join("")}</div>` +
      `<div class="output-text-small">More about one: ${runLink("help rain")}</div>`,
  );
}

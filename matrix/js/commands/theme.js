/**
 * @file matrix/js/commands/theme.js
 * `theme` lists the colour themes; `theme <name>` switches to one.
 */

import { closestName } from "../closest.js";
import { choices, done, problem, runLink, title } from "../print.js";
import { save } from "../settings.js";

export default function themeCommand(args, context) {
  const { appendToTerminal, terminalController, rainEngine, config, getCurrentTheme } = context;
  const names = Object.keys(config.themes).sort();
  const wanted = args[0]?.toLowerCase();

  if (!wanted) {
    const items = names.map((name) => ({
      command: `theme ${name}`,
      label: name,
      current: name === getCurrentTheme(),
    }));
    appendToTerminal(title("Themes") + choices(items));
    return;
  }

  if (!terminalController.applyTheme(wanted)) {
    const close = closestName(wanted, names);
    appendToTerminal(
      problem(
        `There is no theme called '${wanted}'.`,
        close ? `Did you mean ${runLink(`theme ${close}`)}?` : `See them all: ${runLink("theme")}`,
      ),
    );
    return;
  }

  rainEngine?.refreshColors();
  // A brief brightness swell so the theme change reads as a mood shift.
  rainEngine?.pulse({ glow: "#ffffff" }, 850);
  save("theme", wanted);
  appendToTerminal(done(`Theme: ${wanted}.`));
}

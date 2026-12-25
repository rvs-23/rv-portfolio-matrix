/**
 * @file matrix/js/commands/reset.js
 * Forgets everything the visitor chose, and puts the defaults back.
 */

import { setCrtMode } from "../controller/shortcuts.js";
import { clearEggs } from "../eggs.js";
import { done } from "../print.js";
import { forgetAll } from "../settings.js";

export default function resetCommand(_args, context) {
  const { appendToTerminal, terminalController, rainEngine } = context;

  forgetAll();
  clearEggs();
  terminalController.applyTheme("green");
  terminalController.resetTerminalAppearance();
  setCrtMode(false);
  rainEngine?.sound.stop();
  rainEngine?.resetToDefaults(); // reads the theme's colours, so it comes after

  appendToTerminal(done("Everything is back to the defaults."));
}

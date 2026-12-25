/**
 * @file matrix/js/commands/hide.js
 * Hides the terminal, so only the rain is left. The icon below brings it back.
 */

export default function hideCommand(_args, { terminalController }) {
  terminalController.toggleTerminalVisibility();
}

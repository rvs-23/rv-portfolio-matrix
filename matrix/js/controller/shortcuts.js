/**
 * @file shortcuts.js
 * Manages global keyboard shortcuts like Konami code and terminal toggle.
 */
import { toggleTerminalVisibility } from "./terminalController.js";
import { recordEgg } from "../eggs.js";

let konamiCodeSequence = [];
// The last keys pressed, so a stray extra ↑ doesn't spoil the code.
let recentKeys = [];
// What was on the input line before the ↑ that began it.
let beforeArrows = "";
let crtModeActive = false;
let commandInputElement;
let onCrtToggleFeedback = (_isActive) => {};

export function initializeShortcuts(config, onCrtToggleCb) {
  // Ensure config and config.terminalConfig exist before accessing properties
  konamiCodeSequence = config?.config?.terminal?.konamiCodeSequence || [];
  commandInputElement = document.getElementById("command-input");
  onCrtToggleFeedback = onCrtToggleCb;
  document.addEventListener("keydown", globalKeydownHandler);
  // Capture: before the input's own handler recalls history on ↑.
  document.addEventListener("keydown", konamiKeydownHandler, true);
}

/** Set CRT mode silently (no terminal feedback) — used by `reset`. */
export function setCrtMode(active) {
  crtModeActive = active;
  document.body.classList.toggle("crt-mode", crtModeActive);
}

function toggleCrtMode(activate) {
  setCrtMode(typeof activate === "boolean" ? activate : !crtModeActive);
  if (typeof onCrtToggleFeedback === "function") {
    onCrtToggleFeedback(crtModeActive);
  }
}

function konamiKeydownHandler(e) {
  if (!konamiCodeSequence.length) return;
  const key = e.key.toLowerCase();
  if (key === "arrowup" && recentKeys[recentKeys.length - 1] !== key) {
    beforeArrows = commandInputElement?.value ?? "";
  }
  recentKeys.push(key);
  if (recentKeys.length > konamiCodeSequence.length) recentKeys.shift();
  if (!konamiCodeSequence.every((k, i) => k.toLowerCase() === recentKeys[i])) return;

  recentKeys = [];
  // Keeps the last "a" out of the input; the "b" and any recalled history go too.
  e.preventDefault();
  if (commandInputElement) commandInputElement.value = beforeArrows;
  toggleCrtMode();
  recordEgg("konami");
}

function globalKeydownHandler(e) {
  const key = e.key;

  // Terminal Toggle Shortcut (Ctrl + \) - should take precedence or be handled carefully
  if (e.ctrlKey && (key === "\\" || key === "|")) {
    e.preventDefault();
    toggleTerminalVisibility();
    return; // Stop further processing if this shortcut is handled
  }

  // If input has focus or it's a link, allow normal typing and actions (like Enter on a link)
  // This check should come AFTER specific shortcuts like Ctrl+\ so they are not blocked.
  if (
    document.activeElement === commandInputElement ||
    document.activeElement.tagName === "A"
  ) {
    if (key === "Escape" && document.activeElement === commandInputElement) {
      commandInputElement.blur(); // Allow Esc to blur input
    }
    return;
  }

  // If we reach here, focus is not on input or a link,
  // and it wasn't Ctrl+\.
  // If any other global shortcuts were to be added, they'd go here.
}

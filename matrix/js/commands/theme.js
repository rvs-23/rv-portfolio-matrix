/**
 * @file matrix/js/commands/theme.js
 * Handles the 'theme' command to change the terminal's visual theme.
 */

export default function themeCommand(args, context) {
  const { appendToTerminal, terminalController, rainEngine } = context;
  const themeNameInput = args[0] ? args[0].toLowerCase() : null;

  // This function correctly changes the theme class on the body
  const themeApplied = terminalController.applyTheme(themeNameInput);

  if (themeApplied) {
    if (rainEngine && typeof rainEngine.refreshColors === "function") {
      rainEngine.refreshColors();
      // A brief brightness swell so the theme change reads as a mood shift.
      rainEngine.pulse?.({ glow: "#ffffff" }, 850);
    } else {
      appendToTerminal(
        "<div class='output-warning'>Rain engine not available to apply theme colors.</div>",
        "output-warning-wrapper",
      );
    }
    try { localStorage.setItem("rv_theme", themeNameInput); } catch { /* storage unavailable */ }
  }
}

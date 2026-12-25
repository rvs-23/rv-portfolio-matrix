// @ts-check
/**
 * @file themeColors.js
 * The current theme's colours, read from the stylesheet. The rain is drawn on a
 * canvas, so it has to be told what the CSS already knows.
 */

export function getCurrentThemeColors() {
  const styles = getComputedStyle(document.body);
  const read = (/** @type {string} */ name) => styles.getPropertyValue(name).trim();
  return {
    primary: read("--primary-color") || "#0F0",
    secondary: read("--secondary-color") || "#00FFFF",
    glow: read("--matrix-rain-glow-color") || "#9FFF9F",
    background: read("--background-color") || "#000",
  };
}

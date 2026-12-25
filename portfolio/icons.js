/**
 * @file portfolio/icons.js
 * Icons, inlined from content/icons so they take the colour of the text.
 */

import { readFileSync } from "node:fs";
import { join } from "node:path";

/** Skills that have a recognisable mark. The rest are only listed in words. */
export const SKILL_ICONS = {
  "Palantir Foundry": "palantir",
  "Palantir AIP": "palantir",
  Python: "python",
  TypeScript: "typescript",
  JavaScript: "javascript",
  PySpark: "apachespark",
  Pandas: "pandas",
  "scikit-learn": "scikitlearn",
  Streamlit: "streamlit",
  pytest: "pytest",
  Flask: "flask",
  OpenCV: "opencv",
  Typst: "typst",
  Vite: "vite",
  CSS: "css",
};

/** An icon as inline SVG. Decorative: the words beside it carry the meaning. */
export function iconSvg(iconsDir, name) {
  return readFileSync(join(iconsDir, `${name}.svg`), "utf8")
    .trim()
    .replace("<svg", '<svg class="icon" aria-hidden="true" focusable="false"');
}

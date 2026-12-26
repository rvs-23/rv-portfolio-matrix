/**
 * @file matrix/js/commands/skilltree.js
 * Handles the 'skilltree' command for interactively exploring skills.
 */

import { escapeHtml } from "../utils.js";

export default function skillTreeCommand(args, context) {
  const { appendToTerminal, skillsData, renderTree } = context;

  if (!skillsData?.children?.length) {
    appendToTerminal(
      "<div class='output-error'>Skills data not loaded. Please check 'public/config/content/skills.json'.</div>",
      "output-error-wrapper",
    );
    return;
  }

  const pathArg = args.join(" ").trim();
  let targetNode = skillsData; // Start with the root of the loaded skills data
  let displayPath = skillsData.name || "Skills Root"; // Use the name from JSON if available

  if (pathArg) {
    const pathParts = pathArg
      .toLowerCase()
      .split(">")
      .map((p) => p.trim())
      .filter((p) => p);
    let currentNode = skillsData;
    let currentPathForDisplayArray = [];
    let pathFound = true;

    for (const part of pathParts) {
      if (!part) continue;
      let foundNodeInChildren = null;
      if (currentNode.children) {
        foundNodeInChildren = currentNode.children.find((child) => {
          const nameMatch = child.name && child.name.toLowerCase() === part;
          const aliasMatch =
            child.aliases &&
            Array.isArray(child.aliases) &&
            child.aliases.map((a) => String(a).toLowerCase()).includes(part);
          return nameMatch || aliasMatch;
        });
      }
      if (foundNodeInChildren) {
        currentNode = foundNodeInChildren;
        currentPathForDisplayArray.push(currentNode.name);
      } else {
        const errorPathTrail =
          currentPathForDisplayArray.length > 0
            ? currentPathForDisplayArray.join(" > ") + " > "
            : "";
        appendToTerminal(
          `<div class='output-error'>Path segment not found: "${escapeHtml(part)}" in "${escapeHtml(errorPathTrail)}${escapeHtml(part)}"</div>`,
          "output-error-wrapper",
        );
        appendToTerminal(
          `<div>Hint: Check available aliases or names. Current skill root: '${skillsData.name || "Skills"}'.</div>`,
          "output-text-wrapper",
        );
        pathFound = false;
        break;
      }
    }
    if (pathFound) {
      targetNode = currentNode;
      displayPath =
        (skillsData.name || "Skills Root") +
        (currentPathForDisplayArray.length > 0
          ? " > " + currentPathForDisplayArray.join(" > ")
          : "");
    } else {
      return; // Exit if path not found
    }
  }

  const titleHtml = `<div class="output-section-title section-title-plain"><i class="fas fa-sitemap"></i> Skill Pathway: ${escapeHtml(displayPath)}</div>`;
  const rows = [];
  if (targetNode.children?.length) {
    targetNode.children.forEach((child, i, all) => renderTree(child, "  ", i === all.length - 1, rows));
  } else {
    rows.push("    └── (End of this skill branch or no further sub-skills listed.)");
  }

  appendToTerminal(titleHtml + rows.join("<br/>"), "output-skilltree-wrapper");

  if (!pathArg) {
    appendToTerminal(
      "<div>Hint: Navigate deeper using names or aliases (e.g., `skilltree se`, `skilltree ai > genai`).</div>",
      "output-text-wrapper",
    );
  }
}

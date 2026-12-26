/**
 * @file main.js
 * Main entry point for the Matrix Terminal Portfolio application.
 */

import { loadAllData } from "./controller/dataLoader.js";
import {
  initializeLoaderScreen,
  hideLoadingScreen,
} from "./controller/loaderScreen.js";

import RainEngine from "./rain/engine.js";

import * as terminalController from "./controller/terminalController.js";
import {
  initializeShortcuts,
  isCrtModeActive,
} from "./controller/shortcuts.js";

import { getAllCommands } from "./commands/0_index.js";
import { restoreRain, whyStill } from "./commands/rain.js";
import { chosenOpacity, restoreTerm } from "./commands/term.js";
import { load, save } from "./settings.js";
import { renderTree } from "./utils.js";
import { sentientRainPhrases } from "./config/index.js";
import { cleanLegacyUrl } from "./legacyLinks.js";

// Retired recruiter-mode links land on a plain terminal visit.
const legacyTarget = cleanLegacyUrl(window.location.href);
if (legacyTarget) window.history.replaceState(null, "", legacyTarget);

function initTitleBarDots(tc, config) {
  const dots = document.querySelectorAll(".terminal-dot");
  if (dots.length < 3) return;

  // Red dot: hide terminal
  dots[0].addEventListener("click", (e) => {
    e.stopPropagation();
    tc.toggleTerminalVisibility();
  });

  // Yellow dot: see-through, and back. Read from the live opacity, not a
  // local flag, so `reset` and `term opacity` can't put it out of step.
  const DIM_OPACITY = 0.3;
  const isDim = (opacity) => Math.abs(opacity - DIM_OPACITY) < 0.005;
  dots[1].addEventListener("click", (e) => {
    e.stopPropagation();
    const chosen = chosenOpacity({ config });
    const solid = isDim(chosen) ? config.terminal.initialOpacity : chosen;
    tc.setTerminalOpacity(isDim(tc.getTerminalOpacity()) ? solid : DIM_OPACITY);
  });

  // Green dot: reset terminal size to defaults
  dots[2].addEventListener("click", (e) => {
    e.stopPropagation();
    tc.setTerminalSize("", "");
    save("window", null);
  });
}

function hydrateNavLinks(userConfig) {
  if (!userConfig) return;
  const navCvLink = document.getElementById("nav-cv-link");
  const navMediumLink = document.getElementById("nav-medium-link");
  const linkedinLinkEl = document.getElementById("nav-linkedin-link");
  const githubLinkEl = document.getElementById("nav-github-link");
  const emailLinkEl = document.getElementById("nav-email-link");

  if (navCvLink && userConfig.cvLink) navCvLink.href = userConfig.cvLink;
  if (navMediumLink) {
    if (userConfig.medium) {
      navMediumLink.href = `https://medium.com/@${userConfig.medium}`;
      navMediumLink.classList.remove("nav-icon--hidden");
    } else {
      navMediumLink.classList.add("nav-icon--hidden");
    }
  }
  if (linkedinLinkEl && userConfig.linkedin)
    linkedinLinkEl.href = `https://www.linkedin.com/in/${userConfig.linkedin}`;
  if (githubLinkEl && userConfig.github)
    githubLinkEl.href = `https://github.com/${userConfig.github}`;
  if (emailLinkEl && userConfig.email)
    emailLinkEl.href = `mailto:${userConfig.email}`;
}

document.addEventListener("DOMContentLoaded", async () => {
  const allData = await loadAllData();
  initializeLoaderScreen(allData.config.loader);

  // The theme first: the rain reads its colours when it starts.
  terminalController.applyTheme(load("theme") ?? "");

  // Rain is non-essential: if rain.json failed to load, disable it and keep
  // the terminal fully usable instead of crashing the whole app on the loader.
  let rainEngine = null;
  try {
    rainEngine = new RainEngine(
      allData.rainConfig,
      allData.config.fonts,
      sentientRainPhrases,
    );
  } catch (err) {
    console.error("Rain engine disabled:", err.message);
  }

  if (rainEngine) restoreRain(rainEngine);

  const registeredCommands = getAllCommands();
  const commandContext = {
    config: allData.config,
    userConfig: allData.config.user,
    skillsData: allData.skillsData,
    hobbiesData: allData.hobbiesData,
    manPages: allData.manPages,
    appendToTerminal: terminalController.appendToTerminal,
    terminalController: terminalController,
    rainEngine: rainEngine,
    renderTree: renderTree,
    mainContentContainer: document.getElementById("contentContainer"),
    isCrtActive: isCrtModeActive,
    getCurrentTheme: terminalController.getCurrentThemeName,
    paper: allData.paperIndex,
    commandNames: Object.keys(registeredCommands),
  };

  terminalController.initializeTerminalController(
    allData,
    registeredCommands,
    () => commandContext,
  );
  restoreTerm(commandContext);

  initializeShortcuts(allData, (isCrtActive) => {
    terminalController.appendToTerminal(
      `<div class="output-success">Analog Channel Override: CRT Mode ${
        isCrtActive ? "Engaged" : "Disengaged"
      }.</div>`,
    );
  });

  function revealApp() {
    terminalController.focusInput();

    // Now that the loader has faded and the terminal is visible, play the
    // decode-on-load tagline (no-op if reduced motion / already played).
    terminalController.playWelcomeDecode();

    // Deep link: ?cmd=<name> runs one command on load. Allowlisted to
    // registered, arg-less, [a-z]-only names — so a shared URL can never
    // inject markup or run anything but a known command. Nor can it wipe
    // someone's settings or hide the terminal.
    const deepLinkCmd = (
      new URLSearchParams(window.location.search).get("cmd") || ""
    )
      .toLowerCase()
      .replace(/[^a-z]/g, "");
    const notByLink = ["reset", "hide", "toggleterm"];
    if (Object.hasOwn(registeredCommands, deepLinkCmd) && !notByLink.includes(deepLinkCmd)) {
      setTimeout(() => terminalController.runCommand(deepLinkCmd), 500);
    }
  }

  hydrateNavLinks(allData.config.user);

  // Mobile-friendly terminal toggle via nav icon
  const navToggleTerm = document.getElementById("nav-toggle-term");
  if (navToggleTerm) {
    navToggleTerm.addEventListener("click", (e) => {
      e.preventDefault();
      terminalController.toggleTerminalVisibility();
    });
  }

  // Title bar dot actions: close, minimize opacity, maximize size
  initTitleBarDots(terminalController, allData.config);

  // The rain starts behind the loader, already mid-stream, so the fade reveals
  // rain that is falling. It is non-essential: whatever goes wrong with it, the
  // terminal still opens, and says so.
  const rainStarted = rainEngine ? (await rainEngine.start()) !== false : true;
  hideLoadingScreen();
  const still = rainEngine && rainStarted ? whyStill(rainEngine) : "";
  if (still) terminalController.appendToTerminal(still);
  revealApp();
  if (!rainStarted) {
    terminalController.appendToTerminal(
      '<div class="output-error">The rain failed to start. The terminal still works.</div>',
    );
  }
});

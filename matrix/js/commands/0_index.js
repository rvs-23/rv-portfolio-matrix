/**
 * @file matrix/js/commands/0_index.js
 * Central registration point for all terminal commands.
 * Imports individual command modules and aggregates them.
 */

import aboutCommand from "./about.js";
import askCommand from "./ask.js";
import bluepillCommand from "./bluepill.js";
import clearCommand from "./clear.js";
import contactCommand from "./contact.js";
import dateCommand from "./date.js";
import decodeCommand from "./decode.js";
import downloadCvCommand from "./download.js";
import eeCommand from "./ee.js";
import helpCommand from "./help.js";
import hobbiesCommand from "./hobbies.js";
import manCommand from "./man.js";
import nospoonCommand from "./nospoon.js";
import notesCommand from "./notes.js";
import rainCommand from "./rain.js";
import redpillCommand from "./redpill.js";
import resetCommand from "./reset.js";
import wallpaperCommand from "./wallpaper.js";
import searchCommand from "./search.js";
import skillsCommand from "./skills.js";
import skillTreeCommand from "./skilltree.js";
import sudoCommand from "./sudo.js";
import termCommand from "./term.js";
import themeCommand from "./theme.js";
import toggleTermCommand from "./toggleterm.js";
import wakeCommand from "./wake.js";
import whoamiCommand from "./whoami.js";

/**
 * Commands that exist but must stay discoverable only by lore: excluded from
 * tab-completion and "Did you mean…?" so the easter eggs aren't spoiled.
 */
export const HIDDEN_COMMANDS = new Set([
  "ee",
  "decode",
  "sudo",
  "wake",
  "redpill",
  "bluepill",
  "nospoon",
]);

/**
 * Assembles all command functions into a single object.
 * @returns {object} An object mapping command names to their functions.
 */
export function getAllCommands() {
  return {
    // Portfolio
    whoami: whoamiCommand,
    skills: skillsCommand,
    skilltree: skillTreeCommand,
    hobbies: hobbiesCommand,
    contact: contactCommand,
    about: aboutCommand,
    notes: notesCommand,

    // Utility
    help: helpCommand,
    man: manCommand,
    clear: clearCommand,
    search: searchCommand,
    ask: askCommand,
    date: dateCommand,
    download: downloadCvCommand,
    wallpaper: wallpaperCommand,
    screenshot: wallpaperCommand,
    reset: resetCommand,

    // Customization
    theme: themeCommand,
    rain: rainCommand,
    term: termCommand,
    toggleterm: toggleTermCommand,

    // Easter eggs (hidden from help)
    ee: eeCommand,
    decode: decodeCommand,
    sudo: sudoCommand,
    wake: wakeCommand,
    redpill: redpillCommand,
    bluepill: bluepillCommand,
    nospoon: nospoonCommand,
  };
}

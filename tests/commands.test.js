/** What the terminal's commands print and change, without a browser. */

import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { closestName } from "../matrix/js/closest.js";
import askCommand, { findInTrees } from "../matrix/js/commands/ask.js";
import { getAllCommands } from "../matrix/js/commands/0_index.js";
import rainCommand, { restoreRain, whyStill } from "../matrix/js/commands/rain.js";
import termCommand, { chosenOpacity, restoreTerm } from "../matrix/js/commands/term.js";
import themeCommand from "../matrix/js/commands/theme.js";
import * as config from "../matrix/js/config/index.js";
import { forgetAll, load, save } from "../matrix/js/settings.js";

const json = (path) => JSON.parse(readFileSync(new URL(`../public/config/${path}`, import.meta.url), "utf8"));
const rainJson = json("rain.json");
const skillsData = json("content/skills.json");
const hobbiesData = json("content/hobbies.json");

const store = new Map();
beforeEach(() => {
  store.clear();
  vi.stubGlobal("localStorage", {
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => store.set(key, value),
    removeItem: (key) => store.delete(key),
  });
  vi.stubGlobal("window", { innerWidth: 1000, innerHeight: 800 });
});

/** The parts of the engine the commands touch. */
function fakeRain() {
  return {
    presets: rainJson.presets,
    fontSets: rainJson.fontSets,
    activePresetName: "default",
    activeFontSet: "classic",
    activeConfig: { ...rainJson.defaultConfig },
    torch: false,
    calm: false,
    motion: null,
    get falling() { return this.motion ?? !this.calm; },
    setMotion(on) { this.motion = on; },
    extras: new Set(),
    setExtra(name, on) { this.extras[on ? "add" : "delete"](name); },
    sound: {
      on: false,
      play() { this.on = true; },
      stop() { this.on = false; },
    },
    get presetConfig() {
      return this.presets[this.activePresetName].config ?? rainJson.defaultConfig;
    },
    applyPreset(name) {
      this.activePresetName = name;
      this.activeConfig = { ...this.presetConfig };
    },
    resetToDefaults() {
      this.applyPreset("default");
      this.activeFontSet = "classic";
      this.torch = false;
      this.extras.clear();
      this.motion = null;
    },
    setFontSet(name) { this.activeFontSet = name; },
    setTorch(on) { this.torch = on; },
    setTorchRadius(px) { this.torchRadius = px; },
    updateParameter(key, value) { this.activeConfig[key] = value; },
    start: async () => true,
  };
}

/** On a device that asks for less motion. */
const calmRain = () => Object.assign(fakeRain(), { calm: true });

function run(command, line, extra = {}) {
  const out = [];
  command(line ? line.split(" ") : [], { appendToTerminal: (html) => out.push(html), config, ...extra });
  return out.join("\n");
}

describe("rain", () => {
  it("lists without an error, and marks the one in use", () => {
    const rainEngine = fakeRain();
    for (const line of ["", "preset", "font", "size", "gravity", "glyphspeed"]) {
      expect(run(rainCommand, line, { rainEngine }), line).not.toMatch(/output-error/);
    }
    expect(run(rainCommand, "font", { rainEngine })).toMatch(/data-run="rain font classic" aria-current/);
  });

  it("refuses loose input and changes nothing", () => {
    const rainEngine = fakeRain();
    const before = JSON.stringify(rainEngine);
    for (const line of ["torch banana", "torch 20", "size 20abc", "size 7", "size 41", "glyphspeed 0", "glyphspeed 3x", "gravity mars", "sound loud", "sound constructor", "ripple loud", "focus constructor", "nonsense"]) {
      expect(run(rainCommand, line, { rainEngine }), line).toMatch(/output-error/);
    }
    expect(JSON.stringify(rainEngine)).toBe(before);
    expect(rainEngine.extras.size).toBe(0);
    expect(store.size).toBe(0);
  });

  it("is silent until asked, and after a reset", () => {
    const rainEngine = fakeRain();
    run(rainCommand, "preset storm", { rainEngine });
    expect(rainEngine.sound.on).toBe(false);
    run(rainCommand, "sound", { rainEngine });
    expect(rainEngine.sound.on).toBe(true);
    run(rainCommand, "sound", { rainEngine });
    expect(rainEngine.sound.on).toBe(false);
    const kept = JSON.stringify([...store]);
    run(rainCommand, "sound on", { rainEngine });
    expect(JSON.stringify([...store]), "sound is never kept for the next visit").toBe(kept);
    run(rainCommand, "reset", { rainEngine });
    expect(rainEngine.sound.on).toBe(false);
    expect(run(rainCommand, "sound", { rainEngine: calmRain() })).toMatch(/output-error/);
  });

  it("has every extra off until asked, and keeps the ones turned on", () => {
    const rainEngine = fakeRain();
    run(rainCommand, "preset storm", { rainEngine });
    expect(run(rainCommand, "", { rainEngine })).not.toMatch(/>on\. /);
    expect(load("extras")).toBeNull();

    for (const line of ["ripple", "themefall on", "focus", "focus"]) run(rainCommand, line, { rainEngine });
    const back = fakeRain();
    restoreRain(back);
    expect([...back.extras].sort()).toEqual(["ripple", "themefall"]);

    run(rainCommand, "reset", { rainEngine });
    expect(rainEngine.extras.size).toBe(0);
    expect(load("extras")).toBeNull();
  });

  it("says why an extra can't be seen when the rain stands still", () => {
    const rainEngine = calmRain();
    for (const name of ["themefall", "focus", "ripple"]) {
      expect(run(rainCommand, name, { rainEngine }), name).toMatch(/standing still/);
      expect(run(rainCommand, `${name} off`, { rainEngine }), name).not.toMatch(/output-error/);
    }
  });

  it("stands still when the device asks, says why, and starts when told", () => {
    const rainEngine = calmRain();
    expect(whyStill(fakeRain())).toBe("");
    expect(whyStill(rainEngine)).toMatch(/less motion.*data-run="rain motion on"/);
    expect(run(rainCommand, "ripple", { rainEngine })).toMatch(/data-run="rain motion on"/);

    run(rainCommand, "motion on", { rainEngine });
    expect(rainEngine.falling).toBe(true);
    expect(run(rainCommand, "ripple", { rainEngine })).not.toMatch(/output-error/);

    const back = calmRain();
    restoreRain(back);
    expect(back.falling).toBe(true);
    expect(whyStill(back)).toBe("");

    run(rainCommand, "reset", { rainEngine });
    expect(rainEngine.falling).toBe(false);
    expect(load("motion")).toBeNull();
  });

  it("can be held still by anyone, who is then not told why", () => {
    const rainEngine = fakeRain();
    run(rainCommand, "motion", { rainEngine });
    expect(rainEngine.falling).toBe(false);
    expect(load("motion")).toBe("off");
    expect(whyStill(rainEngine)).toBe("");
  });

  it("size reset goes back to the preset's own size", () => {
    const rainEngine = fakeRain();
    run(rainCommand, "preset comet", { rainEngine });
    run(rainCommand, "size 30", { rainEngine });
    expect(load("size")).toBe("30");
    run(rainCommand, "size reset", { rainEngine });
    expect(rainEngine.activeConfig.font).toBe(rainJson.presets.comet.config.font);
    expect(load("size")).toBeNull();
  });

  it("comes back as it was left", () => {
    const left = fakeRain();
    for (const line of ["preset storm", "font combined", "size 22"]) run(rainCommand, line, { rainEngine: left });
    const back = fakeRain();
    restoreRain(back);
    expect([back.activePresetName, back.activeFontSet, back.activeConfig.font]).toEqual(["storm", "combined", 22]);
  });

  it("ignores saved values that no longer make sense", () => {
    save("preset", "constructor");
    save("font", "gone");
    save("size", "999");
    const rainEngine = fakeRain();
    restoreRain(rainEngine);
    expect(rainEngine).toMatchObject({ activePresetName: "default", activeFontSet: "classic" });
    expect(rainEngine.activeConfig.font).toBe(rainJson.defaultConfig.font);
  });

  it("offers the preset when its name is typed alone", () => {
    expect(run(rainCommand, "storm", { rainEngine: fakeRain() })).toMatch(/data-run="rain preset storm"/);
  });
});

describe("term", () => {
  const fakeTerminal = () => {
    const now = { opacity: 0.55, fontsize: "", width: "", height: "" };
    return {
      now,
      getTerminalOpacity: () => now.opacity,
      setTerminalOpacity: (v) => { now.opacity = v; },
      getTerminalFontSize: () => now.fontsize,
      setTerminalFontSize: (v) => { now.fontsize = v; },
      getTerminalSize: () => now,
      setTerminalSize: (width, height) => Object.assign(now, { width, height }),
    };
  };

  it("reads 75, 75% and 0.75 as the same opacity, and refuses the rest", () => {
    for (const typed of ["75", "75%", "0.75"]) {
      const terminalController = fakeTerminal();
      run(termCommand, `opacity ${typed}`, { terminalController });
      expect(terminalController.now.opacity, typed).toBe(0.75);
    }
    for (const [typed, share] of [["1", 0.01], ["1.0", 1], ["0.5", 0.5], ["100", 1]]) {
      const terminalController = fakeTerminal();
      run(termCommand, `opacity ${typed}`, { terminalController });
      expect(terminalController.now.opacity, typed).toBe(share);
    }
    for (const line of ["opacity 101", "opacity 5x", "opacity -1", "fontsize 0em", "fontsize huge", "size 10px 400px", "size 60vw", "size 60 40", "nonsense"]) {
      const terminalController = fakeTerminal();
      expect(run(termCommand, line, { terminalController }), line).toMatch(/output-error/);
      expect(terminalController.now, line).toEqual(fakeTerminal().now);
    }
  });

  it("remembers the chosen opacity, for the yellow dot to go back to", () => {
    run(termCommand, "opacity 80", { terminalController: fakeTerminal() });
    expect(chosenOpacity({ config })).toBe(0.8);
  });

  it("comes back as it was left, unless it no longer fits", () => {
    const left = fakeTerminal();
    for (const line of ["opacity 80", "fontsize 14px", "size 60vw 50vh"]) run(termCommand, line, { terminalController: left });
    const back = fakeTerminal();
    restoreTerm({ config, terminalController: back });
    expect(back.now).toEqual({ opacity: 0.8, fontsize: "14px", width: "60vw", height: "50vh" });

    vi.stubGlobal("window", { innerWidth: 300, innerHeight: 600 });
    const phone = fakeTerminal();
    restoreTerm({ config, terminalController: phone });
    expect(phone.now.width).toBe("");
  });
});

describe("theme", () => {
  const context = { getCurrentTheme: () => "green", terminalController: { applyTheme: (n) => config.themes.includes(n) } };

  it("lists the themes, and points a typo at the right one", () => {
    const list = run(themeCommand, "", context);
    expect(list).not.toMatch(/output-error/);
    for (const name of config.themes) expect(list).toContain(`data-run="theme ${name}"`);
    expect(run(themeCommand, "ambr", context)).toMatch(/data-run="theme amber"/);
    expect(load("theme")).toBeNull();
  });
});

describe("settings", () => {
  it("forgetAll leaves nothing behind", () => {
    const names = ["theme", "preset", "font", "size", "extras", "motion", "opacity", "fontsize", "window"];
    for (const name of names) save(name, "x");
    expect(store.size).toBe(9);
    forgetAll();
    expect(store.size).toBe(0);
  });

  it("works when storage is blocked", () => {
    vi.stubGlobal("localStorage", { getItem() { throw new Error("blocked"); }, setItem() { throw new Error("blocked"); } });
    expect(() => save("theme", "amber")).not.toThrow();
    expect(load("theme")).toBeNull();
  });
});

describe("ask", () => {
  const ask = (line) => {
    const ran = [];
    const html = run(askCommand, line, {
      skillsData,
      hobbiesData,
      commandNames: Object.keys(getAllCommands()),
      terminalController: { runCommand: (command) => ran.push(command) },
    });
    return ran[0] ?? html;
  };

  it("sends plain questions to a command", () => {
    expect(ask("what have you built")).toBe("about");
    expect(ask("projects")).toBe("about");
    expect(ask("email")).toBe("contact");
    expect(ask("how do I reach you")).toBe("contact");
    expect(ask("work experience")).toBe("about");
    expect(ask("tell me about your projects")).toBe("about");
    expect(ask("tell me about your skills")).toBe("skills");
    expect(ask("tell me about python")).toMatch(/Python/);
    for (const line of ["tell me about yourself", "tell me about you", "who are you"]) expect(ask(line), line).toBe("whoami");
  });

  it("finds a skill or hobby by every word of its name", () => {
    expect(ask("do you know python")).toMatch(/Python.*skill, in Languages/);
    expect(ask("machine learning")).toMatch(/Machine Learning/);
    expect(ask("machine learning")).not.toMatch(/Online Course/);
    expect(ask("guitar")).toMatch(/data-run="hobbies"/);
  });

  it("every skill it points to can be opened", () => {
    const { skilltree } = getAllCommands();
    for (const word of ["python", "numpy", "learning", "docker", "git", "stanford"]) {
      for (const { command } of findInTrees(word, { skillsData })) {
        const out = run(skilltree, command.replace(/^skilltree ?/, ""), { skillsData, renderTree: (n, _p, _l, lines) => lines.push(n.name) });
        expect(out, command).not.toMatch(/output-error/);
      }
    }
  });

  it("corrects a typo and keeps the rest of the line", () => {
    expect(ask("thme amber")).toMatch(/data-run="theme amber"/);
    expect(ask("rian")).toMatch(/data-run="rain"/);
    expect(ask("can you fly")).not.toMatch(/Did you mean/);
  });

  it("one tap on a suggestion never resets everything", () => {
    for (const typo of ["rset", "reste", "resett now"]) {
      expect(ask(typo), typo).toMatch(/data-run="help reset"/);
    }
  });

  it("never suggests a secret or an older name", () => {
    for (const typo of ["wak", "redpil", "decod", "nospon", "serch", "toggletrm", "screnshot"]) {
      expect(ask(typo), typo).not.toMatch(/data-run="(wake|redpill|decode|nospoon|search|toggleterm|screenshot)"/);
    }
  });

  it("escapes what was typed", () => {
    expect(ask("<img src=x>")).not.toContain("<img");
  });
});

describe("closestName", () => {
  it("prefers the start of a word, then the fewest slips", () => {
    const names = ["help", "hide", "hobbies", "rain", "theme", "term"];
    expect(closestName("hob", names)).toBe("hobbies");
    expect(closestName("tehme", names)).toBe("theme");
    expect(closestName("xylophone", names)).toBeNull();
    expect(closestName("rain", [])).toBeNull();
  });
});

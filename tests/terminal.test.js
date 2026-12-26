/** The terminal's scenes, keys, history and output, on a stand-in page. */

import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import bluepill from "../matrix/js/commands/bluepill.js";
import { getAllCommands } from "../matrix/js/commands/0_index.js";
import nospoon from "../matrix/js/commands/nospoon.js";
import redpill from "../matrix/js/commands/redpill.js";
import wake from "../matrix/js/commands/wake.js";
import * as config from "../matrix/js/config/index.js";
import { initializeShortcuts } from "../matrix/js/controller/shortcuts.js";
import * as terminal from "../matrix/js/controller/terminalController.js";
import { decodeReveal } from "../matrix/js/effects/decode.js";

/** An element with only what the terminal touches. */
function element() {
  const listeners = {};
  const classes = new Set();
  const attributes = {};
  let text = "";
  const el = {
    children: [],
    attributes,
    value: "",
    disabled: false,
    style: { setProperty() {} },
    classList: {
      add: (...names) => names.forEach((n) => classes.add(n)),
      remove: (...names) => names.forEach((n) => classes.delete(n)),
      toggle: (n, on) => (on ? classes.add(n) : classes.delete(n)),
      contains: (n) => classes.has(n),
      [Symbol.iterator]: () => classes.values(),
    },
    addEventListener: (type, fn, capture) => (listeners[type] ??= []).push({ fn, capture: Boolean(capture) }),
    removeEventListener: (type, fn) => {
      listeners[type] = (listeners[type] ?? []).filter((l) => l.fn !== fn);
    },
    /** Capture listeners first, as for a key pressed inside the element. */
    fire(type, event = {}) {
      const all = [...(listeners[type] ?? [])].sort((a, b) => b.capture - a.capture);
      for (const { fn } of all) fn(event);
    },
    listening: (type) => listeners[type]?.length ?? 0,
    setAttribute: (name, value) => (attributes[name] = value),
    appendChild(child) {
      child.parent = el;
      el.children.push(child);
      return child;
    },
    replaceChildren(...kids) {
      el.children = [];
      kids.forEach((kid) => el.appendChild(kid));
    },
    remove() {
      el.parent.children = el.parent.children.filter((c) => c !== el);
    },
    querySelector: () => null,
    focus() {},
    blur() {},
    setSelectionRange() {},
    get firstElementChild() { return el.children[0]; },
    get childElementCount() { return el.children.length; },
    get textContent() { return el.children.length ? el.children.map((c) => c.textContent).join("") : text; },
    set textContent(value) {
      el.children = [];
      text = value;
    },
    set innerHTML(value) { el.textContent = value; },
  };
  return el;
}

const nodes = { "terminal-output": element(), "command-input": element(), contentContainer: element() };
const page = Object.assign(element(), {
  body: element(),
  documentElement: element(),
  activeElement: element(),
  createElement: () => element(),
  getElementById: (id) => nodes[id] ?? null,
  querySelectorAll: () => [],
});
const win = element();
const output = nodes["terminal-output"];
const input = nodes["command-input"];
const lines = () => output.children.map((c) => c.textContent).join("\n");
const press = (key, more = {}) => {
  const event = { key, preventDefault: vi.fn(), stopPropagation: vi.fn(), ...more };
  return { event, input: () => input.fire("keydown", event) };
};

let crt = 0;
const context = { config, appendToTerminal: terminal.appendToTerminal, terminalController: terminal };

beforeAll(() => {
  vi.stubGlobal("document", page);
  vi.stubGlobal("window", win);
  vi.stubGlobal("localStorage", { getItem: () => null, setItem() {}, removeItem() {} });
  const commands = getAllCommands();
  terminal.initializeTerminalController({ config }, commands, () => context);
  initializeShortcuts({ config }, () => crt++);
});
afterEach(() => vi.useRealTimers());

const scenes = {
  wake: [wake, "Knock, knock."],
  redpill: [redpill, "Nothing more."],
  bluepill: [bluepill, "Ignorance is bliss."],
  nospoon: [nospoon, "it is only yourself."],
};

describe("scripted scenes", () => {
  const skips = {
    Escape: () => win.fire("keydown", press("Escape").event),
    Enter: () => win.fire("keydown", press("Enter").event),
    tap: () => page.body.children[0].fire("click"),
  };

  for (const [name, [scene, ending]] of Object.entries(scenes)) {
    it.each(Object.keys(skips))(`${name} finishes at once on %s`, async (way) => {
      vi.useFakeTimers();
      const warped = element();
      const done = scene([], { ...context, mainContentContainer: warped });
      expect(input.disabled).toBe(true);
      await vi.advanceTimersByTimeAsync(300);
      skips[way]();
      await done; // no timer is moved on: nothing is left to wait for
      expect(lines()).toContain(ending);
      expect(input.disabled).toBe(false);
      expect(page.body.classList.contains("redpill-flash")).toBe(false);
      expect(warped.style.transition ?? "").toBe("");
      expect(page.body.children).toEqual([]);
      expect(win.listening("keydown")).toBe(0);
      expect(vi.getTimerCount()).toBe(0);
    });
  }

  it("leaves no warp behind when it runs to the end", async () => {
    vi.useFakeTimers();
    const warped = element();
    const done = nospoon([], { ...context, mainContentContainer: warped });
    await vi.runAllTimersAsync();
    await done;
    expect([warped.style.transition, warped.style.transform]).toEqual(["", ""]);
  });

  it("never starts one on top of another, and ignores other keys", async () => {
    vi.useFakeTimers();
    const first = wake([], context);
    win.fire("keydown", press("a").event);
    win.fire("keydown", press("Enter", { repeat: true }).event);
    await redpill([], context);
    expect(page.body.classList.contains("redpill-flash")).toBe(false);
    expect(input.disabled).toBe(true);
    await vi.runAllTimersAsync();
    await first;
    expect(input.disabled).toBe(false);
  });

  it("takes the red flash off even if something throws", async () => {
    vi.useFakeTimers();
    const failed = expect(
      redpill([], { ...context, rainEngine: { swell() { throw new Error("no rain"); } } }),
    ).rejects.toThrow("no rain");
    await vi.runAllTimersAsync();
    await failed;
    expect(page.body.classList.contains("redpill-flash")).toBe(false);
    expect(input.disabled).toBe(false);
  });
});

describe("decodeReveal", () => {
  it("hides the scramble from screen readers, and ends on the text", async () => {
    vi.useFakeTimers();
    const el = element();
    const done = decodeReveal(el, "hello", { duration: 220 });
    await vi.advanceTimersByTimeAsync(20);
    expect(el.children[0].attributes["aria-hidden"]).toBe("true");
    expect(el.textContent).not.toBe("hello");
    await vi.runAllTimersAsync();
    await done;
    expect(el.children).toEqual([]);
    expect(el.textContent).toBe("hello");
  });
});

describe("Konami code", () => {
  const code = config.terminal.konamiCodeSequence;
  /** As a browser does it: each key, then what that key types or recalls. */
  const type = (keys) => {
    for (const key of keys) {
      const { event } = press(key);
      page.fire("keydown", event);
      if (key.length === 1 && !event.preventDefault.mock.calls.length) input.value += key;
      if (key === "ArrowUp") input.value = "recalled";
    }
  };

  it.each([0, 1, 2])("works with %i extra ↑, and leaves the line as it was", (extra) => {
    input.value = "hel";
    const before = crt;
    type([...Array(extra).fill("ArrowUp"), ...code]);
    expect(crt).toBe(before + 1);
    expect(input.value).toBe("hel");
  });

  it("needs the whole code", () => {
    const before = crt;
    type(code.slice(1));
    expect(crt).toBe(before);
  });
});

describe("history and output", () => {
  const enter = (line) => {
    input.value = line;
    press("Enter").input();
  };
  const up = () => {
    press("ArrowUp").input();
    return input.value;
  };

  it("brings back the question, not the command it led to", async () => {
    vi.useFakeTimers();
    enter("theme");
    enter("what have you built");
    await vi.runAllTimersAsync();
    expect(lines()).toContain("about");
    expect([up(), up()]).toEqual(["what have you built", "theme"]);
  });

  it("keeps the newest 300 blocks", () => {
    for (let i = 0; i < 400; i++) terminal.appendToTerminal(`line ${i}`);
    expect(output.childElementCount).toBe(300);
    expect([output.children[0].textContent, output.children[299].textContent]).toEqual(["line 100", "line 399"]);
  });
});

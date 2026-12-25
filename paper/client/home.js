/**
 * @file paper/client/home.js
 * What the home page does beyond its HTML: draws the name as a field of
 * characters, opens an entry in place, keeps the address and the Timeline box
 * in step, and lets the moving light be paused.
 */

import { calm, glyphsReady } from "./light.js";
import { startLine } from "./line.js";
import { signal } from "./signal.js";

const $ = (selector) => document.querySelector(selector);
const field = $(".field");
const says = $(".says");
const hello = $(".hello");
const lists = $(".lists");
const timeline = $("#timeline");
const box = $(".swap input");
const name = field.textContent;

let paused = false;
try {
  paused = localStorage.getItem("rv_paused") === "1";
} catch {
  // Storage is blocked: the choice lasts for this visit.
}

// ── The field ──────────────────────────────────────────────────────────────

let phrase = name;
let drawn = null;
function spell(text) {
  phrase = text;
  drawn?.spell(text);
}

async function drawField() {
  await Promise.all([glyphsReady(), document.fonts.load('700 40px "Alegreya Sans"').catch(() => {})]);
  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  field.append(canvas);
  drawn = signal(canvas, phrase, paused);
  field.classList.add("is-drawn"); // only now does the plain name step back
}

// ── Opening an entry ───────────────────────────────────────────────────────

let held = null; // the row that is open, as against only pointed at
let detail = null;

/** An entry's words, copied from the timeline. Its drawing and tools stay there. */
function wordsOf(row) {
  const words = document.getElementById(row.hash.slice(1)).querySelector(".words").cloneNode(true);
  words.className = "detail";
  words.querySelectorAll(".thumb, .tools").forEach((el) => el.remove());
  return words;
}

function show(row) {
  detail?.remove();
  detail = row && wordsOf(row);
  if (detail) says.append(detail);
  hello.hidden = Boolean(row);
  spell(row ? row.dataset.name : name);
}

function open(row) {
  held?.removeAttribute("aria-current");
  held = row;
  row.setAttribute("aria-current", "true");
  show(row);
  const close = document.createElement("button");
  close.type = "button";
  close.className = "close";
  close.textContent = "Close";
  close.addEventListener("click", () => shut({ andReturn: true }));
  detail.querySelector(".where").append("\u2002", close);
  // Focus goes to the words, so they are read out and their links come next.
  says.focus({ preventScroll: true });
  if (field.getBoundingClientRect().top < 0) field.scrollIntoView({ behavior: calm ? "auto" : "smooth" });
}

function shut({ andReturn = false } = {}) {
  const row = held;
  held?.removeAttribute("aria-current");
  held = pointed = null;
  show(null);
  if (andReturn) row?.focus();
}

lists.addEventListener("click", (ev) => {
  const row = ev.target.closest(".row");
  // A new tab or window is the browser's business: the link works there too.
  if (!row || ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return;
  ev.preventDefault();
  if (row === held) shut();
  else open(row);
});
document.addEventListener("keydown", (ev) => {
  if (ev.key === "Escape" && held) shut({ andReturn: true });
});

// Pointing is a preview, for a mouse only, and never replaces an open entry.
// Browsers also report a move when the page scrolls under a still mouse; that
// is not pointing.
let last = "";
const moved = (ev) => ev.pointerType === "mouse" && last !== (last = `${ev.clientX},${ev.clientY}`);
document.addEventListener("pointerdown", moved);

let pointed = null;
function point(target) {
  if (target === pointed) return;
  pointed = target;
  show(target?.matches(".row") ? target : null);
  if (target) spell(target.dataset.name);
}
lists.addEventListener("pointermove", (ev) => {
  if (moved(ev) && !held) point(ev.target.closest(".row, .head"));
});
lists.addEventListener("pointerleave", () => held || point(null));
timeline.addEventListener("pointermove", (ev) => {
  const entry = moved(ev) && ev.target.closest(".ev");
  if (entry) spell(entry.dataset.name);
});
timeline.addEventListener("pointerleave", () => spell(name));

// ── The Timeline box and the address ───────────────────────────────────────

let pauseLine = null; // set once the timeline has been shown
function showTimeline(on) {
  shut();
  box.checked = on;
  if (on) pauseLine ??= startLine(timeline, paused);
}

/** "/" is the lists, "/#timeline" the timeline, "/#nebula" that entry in it. */
function readAddress() {
  if (!location.hash) return showTimeline(false);
  let target = null;
  try {
    target = document.getElementById(decodeURIComponent(location.hash.slice(1)));
  } catch {
    // A malformed hash ("#%") names nothing.
  }
  if (!timeline.contains(target)) return; // the skip link, or nothing at all
  showTimeline(true);
  if (target !== timeline) target.scrollIntoView();
}

box.addEventListener("change", () => {
  showTimeline(box.checked);
  history.replaceState(null, "", box.checked ? "#timeline" : location.pathname + location.search);
});
window.addEventListener("hashchange", readAddress);

// ── Pausing ────────────────────────────────────────────────────────────────

/** Nothing moves for a visitor who asked their system for less motion. */
function addPause() {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "pause";
  const label = () => {
    button.textContent = paused ? "Play" : "Pause";
    button.setAttribute("aria-label", `${button.textContent} the moving characters`);
  };
  button.addEventListener("click", () => {
    paused = !paused;
    drawn?.pause(paused);
    pauseLine?.(paused);
    label();
    try {
      localStorage.setItem("rv_paused", paused ? "1" : "0");
    } catch {
      // As above.
    }
  });
  label();
  $("#colophon").append(button);
}
if (!calm) addPause();

readAddress();
void drawField();

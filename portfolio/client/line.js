/**
 * @file portfolio/client/line.js
 * The light that falls down the timeline: a few katakana on the line, a ring
 * on each entry they pass, and years that shuffle and settle the first time.
 */

import { calm, falling, fitCanvas, glyphsReady, kanaTrail, whileVisible } from "./light.js";

const STEP = 13; // px between characters
const TRAIL = 13; // characters behind the head

/** A year loses its digits for a moment and gets them back, left to right. */
function settle(el, year) {
  let frame = 0;
  const timer = setInterval(() => {
    const sure = Math.floor(++frame / 4);
    const loose = Array.from(year.slice(sure), () => Math.floor(Math.random() * 10));
    el.textContent = year.slice(0, sure) + loose.join("");
    if (sure >= year.length) clearInterval(timer);
  }, 45);
}

/**
 * Call once, when the timeline is first shown. It rests while out of sight.
 * Returns a function that pauses it, or lets it run again.
 */
export function startLine(timeline, paused) {
  if (calm) return () => {};
  const spine = timeline.querySelector(".spine");
  // Only as tall as the trail, and moved along with it: the line itself can
  // be taller than a phone allows a canvas to be.
  const canvas = document.createElement("canvas");
  canvas.style.height = `${(TRAIL + 2) * STEP}px`;
  const c = canvas.getContext("2d");
  if (!c) return () => {};
  spine.append(canvas);

  const marks = [...timeline.querySelectorAll(".year, .ev")].map((el) => ({
    el,
    dot: el.querySelector(".node") ?? el,
    year: el.matches(".year") ? el.textContent : null,
    at: 0,
  }));
  const place = () => {
    fitCanvas(canvas);
    const box = spine.getBoundingClientRect();
    for (const m of marks) {
      const r = m.dot.getBoundingClientRect();
      m.at = Math.max(0, (r.top + r.height / 2 - box.top) / box.height);
    }
  };
  new ResizeObserver(place).observe(timeline);
  place();

  const fall = falling({
    marks,
    seconds: 12,
    rest: 5,
    delay: 0.3,
    move(at, now) {
      const length = spine.clientHeight;
      const head = at * length;
      const top = (Math.floor(head / STEP) - TRAIL) * STEP;
      canvas.style.transform = `translateY(${top}px)`;
      c.clearRect(0, 0, canvas.clientWidth, canvas.clientHeight);
      kanaTrail(c, { head, length, now, step: STEP, trail: TRAIL, point: (y) => [canvas.clientWidth / 2, y - top] });
    },
    pass(m) {
      m.el.classList.add("is-lit");
      setTimeout(() => m.el.classList.remove("is-lit"), 220);
      if (m.year) settle(m.el, m.year);
      m.year = null;
    },
  });
  let pause = null;
  void glyphsReady().then(() => (pause = whileVisible(spine, fall, paused)));
  canvas.hidden = paused;
  return (on) => {
    canvas.hidden = paused = on;
    pause?.(on);
  };
}

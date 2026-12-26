/**
 * @file portfolio/client/paper.js
 * Small touches for every page of the portfolio. Each page is complete without
 * them.
 */

import { markScroller } from "./scroll.js";

const root = document.documentElement;
root.classList.add("js");

// The terminal used to live at /, and its ?cmd= deep links still point here.
if (location.pathname === "/" && new URLSearchParams(location.search).has("cmd")) {
  location.replace(`/matrix/${location.search}${location.hash}`);
}

// A hairline under a walkthrough's header, once scrolled.
const runhead = document.querySelector(".runhead");
if (runhead) {
  const onScroll = () => runhead.classList.toggle("is-stuck", window.scrollY > 8);
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();
}

// Figures draw themselves in once, unless the reader prefers less motion.
if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
  root.classList.add("draw");
  const drawer = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        e.target.classList.add("is-drawn");
        drawer.unobserve(e.target);
      }
    },
    { threshold: 0.35 },
  );
  document.querySelectorAll(".fig, .thumb").forEach((f) => drawer.observe(f));
}

// Wide drawings and code can be scrolled by keyboard, for as long as they are wide.
const wide = document.querySelectorAll(".fig-art, .prose pre");
const resized = new ResizeObserver((list) => list.forEach((e) => markScroller(e.target)));
wide.forEach((el) => resized.observe(el));
// A font arriving can widen code without resizing its box.
document.fonts.addEventListener("loadingdone", () => wide.forEach(markScroller));

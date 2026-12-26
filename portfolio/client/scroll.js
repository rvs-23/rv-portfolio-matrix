/**
 * @file portfolio/client/scroll.js
 * Safari won't take the keyboard into a box that scrolls sideways unless the
 * box can take focus. Only one that does scroll gets it, so there is no empty
 * stop on the way through a page.
 */

const ATTRIBUTES = ["tabindex", "role", "aria-label"];

export function markScroller(el) {
  if (el.scrollWidth <= el.clientWidth) return ATTRIBUTES.forEach((a) => el.removeAttribute(a));
  const caption = el.closest("figure")?.querySelector("figcaption")?.textContent.trim();
  el.setAttribute("tabindex", "0");
  el.setAttribute("role", "group");
  el.setAttribute("aria-label", caption || "Code sample");
}

/**
 * @file portfolio/parts.js
 * Small pieces of HTML that more than one page uses. Every content string is
 * escaped here or comes out of renderMarkdown, which rejects raw HTML.
 */

import { renderMarkdown, loadFigureSvg } from "./markdown.js";
import { dataFigureSvg } from "./figures.js";
import { iconSvg, SKILL_ICONS } from "./icons.js";

export const esc = (s) =>
  String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "2026-07-05" → "5 Jul 2026", without locale surprises ("Sept"). */
export function formatDay(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  return `${d} ${MONTHS[m - 1]} ${y}`;
}

const formatMonth = (d) => (d.length > 4 ? `${MONTHS[Number(d.slice(5, 7)) - 1]} ${d.slice(0, 4)}` : d);

/** "Aug 2025 – now", "2024 – 2025", "May 2021": an entry's span. */
export function when(e) {
  if (!e.end) return formatMonth(e.start);
  return `${formatMonth(e.start)} – ${e.end === "present" ? "now" : formatMonth(e.end)}`;
}

/** The same span in years, for scanning: "2025 – now", "2021". */
export function years(e) {
  const from = e.start.slice(0, 4);
  const to = e.end === "present" ? "now" : (e.end ?? e.start).slice(0, 4);
  return from === to ? from : `${from} – ${to}`;
}

export function draftTag(item, ctx) {
  return item.draft && ctx.mode !== "production" ? `&ensp;<span class="draft-tag">in review</span>` : "";
}

export function md(src, ctx, where) {
  return renderMarkdown(src, { file: where, figuresDir: ctx.figuresDir }).html;
}

const relAttr = (href) => (/^https?:/.test(href) ? ` rel="noopener"` : "");

/** Rv's links, each with its icon when it has one. */
export function linksHtml(links, ctx) {
  if (!links?.length) return "";
  const items = links.map(
    (l) => `<a href="${esc(l.href)}"${relAttr(l.href)}>${l.icon ? iconSvg(ctx.iconsDir, l.icon) : ""}${esc(l.label)}</a>`,
  );
  return `<p class="links">${items.join("")}</p>`;
}

/**
 * What stands beside an entry: the organisation's logo, else an icon. The
 * logo's root-relative src lets Vite fingerprint the file on build.
 */
export function markHtml(e, ctx) {
  if (e.logo) return `<img class="logo" src="/content/logos/${esc(e.logo)}" alt="" width="28" height="28" decoding="async" />`;
  return e.icon ? iconSvg(ctx.iconsDir, e.icon) : "";
}

/** The skills an entry used, each with its icon when it has one. */
export function toolsHtml(e, ctx) {
  if (!e.skills?.length) return "";
  const items = e.skills.map((s) => `<li>${SKILL_ICONS[s] ? iconSvg(ctx.iconsDir, SKILL_ICONS[s]) : ""}${esc(s)}</li>`);
  return `<ul class="tools">${items.join("")}</ul>`;
}

/** The ways into an entry: its walkthrough, note or article, and its code. */
export function goHtml(e) {
  const links = [];
  if (e.walkthrough) {
    const away = e.walkthrough.startsWith("https://");
    const label = /medium\.com|faun\.pub/.test(e.walkthrough) ? "Read on Medium" : e.kind === "writing" ? "Read" : "Walkthrough";
    links.push([e.walkthrough, `${label} ${away ? "↗" : "→"}`]);
  }
  if (e.repo) links.push([e.repo, "Code ↗"]);
  return links.length ? `<p class="go">${links.map(([href, label]) => `<a href="${esc(href)}"${relAttr(href)}>${label}</a>`).join("")}</p>` : "";
}

/** "Swiss Re, 2023 – 2024", with its tag and whether it is in review. */
export function whereHtml(e, ctx) {
  return `<p class="where">${e.tag ? `<span class="tag">${esc(e.tag)}</span>&ensp;` : ""}${esc(e.label)}, ${when(e)}${draftTag(e, ctx)}</p>`;
}

/** What an entry says beyond its line: a short note's text, or extra Markdown. */
export function bodyHtml(e, ctx) {
  if (e.note?.inline) return `<div class="prose">${md(e.note.body, ctx, `notes/${e.note.file}`)}</div>`;
  return e.body ? `<div class="prose">${md(e.body, ctx, `entries.${e.id}`)}</div>` : "";
}

/** An entry's drawing, small. Decorative: the walkthrough has it with a caption. */
export function thumbHtml(e, ctx) {
  if (!e.thumb) return "";
  const svg = typeof e.thumb === "string" ? loadFigureSvg(ctx.figuresDir, e.thumb, `entries.${e.id}`) : dataFigureSvg(e.thumb);
  return `<div class="thumb" aria-hidden="true">${svg.replace("<svg", '<svg focusable="false"')}</div>`;
}

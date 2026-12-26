/**
 * @file portfolio/fretboard.js
 * /fretboard/, linked from nowhere: the same entries on a guitar neck. Strings
 * are kinds of thing, frets are years, newest at the nut. The neck lies flat on
 * a wide screen and stands upright below that; one set of HTML serves both, and
 * fretboard.css lays it out.
 */

import { isMain, monthIndex, newestYear, orgOf, shownYear, timelineItems } from "./timeview.js";
import { esc } from "./escape.js";
import { bodyHtml, goHtml, linksHtml, markHtml, md, thumbHtml, whereHtml } from "./parts.js";
import { shell } from "./templates.js";

/** A guitar's four low strings, thickest first. `open` is the MIDI note. */
const STRINGS = [
  { kind: "work", label: "Work", short: "W", one: "Work", gauge: 4, open: 40 },
  { kind: "study", label: "Study", short: "S", one: "Study", gauge: 3, open: 45 },
  { kind: "project", label: "Projects", short: "P", one: "Project", gauge: 2, open: 50 },
  { kind: "writing", label: "Writing", short: "w", one: "Writing", gauge: 1.25, open: 55 }, // lower case, as tab writes its thin e
];
const NOTES = ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"];
const noteName = (midi) => NOTES[midi % 12];
const INLAYS = [2, 4, 6, 8]; // the third, fifth, seventh and ninth frets, from 0

const pc = (n) => `${(n * 100).toFixed(3)}%`;
const startYear = (e) => Number(e.start.slice(0, 4));

/** Frets narrow away from the nut, so recent years get the most room. */
function fretScale(newest, count) {
  const RATIO = 0.975;
  const edge = (k) => (1 - RATIO ** k) / (1 - RATIO ** count);
  const at = (month) => {
    const back = newest + 1 - month / 12;
    const k = Math.floor(back);
    return edge(k) + (edge(k + 1) - edge(k)) * (back - k);
  };
  return { edge, at };
}

/** Where an entry lies on the flat neck: a bar for its months, or a dot. */
function placeFlat(e, items, newest, { edge, at }) {
  if (isMain(e)) {
    const from = e.end === "present" ? 0 : at(monthIndex(e.end ?? e.start));
    return `--x:${pc(from)};--w:${pc(at(monthIndex(e.start)) - from)}`;
  }
  // Dots share the middle of their year, side by side.
  const same = items.filter((o) => o.kind === e.kind && startYear(o) === startYear(e));
  const [i, k] = [same.indexOf(e), newest - startYear(e)];
  const room = edge(k + 1) - edge(k);
  // Where the next year is free, the words may lean out of their own.
  const writing = e.kind === "writing";
  const first = !writing && same.length > 1 && i === 0;
  const lean = writing ? (i - (same.length - 1) / 2) * 0.056 : first ? -0.012 : 0;
  const width = writing ? 0.1 : first ? 0.068 : Math.min(0.105, room / same.length);
  return `--x:${pc(edge(k) + (room * (i + 0.5)) / same.length)};--w:${pc(width)};--lean:${pc(lean)}`;
}

function entryHtml(e, items, newest, scale, ctx) {
  const s = STRINGS.findIndex((o) => o.kind === e.kind);
  const midi = STRINGS[s].open + newest - startYear(e) + 1; // a semitone per fret
  const cls = ["entry", isMain(e) ? "bar" : "dot", e.end === "present" && "now", e.logo && "has-logo"].filter(Boolean).join(" ");
  const [first, second] = isMain(e) ? [orgOf(e), e.title] : [e.title, STRINGS[s].one];
  return `<a class="${cls}" href="/#${esc(e.id)}" data-id="${esc(e.id)}" data-string="${s}" data-midi="${midi}" data-note="${noteName(midi)}" style="--s:${s};${placeFlat(e, items, newest, scale)}"><span class="note">${markHtml(e, ctx)}</span><span class="words"><b>${esc(first)}</b> <span>${esc(second)}</span></span></a>`;
}

function boardHtml(items, ctx) {
  const newest = newestYear(ctx.buildDate);
  const count = newest - Math.min(...items.map(startYear)) + 1;
  const scale = fretScale(newest, count);
  const frets = Array.from({ length: count }, (_, k) => {
    const middle = pc((scale.edge(k) + scale.edge(k + 1)) / 2);
    return `<i class="fret" style="--x:${pc(scale.edge(k + 1))}"></i><span class="fret-year" style="--x:${middle}">${newest - k}</span>${INLAYS.includes(k) ? `<i class="inlay" style="--x:${middle}"></i>` : ""}`;
  });
  const strings = STRINGS.map(
    (s, i) => `<i class="wire" style="--s:${i};--gauge:${s.gauge}px"></i><p class="string" data-gauge="${s.gauge}" style="--s:${i}"><b class="long">${s.label}</b><b class="short" aria-hidden="true">${s.short}</b> <span>(${noteName(s.open)})</span></p>`,
  );
  const years = [...new Set(items.map((e) => shownYear(e, newest)))].sort((a, b) => b - a);
  const groups = years.map((year) => {
    const mine = items.filter((e) => shownYear(e, newest) === year);
    return `          <section><h2>${year}</h2>
            ${mine.map((e) => entryHtml(e, items, newest, scale, ctx)).join("\n            ")}
          </section>`;
  });
  return `        <div class="board">
          <i class="nut"></i>
          <div aria-hidden="true">${frets.join("")}</div>
          ${strings.join("\n          ")}
${groups.join("\n")}
        </div>`;
}

/** An entry's words, shown when its note is picked. */
function detailHtml(e, ctx) {
  return `        <div class="detail" data-for="${esc(e.id)}" hidden>
          <div>
            <h3>${esc(e.title)}</h3>
            ${whereHtml(e, ctx)}
            <p>${esc(e.summary)}</p>
            ${bodyHtml(e, ctx)}${goHtml(e)}
          </div>
          ${thumbHtml(e, ctx)}
        </div>`;
}

export function fretboardPage(ctx) {
  const { site } = ctx;
  const items = timelineItems(ctx.timeline.entries, ctx.notes);
  const body = `      <header class="top">
        <div>
          <h1>${esc(site.name)}</h1>
          ${site.motto ? `<p class="motto">${esc(site.motto)}</p>` : ""}
        </div>
        <div>
          ${linksHtml(site.links, ctx)}
          <button type="button" class="sound" aria-pressed="false" hidden>Sound is off</button>
        </div>
      </header>
      <div class="neck">
${boardHtml(items, ctx)}
      </div>
      <div class="says" tabindex="-1">
        <div class="hello">${site.intro ? md(site.intro, ctx, "site.intro") : ""}</div>
${items.map((e) => detailHtml(e, ctx)).join("\n")}
      </div>`;
  return shell({
    title: `Fretboard — ${site.name}`,
    description: site.description || site.dek || site.name,
    path: "/fretboard/",
    body,
    ctx,
    cls: "fretboard",
    noindex: true,
    style: "/portfolio/fretboard.css",
    script: "/portfolio/client/fretboard.js",
    fonts: ["Jost-Regular", "Jost-Medium"],
  });
}

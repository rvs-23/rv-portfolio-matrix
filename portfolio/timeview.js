/**
 * @file portfolio/timeview.js
 * The two shapes of the home page, worked out from the dates alone: chapters
 * (a job or a degree, with what else began in that time) and year rows (work
 * on one side of the line, everything else on the other). No HTML here.
 */

/** The newest year on show is never earlier than this. */
const FIRST_NEWEST_YEAR = 2027;

/** Months since year 0 for "2024" (January) or "2024-10". */
export function monthIndex(d) {
  const [y, m] = d.split("-").map(Number);
  return y * 12 + ((m || 1) - 1);
}

const startOf = (e) => monthIndex(e.start);
const endOf = (e) => (e.end === "present" ? Infinity : monthIndex(e.end ?? e.start));
const yearOf = (e) => Number(e.start.slice(0, 4));

/** A job or a degree. Everything else ran alongside one. */
export const isMain = (e) => e.kind === "work" || e.kind === "study";

/** "University of Delhi · Hindu College" belongs to the University of Delhi. */
export const orgOf = (e) => e.org ?? e.label.split(" · ")[0];

/** Every dated thing, newest first: the entries, and the notes as entries. */
export function timelineItems(entries, notes = []) {
  const written = notes.map((n) => ({
    id: `note-${n.slug}`,
    kind: "writing",
    start: n.date.slice(0, 7),
    label: n.source ? "Primer" : "Note",
    title: n.title,
    summary: n.summary,
    walkthrough: n.inline ? undefined : `/${n.slug}/`,
    draft: n.draft,
    note: n,
  }));
  return [...entries, ...written].sort((a, b) => startOf(b) - startOf(a));
}

/**
 * One chapter per organisation that has a job or a degree, latest end first.
 * `own` is what belongs to it. `pets` is what else began in its time, except
 * in a chapter that ran wholly inside another, which stands alone.
 * @returns {{ org: string, start: string, end: string, own: object[], pets: object[] }[]}
 */
export function chapters(items) {
  const orgs = [...new Set(items.filter(isMain).map(orgOf))];
  const all = orgs.map((org) => {
    const main = items.filter((e) => isMain(e) && orgOf(e) === org);
    const first = main.reduce((a, b) => (startOf(b) < startOf(a) ? b : a));
    const last = main.reduce((a, b) => (endOf(b) > endOf(a) ? b : a));
    const theirs = items.filter((e) => !isMain(e) && orgOf(e) === org);
    return { org, start: first.start, end: last.end ?? last.start, own: [...main, ...theirs], pets: [] };
  });
  const inside = (a, b) => a !== b && startOf(b) <= startOf(a) && endOf(b) >= endOf(a) && (startOf(b) < startOf(a) || endOf(b) > endOf(a));
  const hosts = all.filter((c) => !all.some((o) => inside(c, o))).sort((a, b) => startOf(b) - startOf(a));
  for (const e of items) {
    if (isMain(e) || orgs.includes(orgOf(e))) continue;
    (hosts.find((c) => startOf(c) <= startOf(e)) ?? hosts.at(-1))?.pets.push(e);
  }
  // Two still running compare as equal, and then the later start leads.
  return all.sort((a, b) => (endOf(a) === endOf(b) ? startOf(b) - startOf(a) : endOf(b) - endOf(a)));
}

/** The chapters in two columns, in order, split where they come out most even. */
export function twoColumns(list) {
  const rows = (cs) => cs.reduce((n, c) => n + c.own.length + c.pets.length, 0);
  let best = [list, []];
  for (let i = 1; i < list.length; i++) {
    const split = [list.slice(0, i), list.slice(i)];
    if (Math.max(...split.map(rows)) < Math.max(...best.map(rows))) best = split;
  }
  return best;
}

/** The newest year on show, on a page built on `buildDate`. */
export const newestYear = (buildDate) => Math.max(FIRST_NEWEST_YEAR, Number(buildDate.slice(0, 4)));

/** The year an item is shown in: what is still going on sits in the newest. */
export const shownYear = (e, newest) => (e.end === "present" ? newest : yearOf(e));

/**
 * Years that have something, newest first. Jobs, and whatever was done for an
 * employer, are on the left; projects and learning are on the right.
 */
export function yearRows(items, newest) {
  const employers = new Set(items.filter((e) => e.kind === "work").map(orgOf));
  const years = [...new Set(items.map((e) => shownYear(e, newest)))].sort((a, b) => b - a);
  return years.map((year) => {
    const mine = items.filter((e) => shownYear(e, newest) === year);
    return {
      year,
      left: mine.filter((e) => employers.has(orgOf(e))),
      right: mine.filter((e) => !employers.has(orgOf(e))),
    };
  });
}

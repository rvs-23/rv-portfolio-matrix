/**
 * @file portfolio/content.js
 * Loads and validates everything the paper site renders: content/timeline.json
 * (header + dated entries), content/projects/*.md (walkthroughs) and
 * content/notes/*.md (writing, which joins the timeline at render time). Every problem is
 * collected and thrown together, so one build run lists all of them.
 */

import { readFileSync, readdirSync, existsSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import matter from "gray-matter";

const MONTH = /^\d{4}(-(0[1-9]|1[0-2]))?$/; // "2024" or "2024-10"
const DAY = /^\d{4}-\d{2}-\d{2}$/;
/** A real calendar day, not just the right shape ("2026-02-30" is not). */
const isDay = (d) => DAY.test(d ?? "") && new Date(`${d}T00:00:00Z`).toISOString().slice(0, 10) === d;
/** Ids the page itself uses; an entry may not take one. */
const RESERVED_IDS = ["main", "timeline", "colophon"];
const NOTE_FILE = /^(\d{4}-\d{2}-\d{2})-([a-z0-9]+(?:-[a-z0-9]+)*)\.md$/;

class ContentError extends Error {}

function check(errors, cond, msg) {
  if (!cond) errors.push(msg);
}

const isStr = (v) => typeof v === "string" && v.trim().length > 0;

/** Every key the site knows. Any other is a typo: "draf" would ship a draft as finished. */
const KEYS = {
  site: ["name", "motto", "dek", "intro", "description", "links", "draft"],
  link: ["label", "href", "icon"],
  entry: ["id", "kind", "start", "end", "label", "org", "title", "summary", "body", "logo", "icon", "skills", "tag", "thumb", "walkthrough", "repo", "draft"],
  thumb: ["type", "steps", "loop"],
  step: ["label", "note"],
  note: ["title", "date", "summary", "draft", "inline", "source"],
  project: ["title", "summary", "draft"],
};
function checkKeys(errors, where, value, known) {
  const unknown = Object.keys(value ?? {}).filter((k) => !known.includes(k));
  check(errors, !unknown.length, `${where}: unknown ${unknown.join(", ")}`);
}

/** An icon is named by its file in content/icons, without the extension. */
function checkIcon(errors, where, icon, contentDir) {
  if (icon === undefined) return;
  check(
    errors,
    /^[a-z0-9-]+$/.test(icon) && existsSync(join(contentDir, "icons", `${icon}.svg`)),
    `${where}.icon '${icon}' must be a file in content/icons`,
  );
}

function checkLinks(errors, where, links, contentDir) {
  if (links === undefined) return;
  check(errors, Array.isArray(links), `${where}.links must be an array`);
  (links || []).forEach((l, i) => {
    checkKeys(errors, `${where}.links[${i}]`, l, KEYS.link);
    check(errors, isStr(l?.label), `${where}.links[${i}].label is required`);
    check(
      errors,
      isStr(l?.href) && /^(https?:\/\/|mailto:|\/(?!\/))/.test(l.href),
      `${where}.links[${i}].href must be http(s), mailto: or root-relative`,
    );
    checkIcon(errors, `${where}.links[${i}]`, l?.icon, contentDir);
  });
}

/** What an entry can be. Notes join as writing. */
const ENTRY_KINDS = ["work", "study", "project", "writing"];
const RESERVED_SLUGS = ["matrix", "fretboard", "assets", "config", "content", "paper", "favicon", "recruiter"];
const PROJECT_FILE = /^([a-z0-9]+(?:-[a-z0-9]+)*)\.md$/;

function checkEntry(errors, where, e, contentDir) {
  const logosDir = join(contentDir, "logos");
  checkKeys(errors, where, e, KEYS.entry);
  check(errors, isStr(e?.id) && /^[a-z0-9-]+$/.test(e.id), `${where}.id must be kebab-case`);
  check(errors, !RESERVED_IDS.includes(e?.id) && !e?.id?.startsWith("note-"), `${where}.id '${e?.id}' is used by the page itself`);
  check(errors, ENTRY_KINDS.includes(e?.kind), `${where}.kind must be one of ${ENTRY_KINDS.join(", ")}`);
  check(errors, MONTH.test(e?.start ?? ""), `${where}.start must be YYYY or YYYY-MM`);
  check(
    errors,
    e?.end === undefined || e.end === "present" || MONTH.test(e.end),
    `${where}.end must be YYYY, YYYY-MM or "present"`,
  );
  if (MONTH.test(e?.start ?? "") && MONTH.test(e?.end ?? "")) {
    // Compared at the precision both share: "2024" may end a "2024-02" start.
    const n = Math.min(e.start.length, e.end.length);
    check(errors, e.end.slice(0, n) >= e.start.slice(0, n), `${where}.end is before its start`);
  }
  for (const key of ["label", "title", "summary"]) {
    check(errors, isStr(e?.[key]), `${where}.${key} is required`);
  }
  // The organisation an entry belongs to, when its label says more than that.
  check(errors, e?.org === undefined || isStr(e.org), `${where}.org must be a non-empty string`);
  // A short tag set before the label, e.g. "Explainer".
  check(errors, e?.tag === undefined || isStr(e.tag), `${where}.tag must be a non-empty string`);
  check(errors, e?.body === undefined || isStr(e.body), `${where}.body must be a non-empty string`);
  check(
    errors,
    e?.skills === undefined || (Array.isArray(e.skills) && e.skills.every(isStr)),
    `${where}.skills must be a list of strings`,
  );
  if (e?.logo !== undefined) {
    check(
      errors,
      /^[a-z0-9-]+\.(svg|png)$/.test(e.logo) && existsSync(join(logosDir, e.logo)),
      `${where}.logo '${e.logo}' must be a file in content/logos`,
    );
  }
  checkIcon(errors, where, e?.icon, contentDir);
  // A walkthrough is either one of our pages (/<slug>/) or an article elsewhere.
  check(
    errors,
    e?.walkthrough === undefined || /^(\/[a-z0-9-]+\/$|https:\/\/)/.test(e.walkthrough),
    `${where}.walkthrough must be /<slug>/ or an https URL`,
  );
  check(errors, e?.repo === undefined || /^https:\/\//.test(e.repo), `${where}.repo must be an https URL`);
  // A small inline figure: a file in content/figures, or a pipeline drawn from data.
  if (e?.thumb !== undefined) {
    const t = e.thumb;
    check(
      errors,
      (isStr(t) && /^[a-z0-9-]+\.svg$/.test(t) && existsSync(join(contentDir, "figures", t))) ||
        (t?.type === "pipeline" && Array.isArray(t.steps) && t.steps.length > 1),
      `${where}.thumb must be a file in content/figures or a pipeline`,
    );
    if (Array.isArray(t?.steps)) {
      checkKeys(errors, `${where}.thumb`, t, KEYS.thumb);
      t.steps.filter((step) => !isStr(step)).forEach((step) => {
        checkKeys(errors, `${where}.thumb.steps`, step, KEYS.step);
        check(errors, isStr(step?.label), `${where}.thumb.steps: each is a string, or has a label`);
      });
    }
  }
  check(errors, e?.draft === undefined || typeof e.draft === "boolean", `${where}.draft must be boolean`);
}
/** Validate the parsed timeline.json; returns it unchanged or throws. */
export function validateTimeline(data, contentDir = "") {
  const errors = [];
  const site = data?.site;
  checkKeys(errors, "site", site, KEYS.site);
  check(errors, isStr(site?.name), "site.name is required");
  check(errors, site?.motto === undefined || isStr(site.motto), "site.motto must be a non-empty string");
  check(errors, site?.intro === undefined || isStr(site.intro), "site.intro must be a non-empty string");
  checkLinks(errors, "site", site?.links, contentDir);

  check(errors, Array.isArray(data?.entries), "entries must be an array");
  (data?.entries || []).forEach((e, i) => checkEntry(errors, `entries[${i}]`, e, contentDir));

  const ids = (data?.entries || []).map((e) => e?.id);
  const dupes = ids.filter((id, i) => ids.indexOf(id) !== i);
  check(errors, dupes.length === 0, `duplicate ids: ${dupes.join(", ")}`);

  if (errors.length) throw new ContentError(`timeline.json:\n  - ${errors.join("\n  - ")}`);
  return data;
}
/**
 * Parse + validate one note file. A note may borrow its body from a Markdown
 * file elsewhere in the repo (`source: docs/primer/01-….md`), so a primer is
 * written once and published as-is; its leading `# Title` is dropped.
 */
export function parseNote(file, raw, repoRoot) {
  const errors = [];
  const m = NOTE_FILE.exec(file);
  check(errors, m, `${file}: name must be YYYY-MM-DD-kebab-slug.md`);
  const { data, content } = matter(raw);
  checkKeys(errors, file, data, KEYS.note);
  // gray-matter turns bare YAML dates into Date objects; normalise to string.
  const date =
    data.date instanceof Date ? data.date.toISOString().slice(0, 10) : data.date;
  check(errors, isStr(data.title), `${file}: title is required`);
  check(errors, isDay(date), `${file}: date must be a real YYYY-MM-DD day`);
  check(errors, !m || date === m[1], `${file}: date must match the filename`);
  check(errors, isStr(data.summary), `${file}: summary is required`);
  check(errors, data.draft === undefined || typeof data.draft === "boolean", `${file}: draft must be boolean`);
  check(errors, data.inline === undefined || typeof data.inline === "boolean", `${file}: inline must be boolean`);
  let body = content;
  if (data.source !== undefined) {
    const path = resolve(repoRoot, String(data.source));
    check(errors, !relative(repoRoot, path).startsWith(".."), `${file}: source must be inside the repo`);
    check(errors, existsSync(path), `${file}: source '${data.source}' not found`);
    check(errors, !content.trim(), `${file}: a note with a source must have no body of its own`);
    if (!errors.length) body = readFileSync(path, "utf8").replace(/^#\s.*\n+/, "");
  }
  if (errors.length) throw new ContentError(errors.join("\n"));
  return {
    file,
    slug: m[2],
    title: data.title,
    date,
    summary: data.summary,
    draft: data.draft === true,
    // Short notes expand in place on the home page instead of getting their own page.
    inline: data.inline === true,
    source: data.source ? String(data.source) : null,
    body,
  };
}

/** Parse one project walkthrough (content/projects/<slug>.md). */
export function parseProject(file, raw) {
  const errors = [];
  const m = PROJECT_FILE.exec(file);
  check(errors, m, `${file}: name must be kebab-slug.md`);
  const { data, content } = matter(raw);
  checkKeys(errors, file, data, KEYS.project);
  check(errors, isStr(data.title), `${file}: title is required`);
  check(errors, isStr(data.summary), `${file}: summary is required`);
  check(errors, isStr(content), `${file}: the walkthrough has no body`);
  check(errors, data.draft === undefined || typeof data.draft === "boolean", `${file}: draft must be boolean`);
  if (errors.length) throw new ContentError(errors.join("\n"));
  return { file, slug: m[1], title: data.title, summary: data.summary, draft: data.draft === true, body: content };
}

function readMarkdownDir(dir, parse, errors) {
  if (!existsSync(dir)) return [];
  const out = [];
  for (const f of readdirSync(dir).filter((name) => name.endsWith(".md"))) {
    try {
      out.push(parse(f, readFileSync(join(dir, f), "utf8")));
    } catch (err) {
      errors.push(err.message);
    }
  }
  return out;
}

/** Load everything under `contentDir`. Notes are sorted newest first. */
export function loadContent(contentDir) {
  const timeline = validateTimeline(
    JSON.parse(readFileSync(join(contentDir, "timeline.json"), "utf8")),
    contentDir,
  );
  const errors = [];
  const repoRoot = join(contentDir, "..");
  const notes = readMarkdownDir(join(contentDir, "notes"), (f, raw) => parseNote(f, raw, repoRoot), errors);
  const projects = readMarkdownDir(join(contentDir, "projects"), parseProject, errors);

  const slugs = [...notes, ...projects].map((n) => n.slug);
  const dupes = slugs.filter((x, i) => slugs.indexOf(x) !== i);
  if (dupes.length) errors.push(`duplicate page slugs: ${dupes.join(", ")}`);
  // Pages sit at the site root, beside the terminal and the built assets.
  for (const slug of slugs.filter((x) => RESERVED_SLUGS.includes(x))) {
    errors.push(`page slug '${slug}' is reserved`);
  }

  // Every on-site walkthrough has a page, and every page is reachable.
  const pages = new Set(projects.map((p) => `/${p.slug}/`));
  const linked = new Set();
  for (const e of timeline.entries) {
    if (!e.walkthrough?.startsWith("/")) continue;
    linked.add(e.walkthrough);
    if (!pages.has(e.walkthrough)) errors.push(`entry '${e.id}': no content/projects page for ${e.walkthrough}`);
  }
  for (const p of pages) if (!linked.has(p)) errors.push(`content/projects page ${p} is not linked from any entry`);

  if (errors.length) throw new ContentError(errors.join("\n"));
  notes.sort((a, b) => b.date.localeCompare(a.date));
  return { timeline, notes, projects };
}
/** Every draft still in the content, for the production gate. */
export function listDrafts({ timeline, notes, projects = [] }) {
  const site = timeline.site.draft ? ["site header"] : [];
  return [
    ...site,
    ...timeline.entries.filter((e) => e.draft).map((e) => `entry '${e.id}'`),
    ...projects.filter((p) => p.draft).map((p) => `walkthrough '${p.slug}'`),
    ...notes.filter((n) => n.draft).map((n) => `note '${n.slug}'`),
  ];
}
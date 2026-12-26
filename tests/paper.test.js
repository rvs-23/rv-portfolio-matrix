/**
 * @file tests/paper.test.js
 * The paper site's build contract: the Markdown dialect fails loudly, content
 * validates, and the release modes hold. Links are checked on the built site,
 * by tests/check-dist.mjs.
 */

import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { describe, expect, it } from "vitest";

import { renderMarkdown, MarkdownError } from "../portfolio/markdown.js";
import { parseLinearFlowchart } from "../portfolio/figures.js";
import { loadContent, validateTimeline, parseNote, parseProject, listDrafts } from "../portfolio/content.js";
import { homePage } from "../portfolio/home.js";
import { fretboardPage } from "../portfolio/fretboard.js";
import { SKILL_ICONS } from "../portfolio/icons.js";
import { notePage, projectPage, feedXml, sitemapXml } from "../portfolio/templates.js";
import { checkLink, collectLinks } from "./check-links.mjs";
import { markScroller } from "../portfolio/client/scroll.js";
import { resolveMode, generate, terminalIndex } from "../portfolio/vite-plugin.js";

const root = fileURLToPath(new URL("..", import.meta.url));
const contentDir = join(root, "content");
const figuresDir = join(contentDir, "figures");
const md = (src) => renderMarkdown(src, { file: "t.md", figuresDir }).html;

describe("markdown dialect", () => {
  it("renders margin notes, callouts and small caps", () => {
    const html = md(':::margin{label="RAG"}\nLooks things up.\n:::\n\n:::tip\nHi.\n:::\n\nA [b]{.smallcaps} c.');
    expect(html).toContain('<aside class="margin-note"><p class="margin-term">RAG</p>');
    expect(html).toContain('class="callout callout-tip"');
    expect(html).toContain('<span class="sc">b</span>');
  });

  it("inlines a figure and numbers it", () => {
    const html = md("![Retrieve, then answer.](figures/boundary.svg)");
    expect(html).toMatch(/<figure class="fig"><div class="fig-art" style="--fig-w:\d+px"><svg/);
    expect(html).toContain('<span class="fig-no">Fig. 1</span> — Retrieve, then answer.');
  });

  it("leaves prose colons alone", () => {
    expect(md("a ratio of a:b and 10:30")).toContain("a ratio of a:b and 10:30");
  });

  it.each([
    ["a script link", "[x][1]\n\n[1]: javascript:alert(1)"],
    ["a protocol-relative link", "[x]\n\n[x]: //evil.example"],
    ["a remote image", "![x][1]\n\n[1]: https://example.com/a.svg"],
    ["an inline image", "text ![x][1] text\n\n[1]: figures/boundary.svg"],
  ])("holds %s written by reference to the same rules", (_what, src) => {
    expect(() => md(src)).toThrow(/^t\.md:1 — /);
  });

  it("follows a good reference, to a link or a figure", () => {
    expect(md('[x][A]\n\n[a]: /thing/ "T"')).toContain('<a href="/thing/" title="T">x</a>');
    expect(md("![C.][f]\n\n[f]: figures/boundary.svg")).toContain('<span class="fig-no">Fig. 1</span> — C.');
  });

  it.each(["a:b[note]", "a:b{.x} end", "a:b[]", "a:b{}", "a:b[c]{#i k=v}", "a:b[x:y[z]]", "::b[n]{a=1}"])("keeps %s as typed", (src) => {
    expect(md(src)).toBe(`<p>${src}</p>`);
  });

  it("keeps Markdown working inside brackets after a colon", () => {
    expect(md("a:b[see *this* and [l](/x/)]{.y} z")).toBe('<p>a:b[see <em>this</em> and <a href="/x/">l</a>]{.y} z</p>');
    expect(() => md("a:b[[l](javascript:x)]")).toThrow(MarkdownError);
  });

  it("gives headings ids to link to, on a page of their own only", () => {
    const src = "## How it's `made`\n\n## Übersicht\n\n## How its made\n\n## Main";
    const page = renderMarkdown(src, { file: "t.md", figuresDir, ownPage: true }).html;
    expect([...page.matchAll(/<h2 id="([^"]+)"/g)].map((m) => m[1])).toEqual(["how-its-made", "übersicht", "how-its-made-1", "main-1"]);
    expect(md(src)).not.toContain(" id=");
  });

  it.each([
    ["raw HTML", "<b>x</b>"],
    ["an unknown block", ":::nope\nx\n:::"],
    ["a block left open", ":::note\nbody\n\n## Next section\n\nrest"],
    ["a misspelt label", ':::margin{lable="RAG"}\nx\n:::'],
    ["a remote image", "![x](https://example.com/a.svg)"],
    ["an image escaping figures/", "![x](../secret.svg)"],
    ["a missing figure", "![x](figures/nope.svg)"],
    ["an inline image", "text ![x](figures/boundary.svg) text"],
    ["a branching mermaid chart", "```mermaid\nflowchart LR\n  A --> B\n  A --> C\n```"],
  ])("rejects %s with file and line", (_what, src) => {
    expect(() => md(src)).toThrow(MarkdownError);
    expect(() => md(src)).toThrow(/^t\.md:\d+ — /);
  });
});

describe("mermaid flowcharts", () => {
  it("parses a linear chain, labels and caption", () => {
    const chart = parseLinearFlowchart("flowchart LR\n  %% caption: Hi\n  A[One] --> B[Two]\n  B --> C[Three]");
    expect(chart.steps.map((s) => s.label)).toEqual(["One", "Two", "Three"]);
    expect(chart.loop).toBe(false);
    expect(chart.caption).toBe("Hi");
  });

  it("recognises a loop back to the start", () => {
    expect(parseLinearFlowchart("flowchart TD\n A --> B\n B --> C\n C --> A").loop).toBe(true);
  });

  it("rejects a loop into the middle", () => {
    expect(() => parseLinearFlowchart("flowchart TD\n A --> B\n B --> C\n C --> B")).toThrow();
  });
});

describe("content", () => {
  it("the repo's content validates", () => {
    expect(() => loadContent(contentDir)).not.toThrow();
  });

  it("collects every timeline problem at once", () => {
    const bad = { site: {}, entries: [{ id: "Bad Id", kind: "job", start: "May", walkthrough: "/x" }] };
    let message = "";
    try {
      validateTimeline(bad);
    } catch (err) {
      message = err.message;
    }
    for (const part of ["site.name", "entries[0].id", "entries[0].kind", "entries[0].start", "entries[0].label", "entries[0].summary", "entries[0].walkthrough"]) {
      expect(message).toContain(part);
    }
  });

  it("rejects a logo that isn't in content/logos", () => {
    const data = JSON.parse(JSON.stringify(loadContent(contentDir).timeline));
    data.entries[0].logo = "nope.svg";
    expect(() => validateTimeline(data, contentDir)).toThrow(/logo 'nope\.svg'/);
  });

  it("rejects an icon that isn't in content/icons", () => {
    const data = JSON.parse(JSON.stringify(loadContent(contentDir).timeline));
    data.entries[0].icon = "nope";
    data.site.links[0].icon = "../logos/x";
    expect(() => validateTimeline(data, contentDir)).toThrow(/links\[0\]\.icon[\s\S]*entries\[0\]\.icon 'nope'/);
  });

  it("rejects an entry whose on-site walkthrough has no page", () => {
    const data = JSON.parse(JSON.stringify(loadContent(contentDir).timeline));
    const dir = mkdtempSync(join(tmpdir(), "content-"));
    data.entries[0].walkthrough = "/missing/";
    writeFileSync(join(dir, "timeline.json"), JSON.stringify(data));
    symlinkSync(join(contentDir, "logos"), join(dir, "logos"));
    symlinkSync(join(contentDir, "figures"), join(dir, "figures"));
    symlinkSync(join(contentDir, "icons"), join(dir, "icons"));
    expect(() => loadContent(dir)).toThrow(/no content\/projects page for \/missing\//);
  });

  it("rejects a note whose date disagrees with its filename", () => {
    const raw = "---\ntitle: T\ndate: 2026-01-02\nsummary: S\n---\nBody";
    expect(() => parseNote("2026-01-01-t.md", raw, root)).toThrow(/match the filename/);
  });

  it("borrows a note body from its source file, dropping the H1", () => {
    const raw = "---\ntitle: T\ndate: 2026-01-01\nsummary: S\nsource: docs/primer/01-the-page-and-its-skin.md\n---\n";
    const note = parseNote("2026-01-01-t.md", raw, root);
    expect(note.body.startsWith("# ")).toBe(false);
    expect(note.body.length).toBeGreaterThan(1000);
  });

  it("refuses a source outside the repo", () => {
    const raw = "---\ntitle: T\ndate: 2026-01-01\nsummary: S\nsource: ../../etc/hosts\n---\n";
    expect(() => parseNote("2026-01-01-t.md", raw, root)).toThrow(/inside the repo/);
  });
});

describe("content rules added after review", () => {
  const base = () => ({
    site: { name: "N" },
    entries: [{ id: "a", kind: "work", start: "2024-03", label: "L", title: "T", summary: "S" }],
  });
  const fails = (edit, re) => {
    const data = base();
    edit(data);
    expect(() => validateTimeline(data, contentDir)).toThrow(re);
  };

  it("rejects impossible months and an end before its start", () => {
    fails((d) => (d.entries[0].start = "2024-13"), /start must be/);
    fails((d) => (d.entries[0].end = "2023"), /end is before its start/);
    const ok = base();
    ok.entries[0].end = "2024"; // a bare year may end a start in that year
    expect(() => validateTimeline(ok, contentDir)).not.toThrow();
  });

  it("rejects a key it doesn't know, wherever it is", () => {
    fails((d) => (d.entries[0].draf = true), /entries\[0\]: unknown draf/);
    fails((d) => (d.site.tagline = "x"), /site: unknown tagline/);
    fails((d) => (d.site.links = [{ label: "x", href: "/x/", icn: "y" }]), /links\[0\]: unknown icn/);
    const front = "title: T\nsummary: S\ndraf: true";
    expect(() => parseProject("t.md", `---\n${front}\n---\nHi.\n`)).toThrow(/t\.md: unknown draf/);
    expect(() => parseNote("2026-01-02-t.md", `---\n${front}\ndate: 2026-01-02\n---\nHi.\n`, root)).toThrow(/unknown draf/);
  });

  it("rejects ids the page uses, and protocol-relative links", () => {
    fails((d) => (d.entries[0].id = "timeline"), /used by the page itself/);
    fails((d) => (d.site.links = [{ label: "x", href: "//evil.example" }]), /href must be/);
  });

  it("rejects a note dated on a day that doesn't exist", () => {
    const raw = "---\ntitle: T\ndate: \"2026-02-30\"\nsummary: S\n---\nHi.\n";
    expect(() => parseNote("2026-02-30-t.md", raw, root)).toThrow(/real YYYY-MM-DD/);
  });

  it("rejects a Markdown link with a script scheme", () => {
    expect(() => md("[x](javascript:alert(1))")).toThrow(MarkdownError);
    expect(md("[x](/thing/) [y](#a) [z](https://a.example)")).toContain('href="/thing/"');
  });
});

describe("wrong types and typos in content", () => {
  const entry = { id: "a", kind: "work", start: "2024", label: "L", title: "T", summary: "S" };
  const message = (data) => {
    try {
      validateTimeline(data, contentDir);
    } catch (err) {
      expect(err.constructor.name).toBe("ContentError");
      return err.message;
    }
    return "";
  };

  it("names the file and every field, all at once", () => {
    const got = message({
      site: { name: 1, dek: 2, links: [null, { label: 3, href: ["/x/"] }] },
      entries: [
        null,
        { ...entry, id: 5, start: 2024, end: 2025, repo: ["https://a.example"] },
        { ...entry, id: "b", thumb: { type: "pipeline", steps: [null, { label: "x", note: 4 }] } },
      ],
    });
    expect(got).toMatch(/^timeline\.json:/);
    const fields = ["site.name", "site.dek", "site.links[0]", "site.links[1].label", "site.links[1].href", "entries[0]", "entries[1].id", "entries[1].start", "entries[1].end", "entries[1].repo", "entries[2].thumb.steps[0]", "entries[2].thumb.steps[1].note"];
    for (const field of fields) expect(got).toContain(`- ${field} must`);
    expect(got.match(/\n {2}- /g)).toHaveLength(fields.length);
    expect(got).toContain("entries[1].start must be text in quotes, not a number");
  });

  it("copes with lists that aren't lists", () => {
    expect(message({ site: { name: "N", links: "x" }, entries: {} })).toMatch(/site\.links must be an array[\s\S]*entries must be an array/);
  });

  it("says which front matter field isn't text", () => {
    expect(() => parseProject("t.md", "---\ntitle: 2024\nsummary: S\n---\nHi.\n")).toThrow("t.md: title must be text in quotes, not a number");
    expect(() => parseNote("2026-01-02-t.md", "---\ntitle: T\nsummary: [a]\ndate: 2026-01-02\n---\nHi.\n", root)).toThrow("summary must be text in quotes, not a list");
  });

  const load = (json, project) => {
    const dir = mkdtempSync(join(tmpdir(), "content-"));
    writeFileSync(join(dir, "timeline.json"), json);
    if (project) {
      mkdirSync(join(dir, "projects"));
      writeFileSync(join(dir, "projects", "t.md"), project);
    }
    return () => loadContent(dir);
  };

  it.each([
    ["a trailing comma", '{\n  "a": 1,\n}', 3],
    ["a comma ending a list", '{\n  "a": [\n    1,\n  ]\n}', 4],
    ["a bare word", '{\n  "a": tru\n}', 2],
    ["a missing comma", '{\n  "a": 1\n  "b": 2\n}', 3],
  ])("gives the file and line for %s", (_what, json, line) => {
    expect(load(json)).toThrow(new RegExp(`^timeline\\.json:${line}: not valid JSON`));
  });

  it("names the file of front matter that isn't YAML", () => {
    const json = JSON.stringify({ site: { name: "N" }, entries: [] });
    expect(load(json, "---\ntitle: a: b\n---\nHi.\n")).toThrow(/^t\.md: /);
  });
});

describe("sideways scrollers", () => {
  const box = (scrollWidth, caption) => {
    const attributes = {};
    return {
      attributes,
      scrollWidth,
      clientWidth: 280,
      closest: () => (caption ? { querySelector: () => ({ textContent: caption }) } : null),
      setAttribute: (name, value) => (attributes[name] = value),
      removeAttribute: (name) => delete attributes[name],
    };
  };

  it("can be focused and are named only while they scroll", () => {
    const figure = box(600, " Fig. 1 — Rain. ");
    markScroller(figure);
    expect(figure.attributes).toEqual({ tabindex: "0", role: "group", "aria-label": "Fig. 1 — Rain." });
    figure.scrollWidth = 280;
    markScroller(figure);
    expect(figure.attributes).toEqual({});
  });

  it("names a code block, which has no caption", () => {
    const code = box(600);
    markScroller(code);
    expect(code.attributes["aria-label"]).toBe("Code sample");
  });
});

describe("checking outside links", () => {
  it("collects each link once, with the pages it is on", () => {
    const a = '<a href="https://a.example/?x=1&amp;y=2">a</a><link href="https://no.example"><a href="/own/">o</a>';
    const links = collectLinks([["/", a], ["/b/", `${a}<pre>&lt;a href="https://code.example"&gt;</pre>`]]);
    expect([...links.keys()]).toEqual(["https://a.example/?x=1&y=2"]);
    expect([...links.get("https://a.example/?x=1&y=2")]).toEqual(["/", "/b/"]);
  });

  const answers = (head, get) => async (_url, { method }) => {
    const status = method === "HEAD" ? head : get;
    if (!status) throw new TypeError("fetch failed");
    return { ok: status < 400, status };
  };

  it.each([
    ["a page that answers", 200, 0, "ok"],
    ["one that only answers GET", 405, 200, "ok"],
    ["a missing page", 404, 404, "dead"],
    ["one that turns robots away", 999, 999, "refused"],
    ["a host that doesn't answer", 0, 0, "dead"],
  ])("judges %s", async (_what, head, get, state) => {
    expect((await checkLink("https://a.example", answers(head, get))).state).toBe(state);
  });
});

describe("release mode", () => {
  it("is review unless told preview or production", () => {
    expect(resolveMode(undefined)).toBe("review");
    expect(resolveMode("preview")).toBe("preview");
    expect(() => resolveMode("yes")).toThrow(/PAPER_PUBLISH/);
  });

  // A throwaway output dir, so tests never touch a dev server's pages.
  const outDir = () => mkdtempSync(join(tmpdir(), "paper-"));

  it("writes the home page and each walkthrough in preview", () => {
    const dir = outDir();
    const { files, projects } = generate({ root, mode: "preview", outDir: dir });
    expect(files[0]).toBe(join(dir, "index.html"));
    expect(projects.length).toBeGreaterThan(0);
    expect(readdirSync(dir)).toEqual(expect.arrayContaining(["index.html", ...projects.map((p) => p.slug)]));
  });
});

describe("a finished site (no drafts)", () => {
  // A small site of its own, so the strict path is tested before launch too.
  const site = mkdtempSync(join(tmpdir(), "paper-site-"));
  mkdirSync(join(site, "content", "notes"), { recursive: true });
  mkdirSync(join(site, "content", "projects"));
  symlinkSync(join(contentDir, "icons"), join(site, "content", "icons"));
  writeFileSync(
    join(site, "content", "timeline.json"),
    JSON.stringify({
      site: { name: "Test <Person>", dek: "Builder" },
      entries: [
        { id: "job", kind: "work", start: "2024-03", end: "present", label: "Org", title: "Role", summary: "Did things." },
        { id: "thing", kind: "project", start: "2025-01", label: "Pet project", title: "Thing", summary: "A thing.", walkthrough: "/thing/" },
      ],
    }),
  );
  writeFileSync(join(site, "content", "projects", "thing.md"), "---\ntitle: Thing\nsummary: A thing.\n---\nBody.\n");
  writeFileSync(join(site, "content", "notes", "2026-01-02-hello.md"), "---\ntitle: Hello & co\ndate: 2026-01-02\nsummary: First.\n---\nHi.\n");
  writeFileSync(join(site, "content", "notes", "2026-01-03-wip.md"), "---\ntitle: Wip\ndate: 2026-01-03\nsummary: Not yet.\ndraft: true\n---\nHi.\n");

  writeFileSync(join(site, "content", "notes", "2026-01-04-short.md"), "---\ntitle: Short\ndate: 2026-01-04\nsummary: Brief.\ninline: true\n---\nAll of it.\n");

  const build = (mode) => {
    const dir = mkdtempSync(join(tmpdir(), "paper-out-"));
    const result = generate({ root: site, mode, outDir: dir });
    return { dir, result, home: readFileSync(join(dir, "index.html"), "utf8") };
  };

  it("production ships clean pages and leaves draft notes out", () => {
    const { dir, result, home } = build("production");
    expect(home).not.toContain("noindex");
    expect(home).not.toContain("draft-tag");
    expect(home).not.toContain("preview-banner");
    expect(home).toContain("Test &lt;Person&gt;");
    expect(readdirSync(dir).sort()).toEqual(["404.html", "fretboard", "hello", "index.html", "thing"]);
    expect(result.notes.map((n) => n.slug)).toEqual(["short", "hello"]);
    // A short note has no page: it is read in the timeline, where its feed link leads.
    expect(home).toMatch(/id="note-short"[\s\S]*All of it\./);
  });

  it("review ships everything indexed, with drafts tagged; preview adds noindex", () => {
    const review = build("review");
    expect(review.home).toContain('class="draft-tag"');
    expect(review.home).not.toContain("noindex");
    expect(readdirSync(review.dir)).toContain("wip");
    expect(build("preview").home).toContain('content="noindex"');
  });

  /** A copy of this site's words, to break. */
  const copy = () => {
    const dir = mkdtempSync(join(tmpdir(), "paper-copy-"));
    cpSync(join(site, "content"), join(dir, "content"), { recursive: true });
    return { dir, outDir: join(dir, "out"), timeline: join(dir, "content", "timeline.json") };
  };

  it("production refuses an unfinished entry, and leaves the last pages alone", () => {
    const { dir, outDir, timeline } = copy();
    generate({ root: dir, mode: "production", outDir });
    const data = JSON.parse(readFileSync(timeline, "utf8"));
    data.entries[0].draft = true;
    writeFileSync(timeline, JSON.stringify(data));
    expect(() => generate({ root: dir, mode: "production", outDir })).toThrow(/drafts remain/);
    expect(readdirSync(outDir)).toContain("index.html");
  });

  it("a typo in a walkthrough leaves the last pages alone", () => {
    const { dir, outDir } = copy();
    generate({ root: dir, mode: "review", outDir });
    writeFileSync(join(dir, "content", "projects", "thing.md"), "---\ntitle: Thing\nsummary: A thing.\n---\n<b>no</b>\n");
    expect(() => generate({ root: dir, mode: "review", outDir })).toThrow(/thing\.md/);
    expect(readdirSync(outDir).sort()).toEqual(["404.html", "fretboard", "hello", "index.html", "thing", "wip"]);
  });

  it("the 404 page is never indexed, and claims no address", () => {
    const html = readFileSync(join(build("production").dir, "404.html"), "utf8");
    expect(html).toContain('content="noindex"');
    expect(html).not.toMatch(/canonical|og:url/);
  });

  it("marks a draft note in the feed, as its page does", () => {
    const { result } = build("review");
    const feed = feedXml(result.notes, { site: result.site });
    expect(feed).toContain("<title>Wip (in review)</title>");
    expect(feed.match(/in review/g)).toHaveLength(1);
  });

  it("feed, sitemap and the terminal's index list the same pages", () => {
    const { result } = build("production");
    const feed = feedXml(result.notes, { site: result.site });
    expect(feed).toContain("<title>Hello &amp; co</title>");
    expect(feed).toContain("<link>https://rvs23.dev/hello/</link>");
    const sitemap = sitemapXml(result.notes, result.projects);
    expect(sitemap.match(/<loc>/g)).toHaveLength(3);
    expect(sitemap).not.toContain("/matrix/");
    const index = terminalIndex(result.notes, result.projects);
    expect(index.about).toBe("/");
    expect(index.notes.map((n) => n.url)).toEqual(["/#note-short", "/hello/"]);
    expect(index.projects[0].url).toBe("/thing/");
  });
});

describe("rendered pages", () => {
  const content = loadContent(contentDir);
  const ctx = {
    mode: "preview",
    site: content.timeline.site,
    timeline: content.timeline,
    notes: content.notes,
    projects: content.projects,
    figuresDir,
    iconsDir: join(contentDir, "icons"),
    buildDate: "2026-01-01",
  };
  const home = homePage(ctx);
  const pages = new Map([["/", home]]);
  for (const n of content.notes.filter((n) => !n.inline)) {
    pages.set(`/${n.slug}/`, notePage(n, ctx));
  }
  for (const p of content.projects) {
    pages.set(`/${p.slug}/`, projectPage(p, ctx));
  }

  it("shows every entry in the lists and in the timeline", () => {
    const ids = [...content.timeline.entries.map((e) => e.id), ...content.notes.map((n) => `note-${n.slug}`)];
    expect([...home.matchAll(/class="row" href="#([^"]+)"/g)].map((m) => m[1]).sort()).toEqual([...ids].sort());
    expect([...home.matchAll(/<article class="ev[^>]* id="([^"]+)"/g)].map((m) => m[1]).sort()).toEqual([...ids].sort());
  });

  it("is a full page without a script: the name, and no id twice", () => {
    expect(home).toContain(`<h1>${content.timeline.site.name}</h1>`);
    expect(home).toMatch(/<noscript><style>[^<]*\.tl/);
    const ids = [...home.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]);
    expect(ids).toEqual([...new Set(ids)]);
  });

  it("keeps the fretboard hidden: not indexed, and linked from no page", () => {
    const fretboard = fretboardPage(ctx);
    expect(fretboardPage({ ...ctx, mode: "review" })).toContain('content="noindex"');
    for (const html of pages.values()) expect(html).not.toContain("/fretboard/");
    const shown = [...fretboard.matchAll(/href="\/#([^"]+)" data-id/g)].map((m) => m[1]);
    expect(shown.sort()).toEqual([...home.matchAll(/class="row" href="#([^"]+)"/g)].map((m) => m[1]).sort());
    for (const id of shown) expect(fretboard).toContain(`data-for="${id}"`);
  });

  it("plays a semitone per fret, from each string's open note", () => {
    const note = (id) => fretboardPage(ctx).match(new RegExp(`data-id="${id}"[^>]*data-note="([^"]+)"`))[1];
    expect(note("ontologize")).toBe("G"); // Work is the low E; 2025 is the third fret
    expect(note("osmania")).toBe("G♯"); // Study is A; 2017 is the eleventh
  });

  it("has a file for every skill with an icon", () => {
    const files = readdirSync(join(contentDir, "icons"));
    for (const name of Object.values(SKILL_ICONS)) expect(files).toContain(`${name}.svg`);
  });

  it("carries no Matrix styling or scripts", () => {
    expect(home).not.toMatch(/style\.css|themes\.css|main\.js|matrix-canvas/);
  });
});

describe("terminal commands for the paper site", async () => {
  const { default: about } = await import("../matrix/js/commands/about.js");
  const { default: notes } = await import("../matrix/js/commands/notes.js");
  const run = (cmd, paper) => {
    const out = [];
    cmd([], { appendToTerminal: (h) => out.push(h), paper });
    return out.join("");
  };

  it("say 'not yet' when the build didn't publish", () => {
    expect(run(about, null)).toContain("isn't published yet");
    expect(run(notes, null)).toContain("No notes published yet");
  });

  it("link to the page and escape note fields", () => {
    const paper = { about: "/", notes: [{ title: "<b>x</b>", date: "2026-01-01", summary: "s", url: "/x/" }] };
    expect(run(about, paper)).toContain('href="/"');
    const html = run(notes, paper);
    expect(html).toContain("&lt;b&gt;x&lt;/b&gt;");
    expect(html).not.toContain("<b>x</b>");
  });
});

describe("the shape of the home page", async () => {
  const { chapters, newestYear, timelineItems, twoColumns, yearRows } = await import("../portfolio/timeview.js");
  const entry = (id, kind, org, start, end) => ({ id, kind, label: org, start, end });
  const items = timelineItems([
    entry("school", "study", "School", "2017-05", "2020-05"),
    entry("masters", "study", "Uni · College", "2020-08", "2022-05"),
    entry("tutor", "work", "Tutors", "2020-11", "2021-12"),
    { ...entry("junior", "work", "Firm GBS", "2022-10", "2024-10"), org: "Firm" },
    { ...entry("senior", "work", "Firm GBS", "2024-10", "2025-08"), org: "Firm" },
    entry("firm-tool", "project", "Firm", "2023"),
    entry("now", "work", "Now", "2025-08", "present"),
    entry("before-all", "project", "Pet project", "2015"),
    entry("in-gap", "project", "Pet project", "2022-07"),
    entry("on-the-day", "project", "Pet project", "2025-08"),
    entry("while-tutoring", "writing", "Medium", "2021-05"),
  ], [{ slug: "hi", date: "2026-01-02", title: "Hi", summary: "S" }]);
  const ids = (list) => list.map((e) => e.id);
  const list = chapters(items);
  const chapter = (org) => list.find((c) => c.org === org);

  it("has a chapter per job or degree, latest end first", () => {
    expect(list.map((c) => c.org)).toEqual(["Now", "Firm", "Uni", "Tutors", "School"]);
    expect([chapter("Firm").start, chapter("Firm").end]).toEqual(["2022-10", "2025-08"]);
  });

  it("keeps what was done for an employer with that employer", () => {
    expect(ids(chapter("Firm").own)).toEqual(["senior", "junior", "firm-tool"]);
  });

  it("puts the rest in the chapter it began in", () => {
    expect(ids(chapter("Now").pets)).toEqual(["note-hi", "on-the-day"]);
    expect(ids(chapter("Uni").pets)).toEqual(["in-gap", "while-tutoring"]);
    expect(ids(chapter("School").pets)).toEqual(["before-all"]);
  });

  it("lets a job held during a degree stand alone", () => {
    expect(chapter("Tutors").pets).toEqual([]);
  });

  it("splits the columns where they come out most even", () => {
    const c = (org, n) => ({ org, own: Array(n).fill({}), pets: [] });
    expect(twoColumns([c("a", 3), c("b", 5), c("c", 5), c("d", 2)]).map((x) => x.map((y) => y.org))).toEqual([["a", "b"], ["c", "d"]]);
    expect(twoColumns([c("a", 1)])).toEqual([[c("a", 1)], []]);
  });

  it("shows every entry once in the chapters", () => {
    expect(ids(list.flatMap((c) => [...c.own, ...c.pets])).sort()).toEqual(ids(items).sort());
  });

  it("has a row per year that has something, ongoing things in the newest", () => {
    const rows = yearRows(items, 2027);
    expect(rows.map((r) => r.year)).toEqual([2027, 2026, 2025, 2024, 2023, 2022, 2021, 2020, 2017, 2015]);
    expect(ids(rows[0].left)).toEqual(["now"]);
    expect(rows[0].right).toEqual([]);
  });

  it("puts jobs and work for an employer on the left of the line", () => {
    const rows = yearRows(items, 2027);
    expect(ids(rows.flatMap((r) => r.left)).sort()).toEqual(["firm-tool", "junior", "now", "senior", "tutor"]);
  });

  it("never shows a newest year before 2027", () => {
    expect(newestYear("2026-12-23")).toBe(2027);
    expect(newestYear("2029-01-01")).toBe(2029);
  });
});

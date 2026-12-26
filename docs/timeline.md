# The portfolio

The pages at `/`, `/<slug>/` and `/fretboard/`: what they show, how to change what they say, and how they are generated. For setup and deployment see [development.md](development.md).

## Contents

- [At a glance](#at-a-glance)
- [Add or change an entry](#add-or-change-an-entry)
- [Entry fields](#entry-fields)
- [Write a walkthrough](#write-a-walkthrough)
- [The Markdown it accepts](#the-markdown-it-accepts)
- [Figures](#figures)
- [Notes](#notes)
- [Drafts](#drafts)
- [How a page is generated](#how-a-page-is-generated)
- [Where to change what](#where-to-change-what)
- [Gotchas](#gotchas)

## At a glance

The home page shows the same entries two ways.

- **Signal,** the default: the name in a field of characters, then a list per *chapter*. Clicking a line opens the entry in place.
- **The timeline,** behind the Timeline checkbox: a line of years with work on the left, projects and learning on the right.

Chapters are worked out from the data; there is no list of employers in the code:

1. A chapter is an organisation that has a job or a degree. The one that ended last comes first.
2. Entries with the same `org` belong to it.
3. Everything else goes under "Pet projects" in the latest chapter that had begun by then.
4. A chapter that ran wholly inside another, like a part-time job during a degree, takes no pet projects.

`/fretboard/` shows the entries on a guitar neck. It is hidden on purpose: no page links to it, and it is `noindex` and absent from the sitemap.

Everything comes from files in `content/`. The code in `portfolio/` reads them, validates them, and writes static HTML during the Vite build. The code in `portfolio/client/` runs in the browser and only adds to that HTML: without it, the home page shows the name as text, the lists, and the timeline below them.

| Address | Shows |
|---|---|
| `/` | The lists |
| `/#timeline` | The timeline |
| `/#nebula` | The timeline, at that entry |

```mermaid
flowchart LR
    json["content/timeline.json"] --> load["Load and validate<br/>(content.js)"]
    md["content/projects/*.md<br/>content/notes/*.md"] --> load
    load --> render["Render HTML<br/>(templates.js, markdown.js)"]
    render --> out[".generated/build/ (generated)"]
    out --> vite["Vite build"]
    vite --> dist["dist/index.html<br/>dist/&lt;slug&gt;/index.html"]
```

## Add or change an entry

Every dated thing is one object in the `entries` array of [`content/timeline.json`](../content/timeline.json). Order in the file does not matter; the page sorts by `start`.

```json
{
  "id": "hisaab-tracker",
  "kind": "project",
  "start": "2026-06",
  "label": "Pet project",
  "title": "Hisaab, a finances tracker",
  "summary": "A local app for two people that replaced a finance spreadsheet.",
  "icon": "coins",
  "skills": ["Python", "Streamlit", "pytest"],
  "repo": "https://github.com/rvs-23/hisaab-tracker",
  "draft": true
}
```

Save the file and the dev server reloads the page. A mistake (a missing field, a misspelt key, a logo that does not exist) stops the build and lists every problem at once.

The header comes from the `site` object in the same file: `name`, `motto`, `intro`, `links`, `description` (for search engines) and `dek` (a line of titles, used by the RSS feed).

## Entry fields

| Field | Required | What it is |
|---|---|---|
| `id` | yes | Kebab-case, unique. It is the entry's anchor on the page (`/#nebula`). `main`, `timeline`, `colophon` and `note-…` are taken. |
| `kind` | yes | `work`, `study`, `project` or `writing`. A job or a degree is a main event: it makes a chapter, and gets a larger title and its skills in the timeline. |
| `start` | yes | `YYYY` or `YYYY-MM`. Decides the order, the chapter and the year. |
| `end` | no | `YYYY`, `YYYY-MM` or `"present"`, not before `start`. Shown as "Oct 2022 – Aug 2025". Something still `"present"` sits in the newest year. |
| `label` | yes | Who or what it was for: an organisation, or "Pet project". |
| `org` | no | The organisation it belongs to, when the label says more or less than that. Defaults to the label up to " · ". |
| `title` | yes | The entry's name. |
| `summary` | yes | One line. |
| `logo` | no | A file in `content/logos/` (`.svg` or `.png`). Shown beside the entry. |
| `icon` | no | A file in `content/icons/`, named without `.svg`. Used when there is no logo. |
| `skills` | no | A list of strings. Shown for jobs and degrees, and on the walkthrough page. |
| `walkthrough` | no | `/<slug>/` for a page in `content/projects/`, or an `https://` article. |
| `repo` | no | An `https://` link, shown as "Code". The title links here when there is no walkthrough. |
| `thumb` | no | A small figure: a file in `content/figures/`, or `{ "type": "pipeline", "steps": [...] }`. |
| `tag` | no | A boxed word before the label, such as `"Explainer"`. |
| `body` | no | Extra Markdown under the summary. Rarely needed. |
| `draft` | no | `true` while the wording is not final. See [Drafts](#drafts). |

## Write a walkthrough

A walkthrough is a page of its own at `/<slug>/`, written in Markdown.

1. Create `content/projects/<slug>.md`:

   ```markdown
   ---
   title: Nebula, a retrieval assistant
   summary: One line, shown under the title and to search engines.
   draft: true
   ---

   ## What it is

   Body text.
   ```

2. Point an entry at it: `"walkthrough": "/<slug>/"`.

The build fails if an entry names a page that does not exist, or a page exists that no entry links to. A slug may not collide with a folder the site already uses (`matrix`, `assets`, `config` and a few others).

## The Markdown it accepts

Standard Markdown with tables and footnotes, plus a small set of extras. Anything outside this list fails the build with the file and line, so a typo cannot ship as broken layout.

| You write | You get |
|---|---|
| `:::margin{label="RAG"}` … `:::` | A note in the margin, with a bold lead-in term |
| `:::note`, `:::tip`, `:::warning` | A ruled callout |
| `:::epigraph` | A large italic quotation |
| `[RAG]{.smallcaps}` | Small capitals |
| `![Caption](figures/rain.svg)` alone in a paragraph | A numbered figure with the SVG inlined |
| A `mermaid` block with a linear `flowchart` | A pipeline figure in the page's own style |

Not allowed: raw HTML, unknown `:::` blocks, images that are not `figures/*.svg`, images inside a sentence, and links that are not `http(s)`, `mailto:`, `#anchor` or root-relative. On a walkthrough or a note with its own page, each heading can be linked to by its words: `## How it works` is `#how-it-works`.

## Figures

Figures are hand-written SVG files in `content/figures/`, inlined into the page so they take the page's ink colour and can animate.

- Use `stroke="currentColor"` and no fills, so the figure follows the page's ink.
- Give a path `class="d"` and `pathLength="1"` to have it draw itself in when it scrolls into view. Readers who ask for reduced motion see it complete.
- `class="soft"` draws a stroke in the hairline grey; `class="fill"` fills a shape with ink.
- Text inside a figure uses `class="fig-label"` (mono) or `class="fig-note"` (italic).

An entry's `thumb` shows the same figure small on the timeline.

## Notes

A note is a dated piece of writing in `content/notes/YYYY-MM-DD-<slug>.md`, with `title`, `date` and `summary` in its front matter. It joins the entries as writing, gets a page at `/<slug>/`, and appears in the RSS feed at `/feed.xml`. Two options:

- `inline: true` keeps a short note on the home page, in the timeline, with no page of its own.
- `source: docs/primer/01-….md` borrows the body from another Markdown file in the repo, so a document is written once.

There are no notes yet; the first one makes the folder.

## Drafts

Mark anything unfinished with `"draft": true` (entries, and `site` for the header) or `draft: true` (walkthroughs and notes).

- By default a draft is published with a dashed "in review" tag beside it.
- With `PAPER_PUBLISH=production`, a draft entry, header or walkthrough fails the build and is named in the error. Draft notes are left out instead.

When all the copy is final, remove every draft flag and set `PAPER_PUBLISH=production`, so nothing unfinished can ship by accident. [development.md](development.md#release-modes) has the full table.

## How a page is generated

[`portfolio/vite-plugin.js`](../portfolio/vite-plugin.js) runs these steps at the start of every dev and build run.

1. **Load and validate.** [`content.js`](../portfolio/content.js) reads `timeline.json` and every Markdown file, checks each field, and collects all errors before throwing.
2. **Render.** [`home.js`](../portfolio/home.js), [`fretboard.js`](../portfolio/fretboard.js) and [`templates.js`](../portfolio/templates.js) build the pages as template strings, from the pieces in [`parts.js`](../portfolio/parts.js). [`timeview.js`](../portfolio/timeview.js) works out the chapters and year rows. [`markdown.js`](../portfolio/markdown.js) turns Markdown into HTML through unified, remark and rehype; [`figures.js`](../portfolio/figures.js) draws pipeline figures.
3. **Write.** Pages go to `.generated/build/` at the repo root (`.generated/dev/` for the dev server, so a build never disturbs a running one). Both are gitignored and wiped on every run, so a deleted page cannot linger. A `404.html` is written alongside.
4. **Bundle.** The pages are registered as Vite HTML entries, so Vite fingerprints the CSS, scripts, fonts and logos. In the bundle step the plugin moves each page from `.generated/build/` to the site root and writes `feed.xml`, `sitemap.xml` and `robots.txt` (not in preview), `_redirects`, and `config/content/paper.json` (the index the terminal's `about` and `notes` commands read).

In dev, a middleware maps `/` and `/<slug>/` onto the files in `.generated/dev/` and regenerates them when anything in `content/` or `portfolio/` changes.

## Where to change what

| To change | Edit |
|---|---|
| What an entry says, or the header | `content/timeline.json` |
| A walkthrough's text | `content/projects/<slug>.md` |
| How chapters and years are worked out | `portfolio/timeview.js` |
| The HTML of the home page, or of the fretboard | `portfolio/home.js`, `portfolio/fretboard.js` |
| Links, dates, tags, tools | `portfolio/parts.js` |
| Colours, fonts, walkthrough pages | `portfolio/paper.css` |
| How the home page or the fretboard looks | `portfolio/home.css`, `portfolio/fretboard.css` |
| The field of characters, the falling light | `portfolio/client/signal.js`, `line.js`, `light.js` |
| The picture shown for shared links | `public/og.png`, 1200×630 |
| A rule about what content is valid | `portfolio/content.js`, with a test in `tests/paper.test.js` |

## Gotchas

- **`.generated/build/` and `.generated/dev/` are generated.** Edit `content/` or `portfolio/`, never the files in them.
- **A walkthrough is three grid columns wide** (date, text, rail). Text goes in the middle, margin notes in the rail.
- **The newest year is 2027 until 2028 begins,** then the year of the build. It is set in `portfolio/timeview.js`.
- **A bare year sorts as January.** An entry with `"start": "2023"` sits below one with `"start": "2023-03"` in the same year.
- **Skills show for jobs and degrees only.** A project's skills appear on its walkthrough page.
- **Fonts are cut down to the characters the site uses.** A new symbol may need a new file; until then the browser borrows one from the system.
- **Fonts are self-hosted** in `portfolio/fonts/`, never loaded from Google.

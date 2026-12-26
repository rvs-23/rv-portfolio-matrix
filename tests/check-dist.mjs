/**
 * @file tests/check-dist.mjs
 * Post-build check (npm postbuild): dist/ is a whole site. The home page and
 * every listed page exist, no page is orphaned, every internal link lands
 * somewhere, no page breaks the security policy, the feed is valid, and the
 * terminal is intact at /matrix/.
 */

import { existsSync, readFileSync, readdirSync } from "node:fs";

const dist = new URL("../dist/", import.meta.url);
const mode = process.env.PAPER_PUBLISH || "review";
const has = (p) => existsSync(new URL(p, dist));
const read = (p) => readFileSync(new URL(p, dist), "utf8");
const errors = [];
const expect = (cond, msg) => cond || errors.push(msg);

expect(read("matrix/index.html").includes('id="matrix-canvas"'), "the terminal (matrix/index.html) is missing its canvas");

const home = read("index.html");
expect(home.includes('id="timeline"'), "the home page is missing its timeline");
const picture = home.match(/property="og:image" content="https:\/\/[^/]+\/([^"]+)"/)?.[1];
expect(picture && has(picture), "the preview picture (og:image) is not in dist/");
expect(home.includes('name="robots" content="noindex"') === (mode === "preview"), "noindex must be set in preview, and only there");
if (mode === "production") expect(!home.includes('class="draft-tag"'), "a draft shipped in a production build");

const index = JSON.parse(read("config/content/paper.json"));
const pages = [...index.notes, ...(index.projects ?? [])].filter((n) => !n.url.includes("#")).map((n) => n.url);
for (const url of pages) expect(has(`.${url}index.html`), `page missing: ${url}`);
const built = readdirSync(dist, { withFileTypes: true })
  .filter((d) => d.isDirectory() && d.name !== "matrix" && has(`${d.name}/index.html`))
  .map((d) => `/${d.name}/`);
const HIDDEN = ["/fretboard/"]; // a page on purpose, that nothing points to
for (const url of built) expect(pages.includes(url) || HIDDEN.includes(url), `orphan page: ${url}`);
for (const url of HIDDEN) {
  expect(has(`.${url}index.html`) && read(`.${url}index.html`).includes('content="noindex"'), `hidden page missing, or indexed: ${url}`);
  if (has("sitemap.xml")) expect(!read("sitemap.xml").includes(url), `hidden page in the sitemap: ${url}`);
}

// Every link inside the site leads to a file, and every #anchor to an id.
const fileOf = (path) => `.${path}${path.endsWith("/") ? "index.html" : ""}`;
for (const page of ["/", "/404.html", ...built]) {
  // Code samples quote HTML (`href="/css/…"`); only real links count.
  const html = read(fileOf(page)).replace(/<pre>[\s\S]*?<\/pre>|<code>[\s\S]*?<\/code>/g, "");
  for (const [, href] of html.matchAll(/href="([/#][^"]*)"/g)) {
    const [path, anchor] = href.split("#");
    const file = fileOf(path || page);
    const lands = has(file) && (!anchor || read(file).includes(`id="${decodeURIComponent(anchor)}"`));
    expect(lands, `dead link on ${page}: ${href}`);
  }
}

// `_headers` lets no inline script and no other site's files through.
for (const page of ["/", "/404.html", "/matrix/", ...built]) {
  const html = read(fileOf(page));
  expect(!/<script(?![^>]*\ssrc=)|\son[a-z]+="/.test(html), `inline script on ${page}`);
  expect(!/<(script|img|iframe|link rel="stylesheet")[^>]*\s(src|href)="(https?:)?\/\//.test(html), `a file from another site on ${page}`);
}
expect(/frame-ancestors 'none'/.test(read("_headers")), "_headers lost the security policy");

expect(/^<\?xml[\s\S]*<rss version="2\.0">[\s\S]*<\/rss>\s*$/.test(read("feed.xml")), "feed.xml is not RSS");
expect(has("sitemap.xml") === (mode !== "preview"), "sitemap.xml must ship, except in preview");
expect(/^\/recruiter\s+\/\s+301$/m.test(read("_redirects")), "_redirects lost the /recruiter rule");

if (errors.length) {
  console.error(`check-dist failed:\n  - ${errors.join("\n  - ")}`);
  process.exit(1);
}
process.stdout.write(`check-dist ok (${mode})\n`);

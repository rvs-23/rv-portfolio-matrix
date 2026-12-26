/**
 * @file portfolio/templates.js
 * The shell every page shares, the walkthrough, note and 404 pages, the RSS
 * feed and the sitemap. The home page is in home.js.
 */

import { posix } from "node:path";
import { renderMarkdown } from "./markdown.js";
import { esc } from "./escape.js";
import { draftTag, formatDay, linksHtml, toolsHtml, when } from "./parts.js";

export const SITE_URL = "https://rvs23.dev";
const REPO_URL = "https://github.com/rvs-23/rv-portfolio-matrix/blob/main";

/**
 * Shared <head> and body wrapper. `style` and `script` are a page's own files,
 * on top of the shared ones; `head` is anything else it needs there. A page
 * with a `cls` of its own brings its own header; the rest are for reading. A page without a `path` has no address of its own.
 */
export function shell({ title, description, path, body, ctx, cls = "", noindex = false, style, script, head = "", fonts = ["AlegreyaSans-Regular", "AlegreyaSans-Bold"] }) {
  // Only a preview build hides from search engines and says so.
  const preview = ctx.mode === "preview";
  const robots = preview || noindex ? `\n    <meta name="robots" content="noindex" />` : "";
  const banner = preview
    ? `<p class="preview-banner">Preview build — not indexed.</p>`
    : "";
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${esc(title)}</title>
    <meta name="description" content="${esc(description)}" />${robots}
    ${path ? `<link rel="canonical" href="${SITE_URL}${path}" />` : ""}
    <meta property="og:type" content="website" />
    <meta property="og:title" content="${esc(title)}" />
    <meta property="og:description" content="${esc(description)}" />
    ${path ? `<meta property="og:url" content="${SITE_URL}${path}" />` : ""}
    <meta property="og:image" content="${SITE_URL}/og.png" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta property="og:image:alt" content="${esc(ctx.site.name)}, spelled in a field of characters" />
    <meta name="twitter:card" content="summary_large_image" />
    <link rel="alternate" type="application/rss+xml" title="Notes" href="/feed.xml" />
    <link rel="icon" href="/portfolio/icon.svg" type="image/svg+xml" />
    <link rel="icon" href="/portfolio/icon-32.png" sizes="32x32" type="image/png" />
    <link rel="apple-touch-icon" href="/portfolio/icon-180.png" />
    ${fonts.map((f) => `<link rel="preload" href="/portfolio/fonts/${f}.woff2" as="font" type="font/woff2" crossorigin />`).join("\n    ")}
    <link rel="stylesheet" href="/portfolio/paper.css" />${style ? `\n    <link rel="stylesheet" href="${style}" />` : ""}
    <script type="module" src="/portfolio/client/paper.js"></script>${script ? `\n    <script type="module" src="${script}"></script>` : ""}${head ? `\n    ${head}` : ""}
  </head>
  <body class="paper ${cls || "reading"}">
    <a class="skip" href="#main">Skip to content</a>
    ${banner}
    ${
      cls
        ? ""
        : `<header class="runhead"><a class="runhead-name" href="/">${esc(ctx.site.name)}</a>${linksHtml(ctx.site.links, ctx)}</header>`
    }
    <main id="main">
${body}
    </main>
  </body>
</html>
`;
}

/** The page Cloudflare serves for any URL that isn't one of ours. */
export function notFoundPage(ctx) {
  const body = `      <article class="post">
        <header class="post-head">
          <p class="kicker">404</p>
          <h1 class="post-title">Nothing here</h1>
          <p class="dek">That page doesn't exist, or it moved.</p>
        </header>
        <footer class="post-foot"><p><a href="/">← Back to the timeline</a></p></footer>
      </article>`;
  return shell({
    title: `Not found — ${ctx.site.name}`,
    description: "This page doesn't exist.",
    body,
    ctx,
    noindex: true,
  });
}

/**
 * Links written relative to a note's source file: another published source
 * becomes its note URL, any other repo path points at GitHub.
 */
function noteLinkResolver(note, notes) {
  if (!note.source) return undefined;
  const bySource = new Map(notes.filter((n) => n.source).map((n) => [n.source, n]));
  return (url) => {
    if (/^([a-z]+:|#|\/)/i.test(url)) return url;
    const [path, hash = ""] = url.split("#");
    const target = posix.normalize(posix.join(posix.dirname(note.source), path));
    const other = bySource.get(target);
    if (other) return `/${other.slug}/${hash ? `#${hash}` : ""}`;
    return `${REPO_URL}/${target}${hash ? `#${hash}` : ""}`;
  };
}

/** A standalone note page at /<slug>/. */
export function notePage(note, ctx) {
  const { html } = renderMarkdown(note.body, {
    ownPage: true,
    file: `notes/${note.file}`,
    figuresDir: ctx.figuresDir,
    resolveLink: noteLinkResolver(note, ctx.notes),
  });
  const email = ctx.site.links?.find((l) => l.href.startsWith("mailto:"));
  const body = `      <article class="post">
        <header class="post-head">
          <p class="kicker"><time datetime="${note.date}">${formatDay(note.date)}</time> · Notes${draftTag(note, ctx)}</p>
          <h1 class="post-title">${esc(note.title)}</h1>
          <p class="dek">${esc(note.summary)}</p>
        </header>
        <div class="prose">${html}</div>
        <footer class="post-foot">
          ${email ? `<p>Replies → <a href="${esc(email.href)}">email</a></p>` : ""}
          <p><a href="/#timeline">← Back to the timeline</a></p>
        </footer>
      </article>`;
  return shell({
    title: `${note.title} — ${ctx.site.name}`,
    description: note.summary,
    path: `/${note.slug}/`,
    body,
    ctx,
  });
}

/** A project's walkthrough at /<slug>/. */
export function projectPage(project, ctx) {
  const entry = ctx.timeline.entries.find((e) => e.walkthrough === `/${project.slug}/`);
  const { html } = renderMarkdown(project.body, { file: `projects/${project.file}`, figuresDir: ctx.figuresDir, ownPage: true });
  const links = [
    entry?.repo && { label: "Code", href: entry.repo },
    { label: "Back to the timeline", href: `/#${entry?.id ?? "timeline"}` },
  ].filter(Boolean);
  const body = `      <article class="post">
        <header class="post-head">
          <p class="kicker">${esc(entry ? `${entry.label} · ${when(entry)}` : "Project")}${draftTag(project, ctx)}</p>
          <h1 class="post-title">${esc(project.title)}</h1>
          <p class="dek">${esc(project.summary)}</p>
          ${entry ? toolsHtml(entry, ctx) : ""}
        </header>
        <div class="prose">${html}</div>
        <footer class="post-foot">${linksHtml(links, ctx)}</footer>
      </article>`;
  return shell({
    title: `${project.title} — ${ctx.site.name}`,
    description: project.summary,
    path: `/${project.slug}/`,
    body,
    ctx,
  });
}

/** RSS 2.0 over the published notes. */
export function feedXml(notes, ctx) {
  const x = (s) => esc(s).replace(/'/g, "&apos;");
  const items = notes
    .map((n) => {
      const link = n.inline ? `${SITE_URL}/#note-${n.slug}` : `${SITE_URL}/${n.slug}/`;
      return `  <item>
    <title>${x(n.title)}${n.draft ? " (in review)" : ""}</title>
    <link>${link}</link>
    <guid>${link}</guid>
    <pubDate>${new Date(`${n.date}T00:00:00Z`).toUTCString()}</pubDate>
    <description>${x(n.summary)}</description>
  </item>`;
    })
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
<channel>
  <title>${x(ctx.site.name)} — notes</title>
  <link>${SITE_URL}/</link>
  <description>${x(ctx.site.dek || "Notes")}</description>
${items}
</channel>
</rss>
`;
}

export function sitemapXml(notes, projects = []) {
  const urls = [
    "/",
    ...projects.map((p) => `/${p.slug}/`),
    ...notes.filter((n) => !n.inline).map((n) => `/${n.slug}/`),
  ];
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((u) => `  <url><loc>${SITE_URL}${u}</loc></url>`).join("\n")}
</urlset>
`;
}

/**
 * @file portfolio/home.js
 * The home page: Signal (the name in a field of characters, then the entries by
 * chapter) and, behind a checkbox, the timeline. All of it is here as plain
 * HTML. The script only draws the field and opens entries in place.
 */

import { chapters, isMain, newestYear, orgOf, timelineItems, twoColumns, yearRows } from "./timeview.js";
import { esc } from "./escape.js";
import { bodyHtml, draftTag, formatDay, goHtml, linksHtml, markHtml, md, thumbHtml, toolsHtml, whereHtml, years } from "./parts.js";
import { shell } from "./templates.js";

/** What the field spells for an entry: its organisation, or the thing itself. */
const nameOf = (e) => (isMain(e) ? orgOf(e) : e.title.split(",")[0]);

/** A line in the lists. It leads to the same entry in the timeline. */
function rowHtml(e, ctx) {
  return `<li><a class="row" href="#${esc(e.id)}" data-name="${esc(nameOf(e))}"><span class="quiet">${years(e)}</span><span class="mark">${markHtml(e, ctx)}</span><b>${esc(e.title)}</b></a></li>`;
}

function chapterHtml(c, ctx) {
  const list = (items) => `<ul>
              ${items.map((e) => rowHtml(e, ctx)).join("\n              ")}
            </ul>`;
  return `          <section class="chapter">
            <div class="head" data-name="${esc(c.org)}"><h2>${esc(c.org)}</h2><span class="quiet">${years(c)}</span></div>
            ${list(c.own)}${c.pets.length ? `\n            <h3 class="quiet">Pet projects</h3>\n            ${list(c.pets)}` : ""}
          </section>`;
}

function listsHtml(items, ctx) {
  const columns = twoColumns(chapters(items)).map((list) => `        <div>
${list.map((c) => chapterHtml(c, ctx)).join("\n")}
        </div>`);
  return `      <div class="lists">
${columns.join("\n")}
      </div>`;
}

/** An entry in the timeline, in full. The script copies `.words` from here. */
function eventHtml(e, ctx) {
  const href = e.walkthrough ?? e.repo;
  const title = href ? `<a href="${esc(href)}"${href.startsWith("https://") ? ' rel="noopener"' : ""}>${esc(e.title)}</a>` : esc(e.title);
  return `<article class="ev${isMain(e) ? " main" : ""}" id="${esc(e.id)}" data-name="${esc(nameOf(e))}">
              <i class="node" aria-hidden="true"></i>
              <div class="mark">${markHtml(e, ctx)}</div>
              <div class="words">
                <h3>${title}</h3>
                ${whereHtml(e, ctx)}
                <p>${esc(e.summary)}</p>
                ${bodyHtml(e, ctx)}${thumbHtml(e, ctx)}${isMain(e) ? toolsHtml(e, ctx) : ""}
                ${goHtml(e)}
              </div>
            </article>`;
}

function timelineHtml(items, ctx) {
  const newest = newestYear(ctx.buildDate);
  const side = (name, list) => `<div class="side ${name}${list.length ? "" : " empty"}">
            ${list.map((e) => eventHtml(e, ctx)).join("\n            ")}
          </div>`;
  const rows = yearRows(items, newest).map(({ year, left, right }) => `        <section class="stretch${year === newest ? " now" : ""}">
          <h2 class="year">${year}</h2>
          ${side("left", left)}
          ${side("right", right)}
        </section>`);
  return `      <div class="tl" id="timeline">
        <div class="spine" aria-hidden="true"></div>
        <p class="stretch heads"><span>Work</span><span>Projects and learning</span></p>
${rows.join("\n")}
      </div>`;
}

export function homePage(ctx) {
  const { site } = ctx;
  const items = timelineItems(ctx.timeline.entries, ctx.notes);
  const body = `      ${linksHtml(site.links, ctx)}
      <div class="field"><h1>${esc(site.name)}</h1></div>
      <div class="says" tabindex="-1">
        <div class="hello">
          ${site.motto ? `<p class="motto">${esc(site.motto)}${draftTag(site, ctx)}</p>` : ""}
          ${site.intro ? md(site.intro, ctx, "site.intro") : ""}
        </div>
      </div>
      <p class="swap"><label><input type="checkbox" autocomplete="off" /> Timeline</label></p>
${listsHtml(items, ctx)}
${timelineHtml(items, ctx)}
      <footer class="quiet" id="colophon"><p>Updated ${formatDay(ctx.buildDate)}.</p></footer>`;
  return shell({
    title: site.name,
    description: site.description || site.dek || site.name,
    path: "/",
    body,
    ctx,
    cls: "home",
    style: "/portfolio/home.css",
    script: "/portfolio/client/home.js",
    // Without a script the checkbox goes, and the timeline follows the lists.
    head: `<noscript><style>.home .swap { display: none } .home .tl { display: block !important } .home .lists { margin-top: 1.5rem }</style></noscript>`,
  });
}

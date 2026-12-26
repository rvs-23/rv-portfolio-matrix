/**
 * @file tests/check-links.mjs
 * Requests every outside link on the built pages (npm run check-links, after a
 * build). Run by hand: other sites come and go, so it must not stop a build.
 */

import { readFileSync, readdirSync } from "node:fs";
import { join, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

/** Answers that turn away a script, though a person may get the page. */
const REFUSED = [401, 403, 429, 999];
const AT_ONCE = 4;
const TIMEOUT_MS = 15000;

/** Each http(s) link in `pages` (path → HTML), with the pages it is on. */
export function collectLinks(pages) {
  const links = new Map();
  for (const [page, html] of pages) {
    for (const [, raw] of html.matchAll(/<a\s[^>]*?\bhref="(https?:\/\/[^"]+)"/g)) {
      const url = raw.replace(/&quot;/g, '"').replace(/&#x26;|&amp;/g, "&");
      links.set(url, (links.get(url) ?? new Set()).add(page));
    }
  }
  return links;
}

/** HEAD, then GET for the servers that won't answer it. */
export async function checkLink(url, request = fetch) {
  let status;
  let reason;
  for (const method of ["HEAD", "GET"]) {
    try {
      const res = await request(url, { method, headers: { "user-agent": "link-check" }, signal: AbortSignal.timeout(TIMEOUT_MS) });
      await res.body?.cancel();
      if (res.ok) return { state: "ok" };
      status = res.status;
      reason = `HTTP ${status}`;
    } catch (err) {
      status = undefined;
      reason = err.cause?.code ?? err.cause?.message ?? err.message;
    }
  }
  return { state: REFUSED.includes(status) ? "refused" : "dead", reason };
}

async function main() {
  const dist = fileURLToPath(new URL("../dist/", import.meta.url));
  const files = readdirSync(dist, { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith(".html"));
  const pages = files.map((f) => [`/${f.split(sep).join("/").replace(/index\.html$/, "")}`, readFileSync(join(dist, f), "utf8")]);
  const links = [...collectLinks(pages)];
  const results = [];
  let next = 0;
  const worker = async () => {
    while (next < links.length) {
      const [url, on] = links[next++];
      results.push({ url, on: [...on].sort().join(", "), ...(await checkLink(url)) });
    }
  };
  await Promise.all(Array.from({ length: AT_ONCE }, worker));

  const list = (state, heading) => {
    const found = results.filter((r) => r.state === state).sort((a, b) => a.url.localeCompare(b.url));
    if (found.length) process.stdout.write(`\n${heading}:\n${found.map((r) => `  - ${r.url} (${r.reason})\n      on ${r.on}`).join("\n")}\n`);
    return found.length;
  };
  const refused = list("refused", "Refused a robot, check by hand");
  const dead = list("dead", "Failed");
  process.stdout.write(`\ncheck-links: ${links.length} links, ${dead} failed, ${refused} to check by hand\n`);
  if (dead) process.exitCode = 1;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) await main();

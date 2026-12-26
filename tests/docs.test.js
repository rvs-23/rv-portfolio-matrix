/** Every link in the docs leads to a file, and every #anchor to a heading. */

import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const root = resolve(import.meta.dirname, "..");
const inFolder = (folder) => readdirSync(join(root, folder)).filter((f) => f.endsWith(".md")).map((f) => join(folder, f));
const docs = ["README.md", ...inFolder("docs"), ...inFolder("docs/primer")];

/** Code samples show links too; only real ones count. */
const prose = (file) => readFileSync(file, "utf8").replace(/^```[\s\S]*?^```/gm, "").replace(/`[^`\n]*`/g, "");

/** As GitHub names a heading. */
const anchorsOf = (file) =>
  [...prose(file).matchAll(/^#+ (.+)$/gm)].map(([, text]) => text.toLowerCase().replace(/[^\p{L}\p{N}_\- ]/gu, "").replaceAll(" ", "-"));

describe("docs", () => {
  it.each(docs)("%s has no dead link", (doc) => {
    const file = join(root, doc);
    const dead = [...prose(file).matchAll(/\]\((?!https?:|mailto:)([^)#\s]*)(?:#([^)\s]+))?\)/g)]
      .filter(([, path, anchor]) => {
        const target = path ? resolve(dirname(file), path) : file;
        return !existsSync(target) || (anchor && target.endsWith(".md") && !anchorsOf(target).includes(anchor));
      })
      .map(([link]) => link);
    expect(dead).toEqual([]);
  });
});

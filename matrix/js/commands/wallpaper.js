/**
 * @file matrix/js/commands/wallpaper.js
 * Makes a wallpaper of the rain and shows it, with buttons to save it or make
 * another.
 */

import { escapeHtml, isTouch, own } from "../utils.js";

/** At this size on screen, the rain looks as it does in the terminal. */
const SCREEN_HEIGHT = 1080;
const PHONE_WIDTH = 400;

/** Enough for any preview, and quick to draw. */
const THUMB_PX = 900;

const newSeed = () => Math.random().toString(36).slice(2, 8).padEnd(6, "0");

/**
 * What to make, from what was typed: a size, a `#seed`, both or neither.
 * @returns {{ width: number, height: number, scale: number, seed?: string } | { error: string }}
 */
export function readWallpaperArgs(args, { sizes, minSide, maxSide }, byDefault = "4k") {
  let seed;
  let size;
  for (const arg of args.map((a) => a.toLowerCase().replace(/^--?/, ""))) {
    if (/^#[a-z0-9]{1,12}$/.test(arg)) {
      seed = arg.slice(1);
      continue;
    }
    const typed = /^(\d{1,5})[x×](\d{1,5})$/.exec(arg);
    const found = typed ? { width: Number(typed[1]), height: Number(typed[2]) } : own(sizes, arg);
    if (!found || size) {
      return {
        error: `'${arg}' isn't a size. Use ${Object.keys(sizes).join(", ")}, or one like 3440x1440.`,
      };
    }
    size = found;
  }

  const { width, height } = size ?? sizes[byDefault];
  if (Math.min(width, height) < minSide || Math.max(width, height) > maxSide) {
    return { error: `Each side must be ${minSide} to ${maxSide} pixels.` };
  }
  const scale = height > width ? width / PHONE_WIDTH : height / SCREEN_HEIGHT;
  return { width, height, scale, seed };
}

export default function wallpaperCommand(args, context) {
  const { appendToTerminal, config, rainEngine, getCurrentTheme } = context;
  const fail = (text) => appendToTerminal(`<div class='output-error'>${escapeHtml(text)}</div>`);

  const wanted = readWallpaperArgs(args, config.wallpaper, isTouch() ? "phone" : "4k");
  if ("error" in wanted) return fail(wanted.error);
  if (!rainEngine) return fail("The rain is off, so there is nothing to draw.");

  const { width, height, scale } = wanted;
  const long = Math.max(width, height);
  const line = appendToTerminal(
    `<figure class="wallpaper">
      <canvas width="${Math.round((width / long) * THUMB_PX)}" height="${Math.round((height / long) * THUMB_PX)}" role="img" aria-label="Wallpaper preview"></canvas>
      <figcaption>
        <span>${width} × ${height}</span>
        <span data-look></span>
        <button type="button" class="command-chip" data-do="save" aria-live="polite">Save PNG</button>
        <button type="button" class="command-chip" data-do="another">Another</button>
      </figcaption>
    </figure>`,
  );
  const thumb = line.querySelector("canvas");
  const button = (name) => line.querySelector(`[data-do="${name}"]`);

  let name = "";
  /** @type {Promise<Blob | null>} */
  let png = Promise.resolve(null);

  const compose = (seed) => {
    const theme = getCurrentTheme();
    const preset = rainEngine.activePresetName;
    const look = preset && preset !== "default" ? `${theme}-${preset}` : theme;
    name = `rv-rain-${look}-${width}x${height}-${seed}.png`;

    const canvas = rainEngine.wallpaper({ width, height, scale, seed });
    const ctx = thumb.getContext("2d");
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(canvas, 0, 0, thumb.width, thumb.height);
    line.querySelector("[data-look]").textContent = `${look} #${seed}`;
    button("save").textContent = "Save PNG";
    // Encoded straight away, so Save has it ready.
    png = new Promise((resolve) => canvas.toBlob(resolve, "image/png")).then((blob) => {
      canvas.width = 0; // phones run out of canvas memory quickly
      return blob;
    });
  };

  const attempt = async (work) => {
    try {
      await work();
    } catch (error) {
      if (error.name === "AbortError") return; // the share sheet was closed
      console.error("Wallpaper failed:", error);
      fail("This browser couldn't make a picture that size. Try a smaller one, like: wallpaper fhd");
    }
  };

  button("another").addEventListener("click", () => attempt(() => compose(newSeed())));
  button("save").addEventListener("click", () =>
    attempt(async () => {
      const blob = await png;
      if (!blob) throw new Error("no picture");
      await save(blob, name);
      button("save").textContent = "Saved";
    }),
  );
  return attempt(() => compose(wanted.seed ?? newSeed()));
}

/** To the photo library through the share sheet on a phone, else a download. */
async function save(blob, name) {
  const file = new File([blob], name, { type: blob.type });
  if (isTouch() && navigator.canShare?.({ files: [file] })) {
    try {
      return await navigator.share({ files: [file] });
    } catch (error) {
      if (error.name === "AbortError") throw error;
      console.warn("Sharing failed, downloading instead:", error);
    }
  }
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 4000);
}

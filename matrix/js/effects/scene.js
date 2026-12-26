/**
 * @file matrix/js/effects/scene.js
 * A scripted scene: typing waits until it ends, and Esc, Enter or a tap anywhere finishes it at once.
 */

import { decodeReveal, sleep } from "./decode.js";

let playing = false;

/**
 * @param {{ setInputLocked: (locked: boolean) => void }} terminalController
 * @param {(scene: { reveal: typeof decodeReveal, pause: (ms: number) => Promise<void> }) => Promise<void>} script
 *   Waiting through `reveal` and `pause` is what makes it skippable.
 */
export async function playScene(terminalController, script) {
  if (playing) return;
  playing = true;

  const skip = new AbortController();
  const onKey = (e) => {
    if ((e.key !== "Escape" && e.key !== "Enter") || e.repeat) return;
    e.preventDefault();
    // The scene can end before the event moves on, and Esc would then blur the input.
    e.stopPropagation();
    skip.abort();
  };
  // Over everything: a tap then only skips, even on a link or a disabled field.
  const cover = document.createElement("div");
  cover.className = "scene-cover";
  cover.addEventListener("click", () => skip.abort());

  try {
    terminalController.setInputLocked(true);
    document.body.appendChild(cover);
    // Capture on window: the Enter that started the scene is already past it.
    window.addEventListener("keydown", onKey, true);
    await script({
      reveal: (element, text, opts) => decodeReveal(element, text, { ...opts, signal: skip.signal }),
      pause: (ms) => sleep(ms, skip.signal),
    });
  } finally {
    window.removeEventListener("keydown", onKey, true);
    cover.remove();
    playing = false;
    terminalController.setInputLocked(false);
  }
}

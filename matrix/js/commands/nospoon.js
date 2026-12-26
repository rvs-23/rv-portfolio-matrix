/**
 * @file matrix/js/commands/nospoon.js
 * Hidden easter egg — "there is no spoon" with terminal warp.
 */

import { prefersReducedMotion } from "../effects/decode.js";
import { playScene } from "../effects/scene.js";

export default async function nospoonCommand(args, context) {
  const { appendToTerminal, terminalController, mainContentContainer } = context;

  await playScene(terminalController, async ({ reveal, pause }) => {
    const line1 = appendToTerminal("");
    await reveal(
      line1,
      "Do not try and bend the spoon. That's impossible.",
      { duration: 1000 },
    );
    await pause(500);

    // Warp the terminal (skipped under reduced motion)
    if (mainContentContainer && !prefersReducedMotion()) {
      mainContentContainer.style.transition = "transform 0.4s ease";
      mainContentContainer.style.transform =
        "perspective(800px) rotateY(2deg) skewY(0.5deg)";
      await pause(400);
      mainContentContainer.style.transform =
        "perspective(800px) rotateY(-2deg) skewY(-0.5deg)";
      await pause(400);
      mainContentContainer.style.transform = "";
      await pause(400);
      // Left inline, it would override the stylesheet's own transitions.
      mainContentContainer.style.transition = "";
    }

    const line2 = appendToTerminal("");
    await reveal(
      line2,
      "Instead, only try to realize the truth... there is no spoon.",
      { duration: 1200 },
    );
    await pause(600);

    appendToTerminal(
      "<div class='output-text-small' style='opacity:0.7'>Then you will see it is not the spoon that bends, it is only yourself.</div>",
    );
  });
}

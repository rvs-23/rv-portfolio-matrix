/**
 * @file matrix/js/commands/bluepill.js
 * Hidden easter egg — the blue pill experience.
 */

import { playScene } from "../effects/scene.js";

export default async function bluepillCommand(args, context) {
  const { appendToTerminal, terminalController, rainEngine } = context;

  await playScene(terminalController, async ({ reveal, pause }) => {
    const line1 = appendToTerminal("");
    await reveal(line1, "You take the blue pill...", { duration: 800 });
    await pause(600);

    // Drift into neuralstorm + calm rain
    terminalController.applyTheme("neuralstorm");
    if (rainEngine?.refreshColors) rainEngine.refreshColors();
    if (rainEngine?.applyPreset) rainEngine.applyPreset("whisper");
    // A calm blue wash as the story ends.
    rainEngine?.swell({ ms: 3000, tint: "#88b4ff" });

    await pause(400);

    const line2 = appendToTerminal("");
    await reveal(
      line2,
      "The story ends. You wake up and believe whatever you want to believe.",
      { duration: 1500 },
    );
    await pause(600);

    appendToTerminal("<div class='output-success'>Ignorance is bliss.</div>");
  });
}

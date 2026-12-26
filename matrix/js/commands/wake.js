/**
 * @file matrix/js/commands/wake.js
 * Hidden easter egg — recreates the Matrix opening screen sequence.
 */

import { playScene } from "../effects/scene.js";

const SEQUENCE = [
  { text: (name) => `Wake up, ${name}...`, delay: 1000, duration: 1000 },
  { text: () => "The Matrix has you...", delay: 1200, duration: 1000 },
  { text: () => "Follow the white rabbit.", delay: 1200, duration: 1000 },
  { text: () => "Knock, knock.", delay: 1500, duration: 800 },
];

export default async function wakeCommand(args, context) {
  const { appendToTerminal, config, terminalController, rainEngine } = context;
  // Plain text: decodeReveal writes textContent, so no HTML escaping.
  const name = config.user.name?.split(" ")[0] || "Neo";

  await playScene(terminalController, async ({ reveal, pause }) => {
    // Clear terminal for cinematic feel
    terminalController.clearTerminalOutput();
    // The system stirs — a bright surge through the rain as it wakes.
    rainEngine?.swell({ ms: 1800, tint: "#dfffdf" });
    await pause(600);

    for (const step of SEQUENCE) {
      const el = appendToTerminal("");
      await reveal(el, step.text(name), { duration: step.duration });
      await pause(step.delay);
    }
  });
}

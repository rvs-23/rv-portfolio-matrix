# The Matrix terminal

The other face of [rvs23.dev](https://rvs23.dev/matrix/). The timeline's navigation never points here; only the project entry that describes it does. You found the door.

![The Matrix terminal's digital rain](images/rain.png)

The page at `/matrix/`: a command line over the digital rain. This covers how to use it, how it is built, and how to change it. For a slower, teaching walk through the same code, read the [primer](primer/01-the-page-and-its-skin.md).

## Contents

- [At a glance](#at-a-glance)
- [Commands](#commands)
- [How it starts](#how-it-starts)
- [Add a command](#add-a-command)
- [Change what a command says](#change-what-a-command-says)
- [Themes](#themes)
- [The rain](#the-rain)
- [Rain parameters](#rain-parameters)
- [Where to change what](#where-to-change-what)
- [Gotchas](#gotchas)
- [Credits](#credits)

## At a glance

[`matrix/index.html`](../matrix/index.html) is the whole page: a loading screen, a full-screen canvas, a terminal window and a row of links. [`matrix/js/main.js`](../matrix/js/main.js) loads the data, starts the rain on the canvas and hands the terminal a table of commands. Typing a name runs the matching function, which prints HTML into the terminal.

```mermaid
flowchart LR
    data["public/config/*.json"] --> main["matrix/js/main.js"]
    main --> rain["RainEngine<br/>(matrix/js/rain/engine.js)"]
    main --> term["Terminal controller<br/>(matrix/js/controller/)"]
    reg["Command registry<br/>(matrix/js/commands/0_index.js)"] --> term
    rain --> canvas["canvas"]
    term --> out["terminal output"]
```

## Commands

Type `help` for the list and `help <command>` for a command's manual. Those two are the full reference; this table is a starting point. Underlined names in the output run when tapped.

| Command | What it does |
|---|---|
| `whoami` | Print the profile: identity, brief, links. |
| `skills`, `skilltree [path]` | List skills, or walk the tree. |
| `about`, `notes` | Link to the timeline and list its notes. |
| `theme [name]` | List the colour themes, or switch to one. |
| `rain [part] [value]` | Show how the rain is set, or change its preset, font, size, gravity or motion, or turn on an extra. `rain reset` puts it back. |
| `term [part] [value]` | The same for the terminal: opacity, text size, window size. |
| `ask <question>` | Find the command, skill or hobby a question is about. Anything that is not a command is read as a question, so `ask` can be left out. |
| `hide` | Leave only the rain. |
| `wallpaper [size]` | Make a wallpaper of the rain, 4K unless you name a size, with a button to save it. |
| `reset` | Put every preference back to default. |

`/matrix/?cmd=<name>` runs one command on load. Only a registered command with no arguments is accepted, so a shared link cannot inject anything, and `reset` and `hide` are refused.

Theme, rain preset, rain font, rain size, rain motion, three of the rain's [extras](#extras), opacity, text size and window size are remembered in `localStorage`, all through [`settings.js`](../matrix/js/settings.js). `reset` forgets them.

Older names still work but are not offered: `man`, `search`, `screenshot`, `toggleterm`. They are listed as `ALIASES` in `0_index.js`.

A few commands are hidden: they work when typed in full but are left out of `help`, tab completion and "did you mean".

## How it starts

1. `main.js` fetches `rain.json`, `skills.json`, `hobbies.json` and `manPages.json` from `public/config/`, and `paper.json` if the timeline was built.
2. It builds one **context** object (the data, the config, the terminal's output functions, the rain engine) that every command receives.
3. It waits for the rain's font (1.5 seconds at most), starts the rain behind the loader, then fades the loader out onto rain that is already falling.
4. The terminal controller takes over the input line: history, tab completion, and running commands.

## Add a command

1. **Write it.** Create `matrix/js/commands/<name>.js` with a default export that takes `(args, context)` and prints with `context.appendToTerminal(html)`. For titles, lists to tap, success and error lines, use the helpers in [`print.js`](../matrix/js/print.js), so every command looks and reads the same.

   ```js
   export default function pingCommand(_args, context) {
     context.appendToTerminal("<div>pong</div>");
   }
   ```

2. **Register it.** Import it in [`matrix/js/commands/0_index.js`](../matrix/js/commands/0_index.js) and add it to the object `getAllCommands` returns.
3. **List it.** Add it to a group in `help` in [`matrix/js/config/index.js`](../matrix/js/config/index.js).
4. **Document it.** Add a manual entry to [`public/config/content/manPages.json`](../public/config/content/manPages.json).

`npm test` fails until steps 2 to 4 agree: every visible command needs a help line and a man page, and neither may name a command that does not exist. A command meant to stay secret goes in `HIDDEN_COMMANDS` instead of `help`.

Escape anything that came from data or from the visitor with `escapeHtml` from `matrix/js/utils.js` before printing it.

A command that takes several seconds to play out runs inside `playScene` from [`scene.js`](../matrix/js/effects/scene.js), so Esc, Enter or a tap finishes it at once.

## Change what a command says

Most text is data, not code:

| What | Where |
|---|---|
| Skills and the skill tree | `public/config/content/skills.json` |
| Hobbies | `public/config/content/hobbies.json` |
| Manual pages | `public/config/content/manPages.json` |
| Profile, contact, help text, messages | `matrix/js/config/index.js` |

## Themes

A theme is a set of CSS variables. To add one, add it to the `themes` registry in `matrix/js/config/index.js` and write a matching `body.theme-<name>` block in [`matrix/css/themes.css`](../matrix/css/themes.css). A test checks that every registered theme has its block. The rain reads its colours from the same variables, so it follows the theme.

## The rain

The code in [`matrix/js/rain/`](../matrix/js/rain/) knows nothing about the terminal. [`engine.js`](../matrix/js/rain/engine.js) puts the rain on screen; the falling itself is in [`field.js`](../matrix/js/rain/field.js), so a wallpaper can compose its own. It does not move letters down the screen. It keeps a fixed grid of glyphs, each with a brightness, and moves *light* down the columns: a stream sets the cell under it to full brightness, and every cell fades a little each tick, which leaves the trail. A few cells change their glyph on the same tick, which gives the shimmer. [Primer part 2](primer/02-the-terminal-and-the-rain.md) explains this step by step.

Time runs in ticks, 60 a second on any screen ([`clock.js`](../matrix/js/rain/clock.js)). Each glyph and its glow are drawn once and then copied ([`sprites.js`](../matrix/js/rain/sprites.js)), which keeps a full 4K screen at 60 frames a second. Those pictures stay within 150 MB, because an iPhone refuses more canvas memory at some point; very large glyphs are drawn smaller and stretched to fit.

When a visitor's device asks for less motion, the rain is one still picture and makes no sound. The terminal says so, with a button that starts it. `rain motion` lets the rain fall or holds it still, for anyone, and the choice is remembered. Without one, the rain follows the device, even if the setting changes while the page is open.

### Extras

Small touches, all off until someone turns them on. `rain` lists them.

| Command | What it does |
|---|---|
| `rain torch` | Everything goes dark except a warm light that follows the pointer and lingers where it was ([`torch.js`](../matrix/js/rain/torch.js)) |
| `rain sound` | See [below](#its-sound) |
| `rain themefall` | A new theme comes down with the streams. What is already lit keeps its colours until it fades: `field.js` numbers the eras, and `draw.js` draws the last one from the old set of glyphs |
| `rain focus` | The rain dims around the terminal while you type ([`reaction.js`](../matrix/js/rain/reaction.js)) |
| `rain ripple` | Enter lets a drop fall somewhere in the rain: a few faint rings spread, a little darker in between ([`reaction.js`](../matrix/js/rain/reaction.js)) |

The last three are remembered for the next visit. The torch and the sound are not.

### Its sound

`rain sound` lets you hear the rain. The falling streams play it: [`conductor.js`](../matrix/js/rain/sound/conductor.js) picks a few as they enter at the top, and each plays a note every few rows until it lands. A note comes from the side of the screen its stream is on. They all play the same glassy notes ([`glass.js`](../matrix/js/rain/sound/glass.js)); a preset only sets how fast, how high, how long and how loud ([`voices.js`](../matrix/js/rain/sound/voices.js)). There are no audio files. It is off until someone asks, on every visit, and pauses while the tab is hidden.

## Rain parameters

The rain reads its defaults from [`public/config/rain.json`](../public/config/rain.json) (`defaultConfig`). Each preset carries its own full set of these keys, with no inheritance from the defaults; the same ranges apply.

| Key                 | Type / range          | Effect                                                 |
| ------------------- | --------------------- | ------------------------------------------------------ |
| `speed`             | int 10–500 (ms/row)   | Time between drops falling one row; lower = faster.    |
| `font`              | int 8–40 (px)         | Glyph size, which also sets column width.              |
| `lineH`             | float 0.5–2           | Row-height multiplier.                                 |
| `density`           | float 0.1–1           | Fraction of columns that carry rain.                   |
| `minTrail`          | int 1–150             | Shortest trail length for a stream.                    |
| `maxTrail`          | int 1–150             | Longest trail length.                                  |
| `headGlowMin`       | int 0–20              | Fewest glowing cells behind a head.                    |
| `headGlowMax`       | int 0–20              | Most glowing cells behind a head.                      |
| `blur`              | int 0–20 (px)         | Per-glyph glow radius.                                 |
| `bloomRadius`       | int 0–30 (px)         | Blur radius of the full-screen bloom pass.             |
| `bloomIntensity`    | float 0–1             | Strength of the bloom layer (0 = off).                 |
| `decayBase`         | float 0.7–0.99        | Trail fade rate; lower fades quicker.                  |
| `layers`            | int 1–10              | Number of depth (opacity) layers.                      |
| `layerOp`           | float[] 0–1           | Opacity per layer (≥0.85 = white heads); length = `layers`. |
| `delChance`         | float 0–1             | Fraction of streams that erase instead of draw.        |
| `multiStream`       | float 0–0.8           | Chance a column runs a second stream.                  |
| `highlightChance`   | float 0–1             | Fraction of heads that can stammer (wait one step).      |
| `glyphSyncInterval` | int 1–60 (ticks)      | Ticks between globally synced glyph changes.          |
| `mutationChance`    | float 0–1             | Per-cell chance to change glyph on a sync frame.       |
| `stammerInterval`   | int 10–500 (ticks)    | Ticks between head-stammer pauses.                    |
| `headFlickerInterval` | int 1–30 (ticks)    | Ticks between head-glyph changes; lower = faster.     |
| `landingGlow`       | float 0–1             | Glow burst when a stream exits the bottom (0 = off).   |
| `landingGlowSize`   | int 10–200 (px)       | Radius of the landing-glow burst.                      |
| `dimFloor`          | float 0–0.1           | Minimum brightness cells decay toward (0 = true black).|
| `sentientChance`    | float 0–0.5           | Chance a stream spells a hidden phrase.                |
| `minStreamGap`      | int 0–40 (rows)       | Extra spacing before a column's second stream restarts.|
| `gravityAccel`      | float 0–1             | Downward acceleration near the bottom; set via `rain gravity`. |

## Where to change what

| To change | Edit |
|---|---|
| The page's structure | `matrix/index.html` |
| Layout, the glass terminal, breakpoints | `matrix/css/style.css` |
| A colour theme | `matrix/css/themes.css` and the registry in `matrix/js/config/index.js` |
| Input, history, completion, output | `matrix/js/controller/terminalController.js` |
| Keyboard shortcuts | `matrix/js/controller/shortcuts.js` |
| Rain defaults, presets, glyph sets | `public/config/rain.json` |
| How the rain moves and draws | `matrix/js/rain/` |
| What a preset sounds like | `matrix/js/rain/sound/voices.js` |
| An icon | `matrix/css/icons.css`, and its character in `matrix/css/fonts/` |

## Gotchas

- **Every path in the page is absolute** (`/matrix/js/main.js`, `/matrix/css/style.css`), so they stay right whatever the address bar says.
- **A new preset needs a voice** in `voices.js`. A test fails without one.
- **Notes are made the first time they play.** Making them all at once froze the rain for a tenth of a second, and longer on a phone.
- **A preset must carry every tunable key.** The engine rejects a preset with one missing, and a test catches it first.
- **Look up typed keys with `own()`** from `matrix/js/utils.js`, never plain `obj[key]`, so input like `constructor` cannot reach the prototype chain.
- **Old links still work.** `/?cmd=…` on the home page forwards to `/matrix/?cmd=…`, and retired `/recruiter` links go home.

## Credits

Glyph fonts and inspiration from [Rezmason/matrix](https://github.com/Rezmason/matrix/tree/master). Rain behaviour draws on [Carl Newton's digital rain analysis](https://carlnewton.github.io/digital-rain-analysis/). Text is set in [Fira Code](https://github.com/tonsky/FiraCode); icons are from [Font Awesome Free](https://fontawesome.com/license/free).

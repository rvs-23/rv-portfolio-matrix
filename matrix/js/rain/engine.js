// @ts-check
/**
 * @file matrix/js/rain/engine.js
 * The rain on screen: the canvas, the loop, presets, colours and the torch.
 * The falling itself is in field.js, the drawing in draw.js.
 */

import { getCurrentThemeColors } from "../themeColors.js";
import { own } from "../utils.js";
import { Bloom } from "./bloom.js";
import { RainClock, TICK_MS } from "./clock.js";
import { drawField } from "./draw.js";
import { RainField } from "./field.js";
import { parseColorRGB, rainPalette, rgbToHex } from "./palette.js";
import { Reaction, somewhere } from "./reaction.js";
import { RainSound } from "./sound/player.js";
import { GlyphSprites } from "./sprites.js";
import { Torch } from "./torch.js";
import { composeWallpaper } from "./wallpaper.js";

/** A slow or missing font delays the rain by this much at most. */
const FONT_WAIT_MS = 1500;

export default class RainEngine {
  constructor(rainConfig, fontConfig, sentientPhrases = []) {
    // Fail loud-but-clear if rain.json never loaded (404 / offline / bad JSON):
    // dataLoader returns {} on failure, which would otherwise blow up below with
    // a cryptic "cannot set property of undefined". The caller catches this and
    // disables rain rather than freezing the whole app on the loader screen.
    if (
      !rainConfig ||
      typeof rainConfig.defaultConfig !== "object" ||
      rainConfig.defaultConfig === null
    ) {
      throw new Error(
        "RainEngine: rain.json is missing or invalid (no defaultConfig).",
      );
    }
    this.canvas = /** @type {HTMLCanvasElement} */ (
      document.getElementById("matrix-canvas")
    );
    this.ctx = this.canvas?.getContext("2d");
    // Defensive copy — never mutate the shared parsed-JSON object in place.
    this.defaultConfig = { ...rainConfig.defaultConfig };
    this.glyphs = rainConfig.glyphs || "01";
    this.presets = rainConfig.presets || {};
    this.validationRules = rainConfig.validationRules || {};
    this.defaultConfig.fontFamily = fontConfig.matrix;
    this.activeConfig = { ...this.defaultConfig };
    this.activePresetName = "default";
    this.fontSets = rainConfig.fontSets || {};

    // Schema sanity for whatever config actually reached this browser (a stale
    // CDN/HTTP-cache copy included) — turns the silent-visual-death family
    // (blank font, NaN rain) into a loud boot error that main.js catches.
    this._validateConfig();

    // Default to the classic 1999 katakana set (combined/resurrections opt-in
    // via `rain font`).
    const defaultFontSet = this.fontSets.classic;
    if (defaultFontSet) {
      this.glyphs = defaultFontSet.glyphs;
      this.activeConfig.fontFamily = defaultFontSet.fontFamily;
      this.defaultConfig.fontFamily = defaultFontSet.fontFamily;
    }
    this.activeFontSet = "classic";
    /** The rain itself. Null until setup(). @type {RainField | null} */
    this.field = null;
    this.animationId = null;
    // Monotonic token: each start() claims one. start() bails after its async
    // setup() if a newer start() has superseded it, so overlapping calls (boot
    // applyPreset + boot start, or a resize mid-setup) never spawn two rAF loops.
    this._startGen = 0;
    this.sentientPhrases = sentientPhrases;
    this.dpr = window.devicePixelRatio || 1;
    this.clock = new RainClock();
    this.sprites = new GlyphSprites();
    this.bloom = new Bloom();
    this.sound = new RainSound();

    /**
     * Cached resolved theme colours + the brightness→colour LUT derived from
     * them. Both are rebuilt only on palette change (refreshColors, which the
     * `theme` command calls on every switch), so the render loop reads these
     * instead of calling getComputedStyle ~60×/s. Null until first refresh.
     */
    this.themeColors = null;
    this.colorLUT = null;

    /** Active transient colour pulse (redpill/bluepill/wake/theme swell) or null. */
    this.pulseState = null;

    /**
     * What the visitor turned on. Everything is off to begin with.
     * @type {Set<"themefall" | "focus" | "ripple">}
     */
    this.extras = new Set();
    /** The last theme's glyphs, until the rain lit in them has faded. @type {GlyphSprites | null} */
    this.before = null;
    this.reaction = new Reaction();

    /** The canvas takes no pointer events, so the torch tracks it on `window`. */
    this.light = new Torch();
    this.torch = false;
    this.torchRadius = 160;
    this.torchRadiusUser = null; // px override, or null = auto (scales w/ viewport)
    this.pointerX = window.innerWidth / 2;
    this.pointerY = window.innerHeight / 2;
    this.pointerInside = true; // false when the pointer leaves the window → dark
    this._onPointer = (e) => {
      this.pointerX = e.clientX;
      this.pointerY = e.clientY;
      this.pointerInside = true;
      this._repaintIfStill();
    };
    // relatedTarget null → the pointer left the window entirely (not just an
    // element boundary). window blur covers tab/app switches. A lifted finger
    // also "leaves", but there the light stays where it was.
    this._onPointerLeave = (e) => {
      if (!e.relatedTarget && e.pointerType !== "touch") this._onBlur();
    };
    this._onBlur = () => {
      this.pointerInside = false;
      this._repaintIfStill();
    };
    window.addEventListener("pointermove", this._onPointer, { passive: true });
    window.addEventListener("pointerdown", this._onPointer, { passive: true });
    window.addEventListener("pointerout", this._onPointerLeave, {
      passive: true,
    });
    window.addEventListener("blur", this._onBlur);

    this._resizeTimeout = null;
    this._handleResize = this._handleResize.bind(this);
    window.addEventListener("resize", this._handleResize, { passive: true });
    this._watchPixelRatio();

    /**
     * Pause the loop while the tab is hidden — rAF is throttled but the work
     * isn't free, and there's nothing to see. Resume only if *we* paused it,
     * so an intentionally-stopped engine (reduced motion, failed start) is
     * never force-started by a tab switch.
     */
    this._pausedByVisibility = false;
    this._onVisibility = () => {
      this.sound.pause(document.hidden);
      if (document.hidden) {
        if (this.animationId) {
          this.stop();
          this._pausedByVisibility = true;
        }
      } else if (this._pausedByVisibility) {
        this._pausedByVisibility = false;
        // Grid and streams are intact, so no setup() is needed.
        this._run();
      }
    };
    document.addEventListener("visibilitychange", this._onVisibility);

    /** Whether the rain falls, once the visitor has said so. Null leaves it to the device. @type {boolean | null} */
    this.motion = null;
    this._calm = window.matchMedia("(prefers-reduced-motion: reduce)");
    this._calm.addEventListener("change", () => this._followMotion());
  }

  /**
   * Boot-time schema validation for the loaded rain config. Hand-rolled (~30
   * lines, zero deps) rather than a schema library — the Vitest contract test
   * guards the repo's own data at dev time; this guards whatever config a
   * visitor's browser actually loaded. Throws with a precise message; the
   * constructor's caller already degrades to terminal-without-rain.
   */
  _validateConfig() {
    const fail = (msg) => {
      throw new Error(`RainEngine config invalid: ${msg}`);
    };

    if (typeof this.defaultConfig.font !== "number" || this.defaultConfig.font <= 0) {
      fail(`defaultConfig.font must be a positive number, got ${this.defaultConfig.font}`);
    }

    for (const [name, set] of Object.entries(this.fontSets)) {
      if (typeof set.glyphs !== "string" || set.glyphs.length === 0) {
        fail(`fontSet '${name}' has empty or missing glyphs`);
      }
      if (typeof set.fontFamily !== "string" || set.fontFamily.length === 0) {
        fail(`fontSet '${name}' has empty or missing fontFamily`);
      }
    }

    // Colours and font family are engine/theme-owned at runtime; a preset
    // carrying them would desync theme or font state (the v1.1.0 bug class).
    const engineOwned = ["baseCol", "headCol", "fontFamily"];
    const knownKeys = new Set([...Object.keys(this.defaultConfig), "gravityAccel"]);
    // Presets are self-contained (no inheritance from defaultConfig), so a
    // missing tunable key would leave it undefined → NaN in the render path.
    const tunableKeys = Object.keys(this.defaultConfig).filter(
      (key) => !engineOwned.includes(key),
    );
    for (const [name, preset] of Object.entries(this.presets)) {
      if (preset.isReset) continue;
      const cfg = preset.config;
      if (!cfg || typeof cfg !== "object") fail(`preset '${name}' has no config`);
      for (const key of Object.keys(cfg)) {
        if (!knownKeys.has(key)) fail(`preset '${name}' has unknown key '${key}'`);
      }
      for (const key of tunableKeys) {
        if (!(key in cfg)) fail(`preset '${name}' is missing key '${key}'`);
      }
      for (const key of engineOwned) {
        if (key in cfg) fail(`preset '${name}' must not set engine-owned key '${key}'`);
      }
      if (typeof cfg.layers === "number" && Array.isArray(cfg.layerOp) && cfg.layerOp.length !== cfg.layers) {
        fail(`preset '${name}': layerOp has ${cfg.layerOp.length} entries but layers is ${cfg.layers}`);
      }
    }
  }

  _handleResize() {
    clearTimeout(this._resizeTimeout);
    this._resizeTimeout = setTimeout(() => this.resize(), 120);
  }

  /** Moving the window to a sharper or duller screen fires no resize event. */
  _watchPixelRatio() {
    window
      .matchMedia?.(`(resolution: ${window.devicePixelRatio}dppx)`)
      .addEventListener?.(
        "change",
        () => {
          this._handleResize();
          this._watchPixelRatio();
        },
        { once: true },
      );
  }

  /** Fit the window again. Rain that is still on screen carries on falling. */
  resize() {
    if (!this.field || !this.ctx) return;
    this._measure();
    this._repaint(); // resizing a canvas clears it
  }

  /** Canvas fonts don't load by themselves: nothing in the page uses them. */
  async _loadFont() {
    const font = `${this.activeConfig.font}px ${this.activeConfig.fontFamily}`;
    // If it arrives late, draw the glyphs again in the right font.
    const loaded = document.fonts?.load(font, this.glyphs).then(
      () => this.sprites.clear(),
      () => {},
    );
    await Promise.race([
      loaded,
      new Promise((resolve) => setTimeout(resolve, FONT_WAIT_MS)),
    ]);
  }

  /** Size the canvas and the grid to the window and its pixels. */
  _measure() {
    const { innerWidth, innerHeight } = window;
    const CFG = this.activeConfig;
    this.dpr = window.devicePixelRatio || 1;
    this.canvas.width = innerWidth * this.dpr;
    this.canvas.height = innerHeight * this.dpr;
    this.canvas.style.width = `${innerWidth}px`;
    this.canvas.style.height = `${innerHeight}px`;
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    // Column width: the widest glyph, or the font size (CJK glyphs are about
    // square), plus a 10% gap.
    this.ctx.font = `${CFG.font}px ${CFG.fontFamily}`;
    const widths = [...this.glyphs.slice(0, 30)].map((g) => this.ctx.measureText(g).width);
    CFG.colW = Math.max(CFG.font, ...widths) * 1.1;

    this.field.resize(
      Math.max(1, Math.floor(innerWidth / CFG.colW)),
      Math.max(1, Math.ceil(innerHeight / (CFG.font * CFG.lineH))),
    );

    // Torch radius: the user's own, or scaled to the window.
    this.torchRadius =
      this.torchRadiusUser ?? Math.max(90, Math.min(innerWidth, innerHeight) * 0.15);
  }

  async setup() {
    if (!this.canvas || !this.ctx) return;
    await this._loadFont();
    this.field = new RainField({
      config: this.activeConfig,
      glyphs: this.glyphs,
      phrases: this.sentientPhrases,
    });
    this.field.time = this.clock.time;
    this.field.onFall = (stream) => this.sound.fall(stream, this.field);
    this._measure();
  }

  /** Paint one full frame: the rain, then the torch veil LAST so nothing
   *  (bloom, glows) bleeds through the dark. */
  renderFrame(themeColors) {
    const { dpr } = this;
    const { font, lineH, colW } = this.activeConfig;
    if (!this.colorLUT) this.colorLUT = rainPalette(themeColors);
    const still = !this.falling;
    const fading = drawField(this.ctx, this.field, {
      sprites: this.sprites,
      bloom: this.bloom,
      lut: this.colorLUT,
      colors: themeColors,
      cell: { width: colW * dpr, height: font * lineH * dpr },
      scale: dpr,
      live: true,
      before: this.before,
      answer: still ? null : this.reaction.now(this.clock.time),
    });
    if (!fading) this._dropBefore();
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (!this.torch) return;
    this.light.draw(this.ctx, {
      pointer: this.pointerInside ? { x: this.pointerX, y: this.pointerY } : null,
      radius: this.torchRadius,
      time: this.clock.time,
      still,
      background: themeColors.background,
      scale: dpr,
    });
  }

  /** Turn one of the extras on or off. */
  setExtra(name, on) {
    if (on) this.extras.add(name);
    else this.extras.delete(name);
  }

  /** Someone is typing in `terminal`. */
  hush(/** @type {HTMLElement} */ terminal) {
    if (this.extras.has("focus")) this.reaction.hush(terminal.getBoundingClientRect(), this.clock.time);
  }

  /** Someone ran a command in `terminal`. */
  ripple(/** @type {HTMLElement} */ terminal) {
    if (!this.extras.has("ripple")) return;
    const screen = { width: window.innerWidth, height: window.innerHeight };
    this.reaction.ripple(somewhere(terminal.getBoundingClientRect(), screen), this.clock.time);
  }

  /** Toggle torch/spotlight mode. Repaints once if the loop is stopped. */
  setTorch(on) {
    this.torch = !!on;
    if (!this.animationId) this._repaint();
    return this.torch;
  }

  /** Draw the current state once, outside the loop. */
  _repaint() {
    if (!this.field || !this.ctx) return;
    this.renderFrame(this.themeColors || getCurrentThemeColors());
  }

  /** With reduced motion there is no loop, so the torch repaints as it moves. */
  _repaintIfStill() {
    if (this.torch && !this.animationId && !document.hidden) this._repaint();
  }

  /** Set the torch radius in px (overrides the viewport-scaled default). */
  setTorchRadius(px) {
    this.torchRadiusUser = px;
    this.torchRadius = px;
    if (!this.animationId) this._repaint();
  }

  /**
   * A fresh picture of this rain, `width` by `height` device pixels, with
   * `scale` of them to a CSS pixel. The rain on screen doesn't notice.
   */
  wallpaper({ width, height, scale, seed }) {
    return composeWallpaper({
      width,
      height,
      scale,
      seed,
      config: this.activeConfig,
      glyphs: this.glyphs,
      phrases: this.sentientPhrases,
      colors: getCurrentThemeColors(),
    });
  }

  /** Start the loop, or carry on after a pause. Never two at once. */
  _run() {
    this.stop();
    const now = performance.now();
    this.clock.resume(now);
    this.loop(now);
  }

  loop = (now) => {
    const ticks = this.clock.due(now);
    for (let i = 0; i < ticks; i++) {
      this.field.tick(this.clock.tick());
      this.reaction.tick(this.clock.time);
    }

    if (ticks) {
      // Theme colours are cached (refreshColors on every theme change) so the
      // render path never calls getComputedStyle.
      let themeColors = this.themeColors || getCurrentThemeColors();
      // Transient colour pulse: blend toward the pulse colour on a quick-attack /
      // fade envelope. Colour-only (no grid rebuild) and auto-expiring, so it
      // can't disturb the active preset.
      if (this.pulseState) themeColors = this._applyPulse(now, themeColors);
      this.renderFrame(themeColors);
    }

    this.animationId = requestAnimationFrame(this.loop);
  };

  async start() {
    this.stop();
    // start() owns resuming from here: a stale pause flag would let a
    // visibilitychange mid-setup() enter loop() alongside ours (2x rain).
    this._pausedByVisibility = false;
    try {
      const gen = ++this._startGen;
      // No repaint: the grid is about to be rebuilt by setup(), so a frame
      // of the old grid here would be thrown away.
      this.refreshColors({ repaint: false });
      await this.setup();
      // A newer start() ran while we awaited setup() — let it own the loop.
      if (gen !== this._startGen) return true;

      if (!this.falling) {
        // setup() already pre-illuminates a full field, so one static
        // renderFrame() reads as paused rain rather than a blank canvas.
        // refreshColors() ran above, so the cached colours are current.
        this.renderFrame(this.themeColors || getCurrentThemeColors());
        return true;
      }
      // Started in a hidden tab (link opened in background): don't spin the
      // loop unseen — mark it paused so visibilitychange resumes it on view.
      if (document.hidden) {
        this._pausedByVisibility = true;
        return true;
      }
      // setup() already scatters + pre-illuminates a full field. Combined with
      // starting once the fonts are in (main.js), the rain runs behind the loader and is
      // already established/mid-stream when the loader's fade-out reveals it — so
      // there's no startup "burst". No canvas fade needed.
      this._run();
      return true;
    } catch (err) {
      // start() is fire-and-forget from every call site (resize, presets, font
      // switches) — an uncaught rejection here would kill the rain with no
      // trace. Fail loud but recoverable: log, stop cleanly, never throw.
      console.error("RainEngine start failed:", err);
      this.stop();
      return false;
    }
  }

  stop() {
    if (this.animationId) {
      cancelAnimationFrame(this.animationId);
      this.animationId = null;
    }
  }

  resetToDefaults() {
    this.activeConfig = { ...this.defaultConfig };
    this.activePresetName = "default";
    this.sound.follow("default");
    this.torch = false; // reset clears torch/spotlight mode
    this.torchRadiusUser = null; // and its custom radius
    this.extras.clear();
    this.motion = null;
    this.pulseState = null; // an in-flight colour pulse must not survive reset
    // Factory reset also restores the default (classic) font set so glyphs and
    // fontFamily can't be left desynced by an earlier `rain font` switch.
    const classic = this.fontSets.classic;
    if (classic) {
      this.glyphs = classic.glyphs;
      this.activeConfig.fontFamily = classic.fontFamily;
      this.activeFontSet = "classic";
    }
    void this.start();
    return { success: true, message: "Rain reset to defaults." };
  }

  /**
   * Apply a named preset. Presets are self-contained (each carries its full
   * config), so this assigns the config directly — no inheritance from
   * defaultConfig — then rebuilds the grid via start() (which also applies the
   * current theme colours). The "default" preset resets to defaultConfig.
   */
  applyPreset(presetName) {
    const preset = own(this.presets, presetName);
    if (!preset)
      return { success: false, message: `Unknown preset: '${presetName}'.` };

    if (preset.isReset) {
      return this.resetToDefaults();
    }

    if (preset.config) {
      // Presets are self-contained — every preset carries its full config, so
      // use it directly with NO inheritance from defaultConfig (tuning the
      // default can never leak into a preset). Colours come from refreshColors()
      // (theme) and the font set (glyphs + fontFamily) is owned by setFontSet.
      this.activeConfig = { ...preset.config };
      const activeSet = this.fontSets[this.activeFontSet];
      if (activeSet) this.activeConfig.fontFamily = activeSet.fontFamily;
      this.activePresetName = presetName;
      this.sound.follow(presetName);

      // Presets define structural params (font/density/lineH), so always
      // rebuild the grid; start() also applies the theme colours.
      void this.start();

      return {
        success: true,
        message: `Preset '${presetName}' applied successfully.`,
      };
    }
    return {
      success: false,
      message: `Preset '${presetName}' is misconfigured.`,
    };
  }

  /** The device asks for less motion. */
  get calm() {
    return this._calm.matches;
  }

  /** False when the rain stands still. */
  get falling() {
    return this.motion ?? !this.calm;
  }

  /** Let the rain fall, or hold it still. Null does what the device asks. */
  setMotion(/** @type {boolean | null} */ on) {
    this.motion = on;
    this._followMotion();
  }

  /** The same rain carries on, or stops where it is. */
  _followMotion() {
    if (!this.field) return; // start() will look
    if (!this.falling) {
      this._pausedByVisibility = false;
      this.stop();
      this.sound.stop();
      this._repaint();
    } else if (document.hidden) {
      this._pausedByVisibility = true;
    } else if (!this.animationId) {
      this._run();
    }
  }

  /** The preset in use as it comes, before any `rain size` or `rain gravity`. */
  get presetConfig() {
    const preset = own(this.presets, this.activePresetName);
    return !preset || preset.isReset ? this.defaultConfig : preset.config;
  }

  updateParameter(param, value) {
    const rule = this.validationRules[param];
    if (!rule) return false;

    let parsedValue = value;
    if (rule.type === "int") parsedValue = parseInt(value, 10);
    if (rule.type === "float") parsedValue = parseFloat(value);
    if (rule.type === "bool") parsedValue = value === true || value === "true";

    if (
      Number.isNaN(parsedValue) ||
      (rule.min !== undefined && parsedValue < rule.min) ||
      (rule.max !== undefined && parsedValue > rule.max)
    ) {
      console.warn(`Invalid value for ${param}: ${value}`);
      return false;
    }
    this.activeConfig[param] = parsedValue;
    return true;
  }

  /**
   * Trigger a transient colour pulse: the rain blends toward `colors` on a
   * quick attack, then fades back to the theme over `durationMs`. Colour-only
   * (no grid rebuild), so it never disturbs the active preset. With the loop
   * stopped (reduced motion) it has no visible effect and simply expires on the
   * next start(). Used by the easter eggs and theme switch.
   * @param {{background?:string, primary?:string, glow?:string}} colors
   * @param {number} [durationMs=2600]
   */
  pulse(colors, durationMs = 2600) {
    if (!colors) return;
    this.pulseState = {
      colors,
      start: performance.now(),
      duration: durationMs,
    };
  }

  /** Per-frame: fold the active pulse into the theme colours + LUT. Returns the
   *  effective colours to render this frame; clears the pulse when it expires. */
  _applyPulse(timestamp, base) {
    const ps = this.pulseState;
    const elapsed = timestamp - ps.start;
    if (elapsed >= ps.duration) {
      this.pulseState = null;
      this.colorLUT = rainPalette(base); // restore the base palette
      return base;
    }
    // In steps of 1/15 s: each new palette means drawing every glyph again.
    const step = Math.floor(elapsed / (4 * TICK_MS));
    if (step === ps.step) return ps.colorsNow;
    ps.step = step;
    const p = elapsed / ps.duration;
    const k = p < 0.12 ? p / 0.12 : 1 - (p - 0.12) / 0.88; // attack, then fade
    const eff = this._blendColors(base, ps.colors, k);
    this.colorLUT = rainPalette(eff);
    ps.colorsNow = eff;
    return eff;
  }

  /** Lerp {background,primary,glow} from `base` toward `target` by `k` (0..1).
   *  Keys absent from `target` pass through unchanged. */
  _blendColors(base, target, k) {
    const out = { ...base };
    for (const key of ["background", "primary", "glow"]) {
      if (!target[key]) continue;
      const a = parseColorRGB(base[key], { r: 0, g: 0, b: 0 });
      const b = parseColorRGB(target[key], a);
      out[key] = rgbToHex(
        a.r + (b.r - a.r) * k,
        a.g + (b.g - a.g) * k,
        a.b + (b.b - a.b) * k,
      );
    }
    return out;
  }

  /**
   * @param {{ repaint?: boolean }} [opts] - `repaint: false` skips the static
   *   repaint (start() rebuilds the grid right after).
   */
  refreshColors({ repaint = true } = {}) {
    const themeColors = getCurrentThemeColors();
    if (repaint && this.animationId && this.extras.has("themefall")) this._keepBefore();
    else this._dropBefore();
    // Cache the resolved colours so the render path (loop/renderGrid) never
    // re-reads getComputedStyle; this is the only place they're refreshed.
    this.themeColors = themeColors;
    this.activeConfig.baseCol = themeColors.primary;
    this.activeConfig.headCol = themeColors.glow;
    this.colorLUT = rainPalette(themeColors);
    // No loop running (reduced motion / paused): repaint the static frame so a
    // theme switch recolours the visible rain instead of leaving stale colours.
    if (repaint && !this.animationId) this._repaint();
  }

  /** Rain that is lit now keeps its colours until it fades. The new ones come down with the streams. */
  _keepBefore() {
    // Changed again before a frame was drawn: the screen still shows the one before.
    if (this.sprites.unused) return;
    this._dropBefore();
    this.before = this.sprites;
    this.sprites = new GlyphSprites();
    this.field.era++;
  }

  _dropBefore() {
    this.before?.clear();
    this.before = null;
  }

  /**
   * Switch the glyph set and font used by the rain.
   * @param {string} name - Font set key: "classic", "resurrections", or "combined"
   * @returns {{ success: boolean, message: string }}
   */
  setFontSet(name) {
    const fontSet = own(this.fontSets, name);
    if (!fontSet) {
      return {
        success: false,
        message: `Unknown font set: '${name}'.`,
      };
    }

    this.glyphs = fontSet.glyphs;
    this.activeConfig.fontFamily = fontSet.fontFamily;
    this.activeFontSet = name;
    void this.start();

    return {
      success: true,
      message: `Font set '${name}' applied. ${fontSet.description}`,
    };
  }
}

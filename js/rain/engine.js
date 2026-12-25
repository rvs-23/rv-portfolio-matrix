// @ts-check
/**
 * @file js/rain/engine.js
 * Matrix digital rain engine with persistent glyph grid.
 *
 * Rendering model: A persistent grid of characters covers the entire screen.
 * Streams are brightness cursors — they illuminate cells as they pass downward.
 * Cells decay toward `dimFloor`; when `dimFloor` is 0 (the current default and
 * most presets) they reach true black, when it's > 0 they retain a faint
 * persistent glyph field. Some presets (whisper, emberfall) use a small floor
 * for the dense, luminous look seen in the film.
 *
 * Film-inspired behaviors (Carl Newton's digital rain analysis):
 *  - Globally synchronized glyph mutations (all changes on the same frame)
 *  - Head stammer (a `highlightChance` share of heads pause in unison;
 *    head brightness itself comes from `layerOp`, not highlightChance)
 *  - Depth conveyed via opacity layers only (uniform font size)
 *  - Head character flickers (throttled); grid characters are near-static
 *  - Brightness-based color mapping (white → glow → green → dim)
 *  - Continuous speed wobble (sine wave with irrational frequency)
 *  - Full-screen bloom pass (bloom.js)
 *  - Multiple raindrops per column (concurrent streams with natural spacing)
 *  - Temporal dithering (tiny alpha noise prevents gradient banding)
 *  - Glyph cross-fade on mutation (old + new at 50% opacity each)
 *
 * All timing is in ticks, 60 a second on any screen (clock.js).
 */

import { getCurrentThemeColors } from "../themeColors.js";
import { own } from "../utils.js";
import { Bloom } from "./bloom.js";
import { RainClock, TICK_MS } from "./clock.js";
import { GlyphSprites } from "./sprites.js";

const randInt = (n) => Math.floor(Math.random() * n);
const randRange = (min, max) => min + randInt(max - min + 1);

/* ── Constants ────────────────────────────────────────────────────────── */

/** Brightness decay runs at this interval (~30fps). */
const DECAY_INTERVAL_MS = 33;

/** Size of the brightness→colour lookup table (one entry per ~1.5% of range). */
const LUT_SIZE = 64;
const LUT_LAST = LUT_SIZE - 1;

/** A slow or missing font delays the rain by this much at most. */
const FONT_WAIT_MS = 1500;

/**
 * Parse a CSS colour string (#rgb, #rrggbb, or rgb()/rgba()) to {r,g,b}.
 * Falls back to the supplied colour if it can't be parsed. Used only when the
 * palette LUT is (re)built, never on the per-frame render path.
 */
function parseColorRGB(str, fallback) {
  if (typeof str === "string") {
    const s = str.trim();
    if (s[0] === "#") {
      const hex = s.slice(1);
      if (hex.length === 3) {
        const r = parseInt(hex[0] + hex[0], 16);
        const g = parseInt(hex[1] + hex[1], 16);
        const b = parseInt(hex[2] + hex[2], 16);
        if (!isNaN(r) && !isNaN(g) && !isNaN(b)) return { r, g, b };
      } else if (hex.length === 6) {
        const r = parseInt(hex.slice(0, 2), 16);
        const g = parseInt(hex.slice(2, 4), 16);
        const b = parseInt(hex.slice(4, 6), 16);
        if (!isNaN(r) && !isNaN(g) && !isNaN(b)) return { r, g, b };
      }
    } else {
      const m = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i.exec(s);
      if (m) return { r: +m[1], g: +m[2], b: +m[3] };
    }
  }
  return fallback;
}

/** Format 0..255 channels as a "#rrggbb" string. */
function rgbToHex(r, g, b) {
  const h = (n) => {
    const v = n < 0 ? 0 : n > 255 ? 255 : Math.round(n);
    return v < 16 ? "0" + v.toString(16) : v.toString(16);
  };
  return "#" + h(r) + h(g) + h(b);
}

/**
 * Build a 64-entry brightness→colour lookup table by linearly interpolating an
 * ordered list of palette stops. Colours below the first stop and above the
 * last clamp to those endpoints (so the head stays a flat cursor colour). Runs
 * only on palette change — the render loop just indexes the result.
 * @param {{at:number, c:{r:number,g:number,b:number}}[]} stops ascending `at`
 * @returns {string[]} LUT_SIZE "#rrggbb" strings
 */
function buildLUT(stops) {
  const lut = new Array(LUT_SIZE);
  const last = stops.length - 1;
  for (let i = 0; i < LUT_SIZE; i++) {
    const pos = i / LUT_LAST; // 0..1 across the table
    // Advance to the segment [stops[s], stops[s+1]] that contains `pos`.
    let s = 0;
    while (s < last && pos > stops[s + 1].at) s++;
    const a = stops[s];
    const bStop = stops[s + 1] ?? a;
    const span = bStop.at - a.at;
    const t = span > 0 ? (pos - a.at) / span : 0;
    const tc = t < 0 ? 0 : t > 1 ? 1 : t;
    lut[i] = rgbToHex(
      a.c.r + (bStop.c.r - a.c.r) * tc,
      a.c.g + (bStop.c.g - a.c.g) * tc,
      a.c.b + (bStop.c.b - a.c.b) * tc,
    );
  }
  return lut;
}

/* ── Stream (brightness cursor) ──────────────────────────────────────── */

class Stream {
  constructor(colIndex, rows, config, glyphs, sentientPhrases = []) {
    this.col = colIndex;
    this.rows = rows;
    this.glyphs = glyphs;
    this.sentientPhrases = sentientPhrases;
    this.isExtra = false;
    this.reset(config);
  }

  randChar() {
    return this.glyphs.charAt(randInt(this.glyphs.length));
  }

  reset(CFG) {
    // Depth via opacity layers
    this.layer = CFG.layers > 0 ? randInt(CFG.layers) : 0;
    this.opacity = CFG.layerOp?.[this.layer] ?? 1;

    // Deletion flag: stream erases cells instead of illuminating them
    this.del = Math.random() < CFG.delChance;

    // Selective highlighting: configurable chance for extra head glow
    this.hasHighlight =
      !this.del && Math.random() < (CFG.highlightChance ?? 0.2);

    this.len = Math.round(
      CFG.minTrail + Math.random() * (CFG.maxTrail - CFG.minTrail),
    );
    this.headGlow = randRange(CFG.headGlowMin, CFG.headGlowMax);

    // Short restart delay (~12% of screen height) keeps columns well-covered
    // Extra streams get additional delay for spacing discipline
    const delayBase = randInt(Math.max(1, Math.floor(this.rows * 0.12)));
    const extraDelay = this.isExtra ? (CFG.minStreamGap ?? 12) : 0;
    this.head = -(delayBase + extraDelay);

    // Throttled head flicker character
    this.headFlickerInterval = CFG.headFlickerInterval ?? 3;
    this.headChar = this.randChar();

    // Per-stream speed variation (+-50% base for organic distribution)
    const speedVar = 0.5;
    this.baseSpeed =
      CFG.speed * (1 + (Math.random() * speedVar * 2 - speedVar));
    // Random phase for continuous sine-wave wobble (non-repeating organic drift)
    this.speedPhase = Math.random() * Math.PI * 2;
    this.lastUpdate = 0;

    // Sentient phrases: occasionally a stream spells out a hidden message
    if (Math.random() < (CFG.sentientChance ?? 0.069) && this.sentientPhrases.length) {
      this.isSentient = true;
      this.sentientText =
        this.sentientPhrases[randInt(this.sentientPhrases.length)];
      this.sentientIndex = 0;
      this.len = Math.max(this.len, this.sentientText.length + 5);
      this.hasHighlight = false; // Sentient streams are ghostly
    } else {
      this.isSentient = false;
      this.sentientText = null;
      this.sentientIndex = 0;
    }
  }

  /**
   * Advance the brightness cursor one row downward.
   * Sets character and brightness in the grid at the new head position.
   */
  step(CFG, grid, timestamp, isStammerFrame) {
    // Continuous speed wobble: +-20% oscillation on top of +-50% base
    // Uses irrational frequency (sqrt(2)) for non-repeating organic drift
    const wobble =
      1 +
      0.2 * Math.sin(Math.SQRT2 * timestamp * 0.001 + this.speedPhase);

    // Gravity acceleration: speed decreases (faster) as head approaches bottom
    const gravity = CFG.gravityAccel ?? 0;
    const gravityMult = gravity > 0 && this.head > 0 && this.rows > 0
      ? 1 / (1 + gravity * (this.head / this.rows))
      : 1;

    if (timestamp - this.lastUpdate < this.baseSpeed * wobble * gravityMult) return false;
    this.lastUpdate = timestamp;

    // Stammer: highlighted streams skip one advancement frame
    if (isStammerFrame && this.hasHighlight) return true;

    const prevHead = this.head;
    this.head++;

    // Detect the frame the head exits the bottom of the screen
    this.justLanded = prevHead < this.rows && this.head >= this.rows;

    if (this.head >= 0 && this.head < this.rows) {
      const cell = grid[this.col][this.head];

      if (this.del) {
        // Deletion streams erase ~50% of cells they pass through
        if (Math.random() < 0.5) {
          cell.brightness = 0;
          cell.sentient = false;
        }
      } else {
        // Set character at head position
        if (this.isSentient && this.sentientIndex < this.sentientText.length) {
          cell.char = this.sentientText[this.sentientIndex++];
          cell.sentient = true; // protect this glyph from the mutation pass
        } else {
          this.headChar = this.randChar();
          cell.char = this.headChar;
          cell.sentient = false;
        }
        // Peak brightness from layer opacity (sentient = ghostly 60%)
        cell.brightness = this.isSentient
          ? this.opacity * 0.6
          : this.opacity;

      }
    }

    // Reset when head has traveled len rows past screen bottom
    if (this.head - this.len >= this.rows) {
      this.reset(CFG);
    }
    return true;
  }

  /**
   * Illuminate the head and a halo of cells behind it every frame.
   * The halo creates a visible cascade of diminishing brightness behind
   * the leading edge — the "neon glow trail" effect from the film.
   * Also handles throttled head character flicker.
   */
  updateHead(grid, tick) {
    if (this.head < 0 || this.head >= this.rows || this.del) return;

    const peak = this.isSentient ? this.opacity * 0.6 : this.opacity;

    // Illuminate halo: headGlow cells behind the head with diminishing brightness.
    // Square-root falloff keeps cells bright much longer before tapering —
    // creates the wide, luminous cascade seen in the film where many cells
    // behind the head stay near-white/glow before gradually fading.
    for (let i = 0; i <= this.headGlow; i++) {
      const r = this.head - i;
      if (r < 0 || r >= this.rows) continue;
      const t = i / (this.headGlow + 1);
      const brightness = peak * Math.sqrt(1 - t);
      grid[this.col][r].brightness = Math.max(
        grid[this.col][r].brightness,
        brightness,
      );
    }

    // Throttled head character flicker
    if (!this.isSentient) {
      if (tick % this.headFlickerInterval === 0) {
        this.headChar = this.randChar();
      }
      grid[this.col][this.head].char = this.headChar;
    }
  }
}

/* ── RainEngine ───────────────────────────────────────────────────────── */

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
    this.streams = [];
    this.grid = [];
    this.totalCols = 0;
    this.gridRows = 0;
    this.animationId = null;
    // Monotonic token: each start() claims one. start() bails after its async
    // setup() if a newer start() has superseded it, so overlapping calls (boot
    // applyPreset + boot start, or a resize mid-setup) never spawn two rAF loops.
    this._startGen = 0;
    this.lastDecayTime = 0;
    this.sentientPhrases = sentientPhrases;
    this.dpr = window.devicePixelRatio || 1;
    this.clock = new RainClock();
    this.sprites = new GlyphSprites();
    this.bloom = new Bloom();

    /** Tick counter for globally synchronized glyph mutations. */
    this.globalTick = 0;

    /** Counter for the stammer effect. */
    this.stammerCounter = 0;

    /** Active landing glow bursts at canvas bottom. */
    this.landingGlows = [];

    /** True during high-res capture — disables temporal dithering. */
    this.isCapturing = false;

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
     * Torch/spotlight mode: when on, the rain is veiled black except a soft
     * radius that follows the pointer. The canvas is `pointer-events: none`, so
     * we track the pointer on `window`; `torchX/Y` eases toward it for a trail.
     */
    this.torch = false;
    this.torchRadius = 160;
    this.torchRadiusUser = null; // px override, or null = auto (scales w/ viewport)
    this.pointerX = window.innerWidth / 2;
    this.pointerY = window.innerHeight / 2;
    this.torchX = this.pointerX;
    this.torchY = this.pointerY;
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
    if (!this.grid.length || !this.ctx) return;
    const cols = this.totalCols;
    this._measure();

    this.grid.length = Math.min(cols, this.totalCols);
    for (const col of this.grid) {
      col.length = Math.min(col.length, this.gridRows);
      while (col.length < this.gridRows) col.push(this._newCell());
    }
    this.streams = this.streams.filter((s) => s.col < this.totalCols);
    for (const s of this.streams) s.rows = this.gridRows;
    this._addColumns(cols);

    this._repaint(); // resizing a canvas clears it
  }

  /** Generate a random glyph from the configured set. */
  randChar() {
    return this.glyphs.charAt(randInt(this.glyphs.length));
  }

  _newCell() {
    return {
      char: this.randChar(),
      prevChar: null,
      brightness: 0,
      // Set while a sentient stream owns this cell (spelling a phrase); the
      // glyph mutation pass skips these so the words stay readable.
      sentient: false,
    };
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

    this.totalCols = Math.max(1, Math.floor(innerWidth / CFG.colW));
    this.gridRows = Math.max(1, Math.ceil(innerHeight / (CFG.font * CFG.lineH)));

    // Torch radius: the user's own, or scaled to the window.
    this.torchRadius =
      this.torchRadiusUser ?? Math.max(90, Math.min(innerWidth, innerHeight) * 0.15);
  }

  async setup() {
    if (!this.canvas || !this.ctx) return;
    await this._loadFont();
    this.landingGlows = [];
    this.streams = [];
    this.grid = [];
    this._measure();
    this._addColumns(0);
  }

  /** Fill the columns from `first` to the right edge, already mid-rain. */
  _addColumns(first) {
    const added = [];
    const newStream = (col) =>
      new Stream(col, this.gridRows, this.activeConfig, this.glyphs, this.sentientPhrases);

    for (let col = first; col < this.totalCols; col++) {
      // Characters exist at every position, at brightness 0 (black). Streams
      // light them as they pass.
      this.grid.push(Array.from({ length: this.gridRows }, () => this._newCell()));

      if (Math.random() >= this.activeConfig.density) continue;
      added.push(newStream(col));

      // Several drops per column: some get a second stream, which waits longer
      // between runs to keep its distance.
      if (Math.random() < (this.activeConfig.multiStream ?? 0.2)) {
        const extra = newStream(col);
        extra.isExtra = true;
        added.push(extra);
      }
    }
    this.streams.push(...added);

    // Scatter initial head positions and pre-illuminate trails
    // so the rain is evenly distributed from the first frame
    const decayBase = this.activeConfig.decayBase;
    const minGap = this.activeConfig.minStreamGap ?? 12;
    for (const s of added) {
      s.head = -randInt(this.gridRows) + randInt(this.gridRows + s.len);
      // Stagger extra streams further from primaries for spacing
      if (s.isExtra) {
        s.head -= minGap + randInt(minGap);
      }
      s.lastUpdate = this.clock.time;

      // Pre-illuminate the trail behind the initial head position
      if (!s.del) {
        const peak = s.isSentient ? s.opacity * 0.6 : s.opacity;
        for (let i = 0; i <= s.len; i++) {
          const r = s.head - i;
          if (r < 0 || r >= this.gridRows) continue;
          const brightness = Math.pow(decayBase, i) * peak;
          if (brightness > this.grid[s.col][r].brightness) {
            this.grid[s.col][r].brightness = brightness;
          }
        }
      }
    }
  }

  /** Decay all grid cell brightnesses toward `dimFloor` (0 = fade to black). */
  decayGrid() {
    const decay = this.activeConfig.decayBase;
    const floor = this.activeConfig.dimFloor ?? 0;
    const floorThreshold = floor + 0.005;
    for (let c = 0; c < this.totalCols; c++) {
      const col = this.grid[c];
      for (let r = 0; r < this.gridRows; r++) {
        const cell = col[r];
        if (cell.brightness > floorThreshold) {
          cell.brightness *= decay;
          // Uneven tail dissolve: dim cells randomly snap out early,
          // creating gritty analogue fade instead of smooth decay
          if (cell.brightness < 0.12 && cell.brightness > floorThreshold && Math.random() < 0.15) {
            cell.brightness = floor;
            cell.sentient = false; // phrase has faded; release the cell
            continue;
          }
          if (cell.brightness < floorThreshold) {
            cell.brightness = floor;
            cell.sentient = false;
          }
        }
      }
    }
  }

  /** Globally synchronized glyph mutation across the entire grid.
   *  Stores previous character for cross-fade rendering. */
  mutateGrid() {
    const mutationChance = this.activeConfig.mutationChance ?? 0.03;
    for (let c = 0; c < this.totalCols; c++) {
      const col = this.grid[c];
      for (let r = 0; r < this.gridRows; r++) {
        const cell = col[r];
        // Sentient cells spell a phrase — never mutate them or the words scramble.
        if (cell.sentient) {
          cell.prevChar = null;
          continue;
        }
        if (Math.random() < mutationChance) {
          cell.prevChar = cell.char;
          cell.char = this.randChar();
        } else {
          cell.prevChar = null;
        }
      }
    }
  }

  /**
   * Render the entire grid, each glyph with its own glow, then the bloom.
   * Brighter cells glow more, which makes the luminous cascade seen in the film.
   *
   * Colour comes from the brightness→colour LUT, baked into the sprites:
   * background → primary → glow → white cursor.
   */
  renderGrid(themeColors) {
    const { ctx, sprites, dpr } = this;
    const CFG = this.activeConfig;
    const colW = CFG.colW * dpr;
    const lineH = CFG.font * CFG.lineH * dpr;

    // Whole device pixels from here on, so copied glyphs stay sharp.
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.fillStyle = themeColors.background;
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

    if (!this.colorLUT) this._buildColorLUT(themeColors);
    sprites.prepare(CFG, this.colorLUT, dpr);

    for (let c = 0; c < this.totalCols; c++) {
      const x = Math.round(c * colW);
      const col = this.grid[c];

      for (let r = 0; r < this.gridRows; r++) {
        const cell = col[r];
        let b = cell.brightness;
        if (b <= 0.01) continue;

        // Ghost flicker: dim cells occasionally spike brighter for one frame
        // (visual only — does not alter grid state)
        if (b > 0.05 && b < 0.25 && Math.random() < 0.006) {
          b += 0.15 + Math.random() * 0.1;
        }

        // Temporal dithering: disabled during screenshot capture
        let strength = this.isCapturing ? 1 : 1 + (Math.random() - 0.5) * 0.02;
        const y = Math.round(r * lineH);
        if (cell.prevChar) {
          strength *= 0.5;
          sprites.draw(ctx, cell.prevChar, b, x, y, strength);
        }
        sprites.draw(ctx, cell.char, b, x, y, strength);
      }
    }

    this.bloom.add(ctx, CFG.bloomRadius ?? 8, CFG.bloomIntensity ?? 0.15);
    ctx.globalAlpha = 1;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  /**
   * Paint one full frame in composite order: grid, then landing-glow bursts,
   * then the torch veil LAST so nothing (bloom, glows) bleeds through the dark.
   * The animation loop and the static repaint callers both route through here.
   */
  renderFrame(themeColors) {
    this.renderGrid(themeColors);
    const landingGlow = this.activeConfig.landingGlow ?? 0;
    if (landingGlow > 0 && this.landingGlows.length > 0) {
      this.renderLandingGlows(this.clock.time, themeColors);
    }
    // Torch/spotlight veil: hide everything except a soft radius at the pointer.
    if (this.torch && !this.isCapturing) this._renderTorch(themeColors);
  }

  /**
   * Composite a background-coloured veil over the finished frame with a soft
   * transparent hole that eases toward the pointer, so only the rain around the
   * cursor shows. Cheap: one radial gradient + one fillRect per frame.
   */
  _renderTorch(themeColors) {
    const ctx = this.ctx;
    const w = this.canvas.width / this.dpr;
    const h = this.canvas.height / this.dpr;
    const c = parseColorRGB(themeColors.background || "#000", {
      r: 0,
      g: 0,
      b: 0,
    });
    const solid = `rgba(${c.r},${c.g},${c.b},1)`;

    ctx.save();
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";

    // Pointer left the window (or the app lost focus) → no light, full veil.
    if (!this.pointerInside) {
      ctx.fillStyle = solid;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
      return;
    }

    // Ease the light toward the pointer for a trailing feel. On a still picture
    // (reduced motion) there is no next frame to ease in, so go straight there.
    const ease = this.animationId ? 0.18 : 1;
    this.torchX += (this.pointerX - this.torchX) * ease;
    this.torchY += (this.pointerY - this.torchY) * ease;

    const R = this.torchRadius;
    const clear = `rgba(${c.r},${c.g},${c.b},0)`;
    const grad = ctx.createRadialGradient(
      this.torchX,
      this.torchY,
      R * 0.12,
      this.torchX,
      this.torchY,
      R,
    );
    grad.addColorStop(0, clear);
    grad.addColorStop(0.6, clear);
    grad.addColorStop(1, solid); // fully veiled by the outer radius (and beyond)
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }

  /** Toggle torch/spotlight mode. Repaints once if the loop is stopped. */
  setTorch(on) {
    this.torch = !!on;
    if (!this.animationId) this._repaint();
    return this.torch;
  }

  /** Draw the current state once, outside the loop. */
  _repaint() {
    if (!this.grid.length || !this.ctx) return;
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
   * Render multi-layered elliptical glow bursts at the canvas bottom.
   * Three concentric layers with exponential decay (~120ms half-life)
   * create a phosphor-persistence effect rather than a cartoonish pop.
   */
  renderLandingGlows(timestamp, themeColors) {
    const ctx = this.ctx;
    const canvasH = window.innerHeight;

    ctx.save();
    ctx.globalCompositeOperation = "lighter";

    // Three layers: tight core (fast decay), mid bloom, wide halo (slow decay)
    const layers = [
      { rScale: 0.3, aScale: 0.5, halfLife: 80 },
      { rScale: 0.7, aScale: 0.2, halfLife: 140 },
      { rScale: 1.5, aScale: 0.06, halfLife: 220 },
    ];

    for (let i = this.landingGlows.length - 1; i >= 0; i--) {
      const g = this.landingGlows[i];
      const age = timestamp - g.birth;
      if (age > 600) {
        this.landingGlows.splice(i, 1);
        continue;
      }

      for (const layer of layers) {
        // Exponential decay: each layer has its own half-life
        const alpha =
          g.intensity * layer.aScale * Math.exp((-age * 0.693) / layer.halfLife);
        if (alpha < 0.003) continue;

        const r = g.radius * layer.rScale;

        // Elliptical shape (wider than tall) via scale transform
        ctx.save();
        ctx.translate(g.x, canvasH);
        ctx.scale(1.0, 0.4);

        const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
        grad.addColorStop(0, themeColors.glow);
        grad.addColorStop(0.15, themeColors.glow);
        grad.addColorStop(0.5, themeColors.primary);
        grad.addColorStop(1, "transparent");

        ctx.globalAlpha = alpha;
        ctx.fillStyle = grad;
        ctx.fillRect(-r, -r, r * 2, r);

        ctx.restore();
      }
    }

    ctx.restore();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  }

  /**
   * Render the current grid state at a target resolution and return a PNG blob.
   * Uses the DPR scaling trick: same logical coordinates, more physical pixels.
   * Disables temporal dithering for a clean, stable capture.
   */
  captureHighRes(targetW, targetH) {
    const offCanvas = document.createElement("canvas");
    offCanvas.width = targetW;
    offCanvas.height = targetH;
    const offCtx = offCanvas.getContext("2d");

    // Scale to cover the entire target canvas (no gaps)
    const logicalW =
      this.totalCols * (this.activeConfig.colW || this.activeConfig.font);
    const logicalH =
      this.gridRows * this.activeConfig.font * this.activeConfig.lineH;
    const scale = Math.max(targetW / logicalW, targetH / logicalH);

    // Save engine state
    const savedCanvas = this.canvas;
    const savedCtx = this.ctx;
    const savedDpr = this.dpr;
    const savedSprites = this.sprites;
    const savedBloom = this.bloom;

    try {
      this.isCapturing = true;

      // Swap to offscreen canvas with scaled transform
      this.canvas = offCanvas;
      this.ctx = offCtx;
      this.dpr = scale;
      this.sprites = new GlyphSprites();
      this.bloom = new Bloom();

      // Render current state at target resolution
      const themeColors = getCurrentThemeColors();
      this.renderGrid(themeColors);

      const landingGlow = this.activeConfig.landingGlow ?? 0;
      if (landingGlow > 0 && this.landingGlows.length > 0) {
        this.renderLandingGlows(this.clock.time, themeColors);
      }
    } finally {
      // Restore engine state — even if a swap/render step above threw, the
      // live engine must never keep pointing at the dead offscreen canvas.
      this.canvas = savedCanvas;
      this.ctx = savedCtx;
      this.dpr = savedDpr;
      this.sprites = savedSprites;
      this.bloom = savedBloom;
      this.isCapturing = false;
    }

    return new Promise((resolve) => offCanvas.toBlob(resolve, "image/png"));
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
    for (let i = 0; i < ticks; i++) this.tick(this.clock.tick());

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

  /** Move the rain on by one tick. */
  tick(time) {
    this.globalTick++;

    // Decay brightness at ~30fps
    if (time - this.lastDecayTime >= DECAY_INTERVAL_MS) {
      this.lastDecayTime = time;
      this.decayGrid();
    }

    // Globally synchronized glyph mutations
    const glyphSyncInterval = this.activeConfig.glyphSyncInterval ?? 6;
    if (this.globalTick % glyphSyncInterval === 0) {
      this.mutateGrid();
    }

    // Stammer: periodically all highlighted heads pause for one tick
    this.stammerCounter++;
    const stammerInterval = this.activeConfig.stammerInterval ?? 90;
    const isStammerFrame = this.stammerCounter >= stammerInterval;
    if (isStammerFrame) {
      this.stammerCounter = 0;
    }

    // Step streams (advance cursors, set brightness in grid)
    // Then update heads (counteract decay, apply flicker)
    const landingGlow = this.activeConfig.landingGlow ?? 0;
    const colW = this.activeConfig.colW;
    for (const s of this.streams) {
      s.step(this.activeConfig, this.grid, time, isStammerFrame);
      s.updateHead(this.grid, this.globalTick);

      // Collect landing glow burst when a stream head exits the bottom
      if (s.justLanded && !s.del && landingGlow > 0) {
        this.landingGlows.push({
          x: s.col * colW + colW / 2,
          intensity: landingGlow,
          radius: this.activeConfig.landingGlowSize ?? 60,
          birth: time,
        });
        s.justLanded = false;
        // Cap array for performance
        if (this.landingGlows.length > 30) this.landingGlows.shift();
      }
    }
  }

  async start() {
    const prefersReducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;

    this.stop();
    // start() owns resuming from here: a stale pause flag would let a
    // visibilitychange mid-setup() enter loop() alongside ours (2x rain).
    this._pausedByVisibility = false;
    try {
      const gen = ++this._startGen;
      // No repaint: the grid is about to be rebuilt by setup(), so a frame
      // of the old grid here would be thrown away.
      this.refreshColors({ repaint: false });
      this.globalTick = 0;
      this.stammerCounter = 0;
      await this.setup();
      // A newer start() ran while we awaited setup() — let it own the loop.
      if (gen !== this._startGen) return true;

      if (prefersReducedMotion) {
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
    this.torch = false; // reset clears torch/spotlight mode
    this.torchRadiusUser = null; // and its custom radius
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
      this._buildColorLUT(base); // restore the base palette
      return base;
    }
    // In steps of 1/15 s: each new palette means drawing every glyph again.
    const step = Math.floor(elapsed / (4 * TICK_MS));
    if (step === ps.step) return ps.colorsNow;
    ps.step = step;
    const p = elapsed / ps.duration;
    const k = p < 0.12 ? p / 0.12 : 1 - (p - 0.12) / 0.88; // attack, then fade
    const eff = this._blendColors(base, ps.colors, k);
    this._buildColorLUT(eff);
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
    // Cache the resolved colours so the render path (loop/renderGrid) never
    // re-reads getComputedStyle; this is the only place they're refreshed.
    this.themeColors = themeColors;
    this.activeConfig.baseCol = themeColors.primary;
    this.activeConfig.headCol = themeColors.glow;
    this._buildColorLUT(themeColors);
    // No loop running (reduced motion / paused): repaint the static frame so a
    // theme switch recolours the visible rain instead of leaving stale colours.
    if (repaint && !this.animationId && this.grid.length && this.ctx) {
      this.renderFrame(themeColors);
    }
  }

  /**
   * Rebuild the brightness→colour LUT for the current theme. Called only on
   * palette change (refreshColors / theme apply), never per frame, so the
   * render loop stays allocation-free.
   *
   * No per-theme palette is authored yet, so the palette is DERIVED from the
   * theme's existing colours: a gradient from the background at brightness 0,
   * through the primary trail colour, up into the glow band, ending in a white
   * cursor at the head (clamped flat for brightness >= ~0.85). This reproduces
   * the previous three-band mapping (primary → glow → white) as a smooth ramp.
   * A future explicit `palette` in the theme registry would replace these stops.
   */
  _buildColorLUT(themeColors) {
    const bg = parseColorRGB(themeColors.background, { r: 0, g: 0, b: 0 });
    const primary = parseColorRGB(themeColors.primary, { r: 0, g: 255, b: 0 });
    const glow = parseColorRGB(themeColors.glow, { r: 159, g: 255, b: 159 });
    const cursor = { r: 255, g: 255, b: 255 }; // white head

    // Ordered stops (ascending `at`). Positions mirror the old bands: primary
    // owns the low-mid trail, glow the upper-mid, white the head from ~0.85 up.
    this.colorLUT = buildLUT([
      { at: 0.0, c: bg },
      { at: 0.08, c: primary },
      { at: 0.5, c: glow },
      { at: 0.85, c: cursor },
    ]);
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

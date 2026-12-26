// @ts-check
/**
 * @file field.js
 * The rain itself, without a screen: a grid of glyphs that never move, and
 * streams that light them as they fall. The engine shows one live; a wallpaper
 * makes its own.
 *
 * Rendering model: A persistent grid of characters covers the whole field.
 * Streams are brightness cursors — they illuminate cells as they pass downward.
 * Cells decay toward `dimFloor`; when `dimFloor` is 0 (the current default and
 * most presets) they reach true black, when it's > 0 they retain a faint
 * persistent glyph field. Some presets (whisper, emberfall) use a small floor
 * for the dense, luminous look seen in the film.
 *
 * Film-inspired behaviors (Carl Newton's digital rain analysis):
 *  - Globally synchronized glyph mutations (all changes on the same tick)
 *  - Head stammer: every `stammerInterval` ticks, the `highlightChance` share of
 *    heads that would step just then wait for one more
 *  - Depth conveyed via opacity layers only (uniform font size)
 *  - Head character flickers (throttled); grid characters are near-static
 *  - Brightness-based color mapping (white → glow → green → dim)
 *  - Continuous speed wobble (sine wave with irrational frequency)
 *  - Full-screen bloom pass (bloom.js)
 *  - Multiple raindrops per column (concurrent streams with natural spacing)
 *  - Temporal dithering (tiny alpha noise prevents gradient banding)
 *  - Glyph cross-fade on mutation (old + new at 50% opacity each)
 *
 * All timing is in ticks, 60 a second on any screen (clock.js). Colour, bloom,
 * dithering and the cross-fade happen in draw.js.
 */

/** Brightness decay runs at this interval (~30fps). */
const DECAY_INTERVAL_MS = 33;

class Stream {
  constructor(colIndex, rows, config, glyphs, sentientPhrases, random) {
    this.random = random;
    this.col = colIndex;
    this.rows = rows;
    this.glyphs = glyphs;
    this.sentientPhrases = sentientPhrases;
    this.isExtra = false;
    this.era = 0;
    this.reset(config);
  }

  randInt(n) {
    return Math.floor(this.random() * n);
  }

  randChar() {
    return this.glyphs.charAt(this.randInt(this.glyphs.length));
  }

  reset(CFG) {
    // Depth via opacity layers
    this.layer = CFG.layers > 0 ? this.randInt(CFG.layers) : 0;
    this.opacity = CFG.layerOp?.[this.layer] ?? 1;

    // Deletion flag: stream erases cells instead of illuminating them
    this.del = this.random() < CFG.delChance;

    // The heads that stammer
    this.hasHighlight =
      !this.del && this.random() < (CFG.highlightChance ?? 0.2);

    this.len = Math.round(
      CFG.minTrail + this.random() * (CFG.maxTrail - CFG.minTrail),
    );
    this.headGlow = CFG.headGlowMin + this.randInt(CFG.headGlowMax - CFG.headGlowMin + 1);

    // Short restart delay (~12% of screen height) keeps columns well-covered
    // Extra streams get additional delay for spacing discipline
    const delayBase = this.randInt(Math.max(1, Math.floor(this.rows * 0.12)));
    const extraDelay = this.isExtra ? (CFG.minStreamGap ?? 12) : 0;
    this.head = -(delayBase + extraDelay);

    // Throttled head flicker character
    this.headFlickerInterval = CFG.headFlickerInterval ?? 3;
    this.headChar = this.randChar();

    // Per-stream speed variation (+-50% base for organic distribution)
    const speedVar = 0.5;
    this.baseSpeed =
      CFG.speed * (1 + (this.random() * speedVar * 2 - speedVar));
    // Random phase for continuous sine-wave wobble (non-repeating organic drift)
    this.speedPhase = this.random() * Math.PI * 2;
    this.lastUpdate = 0;

    // Sentient phrases: occasionally a stream spells out a hidden message
    if (this.random() < (CFG.sentientChance ?? 0.069) && this.sentientPhrases.length) {
      this.isSentient = true;
      this.sentientText =
        this.sentientPhrases[this.randInt(this.sentientPhrases.length)];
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
        if (this.random() < 0.5) {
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

    grid[this.col][this.head].era = this.era;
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

export class RainField {
  /**
   * @param {{ config: any, glyphs: string, phrases?: string[], random?: () => number }} options
   *   `config` is read live, so `rain gravity` and friends act at once. With a
   *   seeded `random`, the same seed makes the same rain.
   */
  constructor({ config, glyphs, phrases = [], random = Math.random }) {
    this.config = config;
    this.glyphs = glyphs;
    this.phrases = phrases;
    this.random = random;
    this.cols = 0;
    this.rows = 0;
    this.time = 0;
    /** Goes up when a new theme falls in. A cell keeps the era it was lit in, and its colours. */
    this.era = 0;
    /** @type {{ char: string, prevChar: string | null, brightness: number, sentient: boolean, era: number }[][]} */
    this.grid = [];
    /** @type {Stream[]} */
    this.streams = [];
    /** Streams that just reached the bottom, for the glow they leave there. */
    /** @type {{ col: number, birth: number }[]} */
    this.landings = [];
    /** Hears about each row a lit stream reaches. @type {((stream: Stream) => void) | null} */
    this.onFall = null;
    this.ticks = 0;
    this.lastDecay = 0;
    this.sinceStammer = 0;
  }

  #randInt(n) {
    return Math.floor(this.random() * n);
  }

  #newCell() {
    return {
      char: this.glyphs.charAt(this.#randInt(this.glyphs.length)),
      prevChar: null,
      brightness: 0,
      // Set while a sentient stream owns this cell (spelling a phrase); the
      // glyph mutation pass skips these so the words stay readable.
      sentient: false,
      era: this.era,
    };
  }

  /** Take a new size. Rain that still fits carries on falling. */
  resize(cols, rows) {
    const before = Math.min(this.cols, cols);
    this.cols = cols;
    this.rows = rows;

    this.grid.length = before;
    for (const col of this.grid) {
      col.length = Math.min(col.length, rows);
      while (col.length < rows) col.push(this.#newCell());
    }
    this.streams = this.streams.filter((s) => s.col < cols);
    for (const s of this.streams) s.rows = rows;
    this.landings = this.landings.filter((l) => l.col < cols);
    this.#addColumns(before);
  }

  /** Fill the columns from `first` to the right edge, already mid-rain. */
  #addColumns(first) {
    const added = [];
    const newStream = (col) =>
      new Stream(col, this.rows, this.config, this.glyphs, this.phrases, this.random);

    for (let col = first; col < this.cols; col++) {
      // Characters exist at every position, at brightness 0 (black). Streams
      // light them as they pass.
      this.grid.push(Array.from({ length: this.rows }, () => this.#newCell()));

      if (this.random() >= this.config.density) continue;
      added.push(newStream(col));

      // Several drops per column: some get a second stream, which waits longer
      // between runs to keep its distance.
      if (this.random() < (this.config.multiStream ?? 0.2)) {
        const extra = newStream(col);
        extra.isExtra = true;
        added.push(extra);
      }
    }
    this.streams.push(...added);

    // Scatter initial head positions and pre-illuminate trails
    // so the rain is evenly distributed from the first frame
    const decayBase = this.config.decayBase;
    const minGap = this.config.minStreamGap ?? 12;
    for (const s of added) {
      s.head = -this.#randInt(this.rows) + this.#randInt(this.rows + s.len);
      // Stagger extra streams further from primaries for spacing
      if (s.isExtra) {
        s.head -= minGap + this.#randInt(minGap);
      }
      s.lastUpdate = this.time;

      // Pre-illuminate the trail behind the initial head position
      if (!s.del) {
        const peak = s.isSentient ? s.opacity * 0.6 : s.opacity;
        for (let i = 0; i <= s.len; i++) {
          const r = s.head - i;
          if (r < 0 || r >= this.rows) continue;
          const brightness = Math.pow(decayBase, i) * peak;
          if (brightness > this.grid[s.col][r].brightness) {
            this.grid[s.col][r].brightness = brightness;
          }
        }
      }
    }
  }

  /** Finish every change of character, for a picture: halfway is a smudge. */
  settle() {
    for (const col of this.grid) for (const cell of col) cell.prevChar = null;
  }

  /** Move the rain on by one tick, to `time`. */
  tick(time) {
    const CFG = this.config;
    this.time = time;
    this.ticks++;

    if (time - this.lastDecay >= DECAY_INTERVAL_MS) {
      this.lastDecay = time;
      this.#decay();
    }

    // Globally synchronized glyph mutations
    if (this.ticks % (CFG.glyphSyncInterval ?? 6) === 0) this.#mutate();

    // Stammer: periodically all highlighted heads pause for one tick
    this.sinceStammer++;
    const stammer = this.sinceStammer >= (CFG.stammerInterval ?? 90);
    if (stammer) this.sinceStammer = 0;

    // Step streams (advance cursors, set brightness in grid)
    // Then update heads (counteract decay, apply flicker)
    for (const s of this.streams) {
      s.era = this.era;
      const before = s.head;
      s.step(CFG, this.grid, time, stammer);
      s.updateHead(this.grid, this.ticks);
      if (this.onFall && !s.del && s.head > before && s.head >= 0 && s.head <= s.rows) this.onFall(s);

      if (s.justLanded && !s.del && CFG.landingGlow > 0) {
        this.landings.push({ col: s.col, birth: time });
        s.justLanded = false;
        // Cap array for performance
        if (this.landings.length > 30) this.landings.shift();
      }
    }
  }

  /** Decay all grid cell brightnesses toward `dimFloor` (0 = fade to black). */
  #decay() {
    const decay = this.config.decayBase;
    const floor = this.config.dimFloor ?? 0;
    const floorThreshold = floor + 0.005;
    for (let c = 0; c < this.cols; c++) {
      const col = this.grid[c];
      for (let r = 0; r < this.rows; r++) {
        const cell = col[r];
        if (cell.brightness > floorThreshold) {
          cell.brightness *= decay;
          // Uneven tail dissolve: dim cells randomly snap out early,
          // creating gritty analogue fade instead of smooth decay
          if (cell.brightness < 0.12 && cell.brightness > floorThreshold && this.random() < 0.15) {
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
  #mutate() {
    const mutationChance = this.config.mutationChance ?? 0.03;
    for (let c = 0; c < this.cols; c++) {
      const col = this.grid[c];
      for (let r = 0; r < this.rows; r++) {
        const cell = col[r];
        // Sentient cells spell a phrase — never mutate them or the words scramble.
        if (cell.sentient) {
          cell.prevChar = null;
          continue;
        }
        if (this.random() < mutationChance) {
          cell.prevChar = cell.char;
          cell.char = this.glyphs.charAt(this.#randInt(this.glyphs.length));
        } else {
          cell.prevChar = null;
        }
      }
    }
  }
}

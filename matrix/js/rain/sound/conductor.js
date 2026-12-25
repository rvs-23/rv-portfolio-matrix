// @ts-check
/**
 * @file conductor.js
 * Lets a few of the falling streams sing. A song starts as a stream enters at
 * the top, plays a note every few rows, and ends when the stream lands.
 */

/**
 * @typedef {object} Note
 * @property {number} at - When to play it, on the audio clock.
 * @property {number} x - Across the screen, 0 to 1.
 * @property {number} y - Down the screen, 0 to 1.
 * @property {number} near - 1 for the brightest streams, 0 for the faintest.
 * @property {number} quick - 1 for the fastest streams of this rain, 0 for the slowest.
 * @property {number} k - Which note of the song: 0, 1, 2...
 * @property {number} gap - Seconds until the next one, about.
 * @property {number} left - Seconds until the stream lands, about.
 * @property {Record<string, any>} song - What a voice remembers during a song.
 */

/**
 * @typedef {object} Voice
 * @property {number} singers - The most streams that sing at once.
 * @property {[number, number]} rest - Seconds from the start of one song to the next.
 * @property {number} every - Rows between notes.
 * @property {(ctx: BaseAudioContext, out: AudioNode) => Singer} make
 */

/**
 * @typedef {object} Singer
 * @property {(note: Note) => void} [start] - A stream entered at the top.
 * @property {(note: Note) => void} [step] - It fell another few rows.
 * @property {(note: Note) => void} [land] - It reached the bottom.
 */

/** A song this quiet, in seconds, belongs to a stream that is gone. */
const GONE = 2;

export class Conductor {
  /** @param {Voice} voice @param {Singer} singer */
  constructor(voice, singer) {
    this.voice = voice;
    this.singer = singer;
    /** @type {Map<object, { notes: number, row: number, at: number, pace: number, memory: object }>} */
    this.songs = new Map();
    this.nextSong = 0;
  }

  /**
   * A stream's head reached `row`: 0 is the top, `rows` is just past the bottom.
   * @param {object} stream - Only used to tell one from another.
   * @param {{ row: number, rows: number, x: number, near: number, quick: number, pace: number }} place
   *   `pace` is a first guess at the seconds per row.
   * @param {number} at
   */
  move(stream, { row, rows, x, near, quick, pace }, at) {
    const { every } = this.voice;
    if (row === 0 && this.#mayStart(at)) {
      this.songs.set(stream, { notes: 0, row, at, pace, memory: {} });
    }
    const song = this.songs.get(stream);
    if (!song) return;

    if (row > song.row) song.pace += ((at - song.at) / (row - song.row) - song.pace) * 0.4;
    song.row = row;
    song.at = at;
    if (row < rows && row % every !== 0) return;

    /** @type {Note} */
    const note = {
      at,
      x,
      y: row / rows,
      near,
      quick,
      k: song.notes++,
      gap: every * song.pace,
      left: (rows - row) * song.pace,
      song: song.memory,
    };
    if (row === 0) this.singer.start?.(note);
    else if (row < rows) this.singer.step?.(note);
    else {
      this.songs.delete(stream);
      this.singer.land?.(note);
    }
  }

  #mayStart(/** @type {number} */ at) {
    const { singers, rest } = this.voice;
    for (const [stream, song] of this.songs) if (at - song.at > GONE) this.songs.delete(stream);
    if (this.songs.size >= singers || at < this.nextSong) return false;
    this.nextSong = at + rest[0] + Math.random() * (rest[1] - rest[0]);
    return true;
  }
}

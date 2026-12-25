/**
 * @file portfolio/client/sound.js
 * A plucked string, by Karplus-Strong: a burst of noise, averaged as it loops.
 */

let audio;

/** Plays a MIDI note. Call it from a click: browsers allow no sound before one. */
export function pluck(midi) {
  audio ??= new AudioContext();
  void audio.resume();
  const rate = audio.sampleRate;
  const period = Math.round(rate / (440 * 2 ** ((midi - 69) / 12)));
  const buffer = audio.createBuffer(1, rate * 2, rate);
  const out = buffer.getChannelData(0);
  for (let i = 0; i < out.length; i++) {
    out[i] = i < period ? Math.random() * 2 - 1 : 0.498 * (out[i - period] + (out[i - period - 1] ?? 0));
  }
  const source = audio.createBufferSource();
  const gain = audio.createGain();
  source.buffer = buffer;
  gain.gain.value = 0.35;
  source.connect(gain).connect(audio.destination);
  source.start();
}

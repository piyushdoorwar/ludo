// Every sound is made in the browser (UI-08), with a different voice for each look.
import { LOOKS, type LookKey } from './draw.js';
import { store } from './store.ts';

let ac: AudioContext | undefined;
export const muted = () => store.get('muted') === '1';
export const setMuted = (on: boolean) => store.set('muted', on ? '1' : '0');

/** Browsers allow sound only after a tap. */
export function wake() {
  try { ac ??= new AudioContext(); void ac.resume(); } catch { /* no sound here */ }
}
addEventListener('pointerdown', wake, { passive: true });
addEventListener('keydown', wake);

function tone(wave: OscillatorType, freq: number, when = 0, len = .1, vol = .18, to = freq * .7) {
  if (!ac) return;
  const t = ac.currentTime + when, o = ac.createOscillator(), g = ac.createGain();
  o.type = wave;
  o.frequency.setValueAtTime(freq, t);
  o.frequency.exponentialRampToValueAtTime(to, t + len);
  g.gain.setValueAtTime(vol * (wave === 'square' ? .45 : 1), t);
  g.gain.exponentialRampToValueAtTime(.001, t + len);
  o.connect(g).connect(ac.destination);
  o.start(t);
  o.stop(t + len);
}
function knock(when: number, freq: number, vol = .25) {
  if (!ac) return;
  const len = Math.floor(ac.sampleRate * .045), buf = ac.createBuffer(1, len, ac.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3;
  const src = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
  src.buffer = buf; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = 3; g.gain.value = vol * 2;
  src.connect(f).connect(g).connect(ac.destination);
  src.start(ac.currentTime + when);
}

export type Sound = 'roll' | 'hop' | 'out' | 'capture' | 'home' | 'six' | 'none';

export function play(look: LookKey, name: Sound, step = 0) {
  if (muted() || !ac) return;
  const v = LOOKS[look].sound;
  switch (name) {
    case 'roll': for (let i = 0; i < 7; i++) knock(i * .065 + Math.random() * .02, 900 + Math.random() * 1800); break;
    case 'hop': tone(v.wave, v.base * 2 ** (step / 12), 0, v.len, .16); knock(0, look === 'wood' ? 700 : 2200, .12); break;
    case 'out': tone(v.wave, v.chord[0]!, 0, .12); tone(v.wave, v.chord[2]!, .09, .18); break;
    case 'capture': knock(0, 300, .5); tone('sawtooth', 520, .02, .35, .25, 70); break;
    case 'home': v.chord.forEach((f, i) => tone(v.wave, f * 1.5, i * .08, .22, .16, f * 1.5)); break;
    case 'six': tone(v.wave, 660, .45, .1); tone(v.wave, 990, .55, .16); break;
    case 'none': tone('sine', 150, 0, .18, .2, 90); break;
  }
}

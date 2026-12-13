// Clockwork sound, synthesised live: cog chimes, spring boings, the chime
// pulse, a tick-tock heartbeat and little fanfares. No audio files, so the
// toyworks plays offline from its own folder.

let ctx = null;
let muted = false;
let cogStreak = 0;

export function ensureAudio() {
  if (ctx || typeof window === 'undefined') return;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (AC) ctx = new AC();
}

export function setMuted(value) { muted = value; }
export function isMuted() { return muted; }

function tone(freq, dur = 0.14, type = 'sine', gain = 0.12, when = 0, slideTo = null) {
  if (!ctx || muted) return;
  const t = ctx.currentTime + when;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  amp.gain.setValueAtTime(gain, t);
  amp.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(amp).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

function noiseBurst(dur = 0.18, gain = 0.08, freq = 900) {
  if (!ctx || muted) return;
  const t = ctx.currentTime;
  const len = Math.floor(ctx.sampleRate * dur);
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = freq;
  const amp = ctx.createGain();
  amp.gain.value = gain;
  src.connect(filter).connect(amp).connect(ctx.destination);
  src.start(t);
}

export function playEvent(event) {
  if (!ctx || muted) return;
  if (ctx.state === 'suspended') ctx.resume();
  switch (event.type) {
    case 'tick':
      tone(event.second % 2 ? 1560 : 1180, 0.035, 'square', 0.018);
      break;
    case 'cog': {
      cogStreak = Math.min(cogStreak + 1, 12);
      const scale = [880, 988, 1109, 1319, 1480, 1760];
      tone(scale[cogStreak % scale.length], 0.16, 'triangle', 0.11);
      tone(scale[cogStreak % scale.length] * 2, 0.08, 'sine', 0.04);
      break;
    }
    case 'spring':
      tone(320, 0.28, 'sine', 0.14, 0, 980);
      tone(640, 0.2, 'triangle', 0.08, 0.05, 1440);
      break;
    case 'heart':
      tone(659, 0.14, 'sine', 0.11);
      tone(988, 0.2, 'sine', 0.11, 0.1);
      break;
    case 'crank':
      for (let i = 0; i < 5; i++) tone(520 + i * 130, 0.07, 'square', 0.05, i * 0.06);
      break;
    case 'key':
      [784, 988, 1175, 1568].forEach((f, i) => tone(f, 0.2, 'triangle', 0.12, i * 0.09));
      break;
    case 'gate':
      noiseBurst(0.5, 0.1, 320);
      tone(196, 0.55, 'sawtooth', 0.06, 0, 98);
      tone(587, 0.3, 'triangle', 0.1, 0.32);
      tone(880, 0.36, 'triangle', 0.1, 0.44);
      break;
    case 'pulse':
      tone(1320, 0.5, 'sine', 0.1, 0, 440);
      tone(1980, 0.4, 'sine', 0.05, 0.04, 660);
      break;
    case 'hurt':
      tone(220, 0.22, 'sawtooth', 0.12, 0, 110);
      noiseBurst(0.16, 0.09, 500);
      cogStreak = 0;
      break;
    case 'badge':
      tone(1047, 0.14, 'triangle', 0.1);
      tone(1568, 0.22, 'triangle', 0.1, 0.09);
      break;
    case 'clear':
      [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => tone(f, 0.26, 'triangle', 0.12, i * 0.12));
      noiseBurst(0.7, 0.05, 2400);
      break;
    default:
      break;
  }
}

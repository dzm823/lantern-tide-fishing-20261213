// Lantern Tide sound: everything is synthesised with WebAudio, so the game
// ships no audio files and stays silent until the first key or click.

let ctx = null;
let master = null;
let muted = false;

export function ensureAudio() {
  if (ctx) {
    if (ctx.state === "suspended") ctx.resume();
    return ctx;
  }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 0.5;
  master.connect(ctx.destination);
  return ctx;
}

export function toggleMute() {
  muted = !muted;
  if (master) master.gain.value = muted ? 0 : 0.5;
  return muted;
}

export function isMuted() {
  return muted;
}

function tone(freq, dur, type = "sine", vol = 0.2, slideTo = null, delay = 0) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
  gain.gain.setValueAtTime(0, t0);
  gain.gain.linearRampToValueAtTime(vol, t0 + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(gain).connect(master);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

function noise(dur, vol = 0.15, low = 400, high = 2400, delay = 0) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + delay;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.setValueAtTime((low + high) / 2, t0);
  filter.frequency.exponentialRampToValueAtTime(high, t0 + dur);
  filter.Q.value = 0.8;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(vol, t0);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(filter).connect(gain).connect(master);
  src.start(t0);
}

export const sfx = {
  cast() { noise(0.35, 0.12, 600, 3200); },
  plop() { tone(320, 0.16, "sine", 0.22, 90); noise(0.12, 0.08, 300, 900); },
  nibble() { tone(880, 0.07, "triangle", 0.08); },
  bite() { tone(1320, 0.12, "triangle", 0.22); tone(1760, 0.16, "triangle", 0.2, null, 0.09); },
  hook() { noise(0.18, 0.18, 500, 2600); tone(520, 0.14, "square", 0.06, 780); },
  reelTick() { tone(1900 + Math.random() * 500, 0.03, "square", 0.035); },
  splash(big = false) { noise(big ? 0.5 : 0.28, big ? 0.24 : 0.14, 250, 1600); },
  snap() { tone(1500, 0.1, "sawtooth", 0.16, 240); noise(0.2, 0.16, 900, 3000); },
  escape() { tone(660, 0.3, "sine", 0.14, 330); },
  coin() { tone(1568, 0.09, "square", 0.08); tone(2093, 0.16, "square", 0.08, null, 0.07); },
  buy() { sfx.coin(); tone(1046, 0.2, "triangle", 0.14, null, 0.14); },
  fanfare(rarity = 0) {
    const base = [523, 659, 784, 1046, 1318];
    const n = 3 + Math.min(2, rarity);
    for (let i = 0; i < n; i++) tone(base[i], 0.34, "triangle", 0.18, null, i * 0.11);
    if (rarity >= 3) tone(1568, 0.6, "triangle", 0.16, null, n * 0.11);
  },
  dayEnd() {
    [392, 523, 659, 784].forEach((f, i) => tone(f, 0.5, "sine", 0.14, null, i * 0.16));
  },
};

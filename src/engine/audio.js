// Sound in FX Rush has two sources. Recorded samples (public/audio/sfx, listed in sfx-manifest.js, credited in
// public/audio/CREDITS.md) carry the physical sounds; the chiptune cues and the music are synthesised here with Web
// Audio. Every synth voice stays as the fallback, so a sound still plays while its sample loads or if it fails.
// Everything fires on the same frame the damage lands. A per-sound voice limit keeps a 30-kill explosion chain loud,
// not clipped. The music is a small step sequencer: one loop per scene and a harder one for bosses.

import { SFX_SAMPLES } from "./sfx-manifest.js";

let ac = null, master, sfxBus, sfxHp, musicBus, musicFilter, musicDuck, comp, limiter, noiseBuf, delay, delayGain;
let mood = "normal";
const settings = { master: 0.8, sfx: 0.9, music: 0.45, muted: false };
try {
  Object.assign(settings, JSON.parse(localStorage.getItem("fxrush.audio") ?? "{}"));
} catch {}
const save = () => {
  try {
    localStorage.setItem("fxrush.audio", JSON.stringify(settings));
  } catch {}
};

export function initAudio() {
  if (ac) {
    if (ac.state === "suspended") ac.resume();
    return;
  }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ac = new AC({ latencyHint: "interactive" });
  master = ac.createGain();
  comp = ac.createDynamicsCompressor();
  comp.threshold.value = -14;
  comp.knee.value = 10;
  comp.ratio.value = 5;
  comp.attack.value = 0.003;
  comp.release.value = 0.16;
  // Brickwall safety limiter prevents clipping during 30-kill chain explosions without pumping normal combat.
  limiter = ac.createDynamicsCompressor();
  limiter.threshold.value = -2.5;
  limiter.knee.value = 2;
  limiter.ratio.value = 18;
  limiter.attack.value = 0.001;
  limiter.release.value = 0.08;
  sfxBus = ac.createGain();
  sfxHp = ac.createBiquadFilter();
  sfxHp.type = "highpass";
  sfxHp.frequency.value = 34;
  musicBus = ac.createGain();
  musicDuck = ac.createGain();
  musicDuck.gain.value = 1;
  musicFilter = ac.createBiquadFilter();
  musicFilter.type = "lowpass";
  musicFilter.frequency.value = 16000;
  musicFilter.Q.value = 0.7;
  delay = ac.createDelay(1);
  delay.delayTime.value = 0.36;
  const fb = ac.createGain();
  fb.gain.value = 0.3;
  delayGain = ac.createGain();
  delayGain.gain.value = 0.2;
  delay.connect(fb).connect(delay);
  delay.connect(delayGain).connect(musicDuck);
  sfxBus.connect(sfxHp).connect(comp);
  musicDuck.connect(musicFilter).connect(musicBus).connect(comp);
  comp.connect(limiter).connect(master).connect(ac.destination);
  const n = ac.sampleRate;
  noiseBuf = ac.createBuffer(1, n, n);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
  applyVolumes();
  loadSamples();
}
export function applyVolumes() {
  if (!ac) return;
  master.gain.value = settings.muted ? 0 : settings.master;
  sfxBus.gain.value = settings.sfx;
  musicBus.gain.value = settings.music * 0.55;
}
export const audioSettings = settings;
export function setVolume(kind, v) {
  settings[kind] = Math.max(0, Math.min(1, v));
  applyVolumes();
  save();
}
export function toggleMute() {
  settings.muted = !settings.muted;
  applyVolumes();
  save();
  return settings.muted;
}
export const audioTime = () => (ac ? ac.currentTime : 0);
export function suspendAudio(on) {
  if (!ac) return;
  if (on && ac.state === "running") ac.suspend();
  if (!on && ac.state === "suspended") ac.resume();
}
/** Smoothly shape the music bed for big moments: normal | cinema (ultimate/boss finish) | cards | pause. */
export function setAudioMood(next) {
  if (mood === next) return;
  mood = next;
  if (!ac || !musicDuck || !musicFilter) return;
  const now = ac.currentTime;
  const cfg = {
    normal: [1.0, 16000, 0.28],
    cinema: [0.58, 2200, 0.12],
    cards: [0.62, 1600, 0.18],
    pause: [0.42, 900, 0.14],
  }[next] ?? [1.0, 16000, 0.25];
  musicDuck.gain.cancelScheduledValues(now);
  musicDuck.gain.setTargetAtTime(cfg[0], now, cfg[2] * 0.35);
  musicFilter.frequency.cancelScheduledValues(now);
  musicFilter.frequency.setTargetAtTime(cfg[1], now, cfg[2] * 0.35);
}

// ---- building blocks
function env(g, t, a, peak, d, sustain = 0) {
  g.gain.cancelScheduledValues(t);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(peak, t + a);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0001, sustain || 0.0001), t + a + d);
}
function osc(type, f0, f1, t, dur, peak, dest, attack = 0.003) {
  const o = ac.createOscillator(), g = ac.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
  env(g, t, attack, peak, dur);
  o.connect(g).connect(dest);
  o.start(t);
  o.stop(t + attack + dur + 0.05);
  return o;
}
function noise(t, dur, peak, dest, { type = "bandpass", f0 = 2000, f1 = f0, q = 1, attack = 0.002, rate = 1 } = {}) {
  const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
  s.buffer = noiseBuf;
  s.playbackRate.value = rate;
  s.loop = true;
  f.type = type;
  f.frequency.setValueAtTime(f0, t);
  if (f1 !== f0) f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  f.Q.value = q;
  env(g, t, attack, peak, dur);
  s.connect(f).connect(g).connect(dest);
  s.start(t, Math.random() * 0.8);
  s.stop(t + attack + dur + 0.05);
  return s;
}
let shaperCurve = null;
function crunch(dest, amount = 18) {
  const ws = ac.createWaveShaper();
  if (!shaperCurve) {
    shaperCurve = new Float32Array(1024);
    for (let i = 0; i < 1024; i++) {
      const x = (i / 1023) * 2 - 1;
      shaperCurve[i] = ((1 + amount) * x) / (1 + amount * Math.abs(x));
    }
  }
  ws.curve = shaperCurve;
  ws.connect(dest);
  return ws;
}
function bus(vol, pan = 0) {
  const g = ac.createGain();
  g.gain.value = vol;
  if (pan && ac.createStereoPanner) {
    const p = ac.createStereoPanner();
    p.pan.value = Math.max(-1, Math.min(1, pan));
    g.connect(p).connect(sfxBus);
  } else g.connect(sfxBus);
  return g;
}

// ---- voice limits: how many of each can sound at once, and how close together
const LIMIT = {
  swing: [4, 0.03], hit: [6, 0.018], crit: [3, 0.04], heavy: [3, 0.05], kill: [5, 0.025], explode: [4, 0.05], bigboom: [2, 0.15],
  zap: [4, 0.04], thunder: [2, 0.12], ice: [4, 0.04], shatter: [3, 0.05], fire: [3, 0.06], magic: [4, 0.04], missile: [4, 0.04],
  xp: [6, 0.022], coin: [4, 0.03], heal: [2, 0.1], levelup: [1, 0.3], card: [2, 0.05], select: [1, 0.1], hurt: [2, 0.12], warn: [2, 0.25],
  roar: [1, 0.6], portal: [3, 0.1], shield: [2, 0.1], vortex: [2, 0.2], rush: [1, 0.3], jump: [2, 0.08], land: [2, 0.08],
  combo: [2, 0.1], shoot: [4, 0.04], ui: [2, 0.04], step: [2, 0.12], spawn: [3, 0.08], stage: [1, 0.5], victory: [1, 1], defeat: [1, 1],
  chest: [1, 0.3], boom3: [2, 0.2], whoosh: [3, 0.05], laser: [3, 0.06], poison: [3, 0.08], earth: [3, 0.07], holy: [3, 0.08],
};
const PRIORITY = {
  rush: 0, bigboom: 0, levelup: 0, roar: 0, victory: 0, defeat: 0, stage: 0, hurt: 0, select: 0, card: 0, ui: 0, shield: 0, chest: 0,
  crit: 1, heavy: 1, thunder: 1, explode: 1, shatter: 1, warn: 1, combo: 1, heal: 1,
};
const FATIGUE = new Set(["hit", "xp", "kill", "swing", "explode", "zap", "missile", "shoot", "fire", "ice"]);
const GLOBAL_SOFT_CAP = 16;
// HARD_CAP gates P1/P2 only. P0 (rush/levelup/roar/victory/stage/hurt/ui/...) always plays, each bounded by its LIMIT, so
// activeVoices can briefly read 21+ by design (a P0 cue arriving at 20) - it is a budget for non-critical sounds, not a ceiling.
const GLOBAL_HARD_CAP = 20;
const voices = {}, lastAt = {}, burst = {};
let activeVoices = 0;

/** Returns a gain multiplier (0 if gated out) applying per-sound limits, global voice cap, and rapid-fire anti-fatigue. */
function gate(name, dur) {
  if (!ac || settings.muted) return 0;
  const [max, gap] = LIMIT[name] ?? [4, 0.03], now = ac.currentTime;
  const prio = PRIORITY[name] ?? 2;
  if (prio >= 2 && activeVoices >= GLOBAL_SOFT_CAP) return 0;
  if (prio >= 1 && activeVoices >= GLOBAL_HARD_CAP) return 0;
  if ((voices[name] ?? 0) >= max || now - (lastAt[name] ?? -1) < gap) return 0;
  // Rapid repeat fatigue tracker: gently softens volume during 10-30x hit/xp/explosion bursts
  const prev = burst[name] ?? { t: 0, n: 0 };
  const decay = Math.max(0, 1 - (now - prev.t) / 0.45);
  const count = prev.n * decay + 1;
  burst[name] = { t: now, n: count };
  const fatigueK = FATIGUE.has(name) ? Math.max(0.48, 1 / (1 + Math.max(0, count - 1) * 0.16)) : 1;

  voices[name] = (voices[name] ?? 0) + 1;
  activeVoices++;
  lastAt[name] = now;
  const releaseMs = Math.min(2200, Math.max(40, dur * 1000 + 30));
  setTimeout(() => {
    voices[name] = Math.max(0, (voices[name] ?? 1) - 1);
    activeVoices = Math.max(0, activeVoices - 1);
  }, releaseMs);
  return fatigueK;
}
const rnd = (a, b) => a + Math.random() * (b - a);

// ---- the sounds. `w` is weight 0..1+ (how heavy the blow is), `pan` -1..1 from screen position.
const SOUNDS = {
  swing(t, { w = 0.5, pan = 0 } = {}) {
    const o = bus(0.5 + w * 0.3, pan);
    noise(t, 0.07 + w * 0.06, 0.55, o, { type: "bandpass", f0: 3200 + w * 600, f1: 700, q: 1.4, attack: 0.012 });
    noise(t + 0.01, 0.05, 0.25, o, { type: "highpass", f0: 5000, f1: 3000, q: 0.7, attack: 0.01 });
    return 0.2;
  },
  hit(t, { w = 0.5, pan = 0, pitch = 1 } = {}) {
    const o = bus(0.75, pan), c = crunch(o, 14);
    noise(t, 0.025, 0.9, o, { type: "highpass", f0: 2600 * pitch, q: 0.8, attack: 0.001 });
    osc("sine", 190 * pitch, 55, t, 0.09 + w * 0.06, 0.9, o, 0.001);
    osc("square", 110 * pitch, 45, t, 0.05 + w * 0.04, 0.22, c, 0.001);
    noise(t + 0.004, 0.06 + w * 0.05, 0.4, o, { type: "lowpass", f0: 1400, f1: 300, q: 0.9 });
    return 0.2;
  },
  crit(t, { pan = 0 } = {}) {
    const o = bus(0.8, pan), c = crunch(o, 22);
    noise(t, 0.03, 1, o, { type: "highpass", f0: 3500, q: 0.7, attack: 0.001 });
    osc("sine", 240, 50, t, 0.16, 1, o, 0.001);
    osc("square", 140, 40, t, 0.09, 0.3, c, 0.001);
    osc("sine", 1870, 1820, t + 0.005, 0.32, 0.18, o, 0.002);
    osc("sine", 2493, 2480, t + 0.005, 0.26, 0.12, o, 0.002);
    noise(t + 0.01, 0.18, 0.35, o, { type: "bandpass", f0: 6500, f1: 4000, q: 2 });
    return 0.35;
  },
  heavy(t, { pan = 0 } = {}) {
    const o = bus(0.9, pan), c = crunch(o, 20);
    noise(t, 0.035, 1, o, { type: "highpass", f0: 1800, q: 0.7, attack: 0.001 });
    osc("sine", 150, 38, t, 0.32, 1, o, 0.001);
    osc("sawtooth", 80, 30, t, 0.18, 0.35, c, 0.001);
    noise(t + 0.01, 0.4, 0.5, o, { type: "lowpass", f0: 900, f1: 120, q: 1 });
    return 0.45;
  },
  kill(t, { pan = 0, pitch = 1 } = {}) {
    const o = bus(0.45, pan);
    osc("triangle", 520 * pitch, 140 * pitch, t, 0.09, 0.5, o);
    noise(t, 0.12, 0.35, o, { type: "bandpass", f0: 1600, f1: 500, q: 1.2 });
    return 0.15;
  },
  explode(t, { w = 0.6, pan = 0 } = {}) {
    const o = bus(0.85, pan), c = crunch(o, 30);
    noise(t, 0.02, 1, o, { type: "highpass", f0: 1500, attack: 0.001 });
    noise(t, 0.5 + w * 0.5, 0.95, c, { type: "lowpass", f0: 2400, f1: 140, q: 0.7, attack: 0.004 });
    osc("sine", 95, 28, t, 0.45 + w * 0.3, 1, o, 0.002);
    for (let i = 0; i < 5; i++) noise(t + 0.06 + Math.random() * 0.35, 0.03, 0.25, o, { type: "highpass", f0: 3000, attack: 0.001 });
    return 1;
  },
  bigboom(t, { pan = 0 } = {}) {
    const o = bus(1, pan), c = crunch(o, 40);
    noise(t, 0.03, 1, o, { type: "highpass", f0: 900, attack: 0.001 });
    noise(t, 1.6, 1, c, { type: "lowpass", f0: 1800, f1: 60, q: 0.8, attack: 0.005 });
    osc("sine", 70, 22, t, 1.3, 1, o, 0.003);
    osc("sawtooth", 50, 25, t, 0.7, 0.3, c, 0.003);
    for (let i = 0; i < 10; i++) noise(t + 0.1 + Math.random() * 1, 0.04, 0.22, o, { type: "highpass", f0: 2500, attack: 0.001 });
    return 1.8;
  },
  zap(t, { pan = 0 } = {}) {
    const o = bus(0.4, pan), c = crunch(o, 12);
    const s = ac.createOscillator(), g = ac.createGain();
    s.type = "sawtooth";
    for (let i = 0; i < 9; i++) s.frequency.setValueAtTime(rnd(300, 2400), t + i * 0.022);
    env(g, t, 0.002, 0.5, 0.2);
    s.connect(g).connect(c);
    s.start(t);
    s.stop(t + 0.25);
    noise(t, 0.18, 0.6, o, { type: "highpass", f0: 4000, f1: 2500, q: 0.8 });
    return 0.25;
  },
  thunder(t, { pan = 0 } = {}) {
    const o = bus(0.95, pan), c = crunch(o, 25);
    noise(t, 0.06, 1, o, { type: "highpass", f0: 2000, attack: 0.001 });
    noise(t + 0.02, 0.12, 0.9, c, { type: "bandpass", f0: 3000, f1: 600, q: 0.6 });
    noise(t + 0.05, 1.4, 0.7, o, { type: "lowpass", f0: 600, f1: 60, q: 1 });
    osc("sine", 60, 30, t, 0.8, 0.7, o);
    return 1.5;
  },
  ice(t, { pan = 0 } = {}) {
    const o = bus(0.38, pan);
    for (let i = 0; i < 4; i++) osc("sine", rnd(2200, 4200), rnd(2000, 4000), t + i * 0.025, 0.18 + Math.random() * 0.2, 0.25, o, 0.001);
    noise(t, 0.3, 0.35, o, { type: "highpass", f0: 6000, f1: 9000, q: 0.5, attack: 0.01 });
    return 0.5;
  },
  shatter(t, { pan = 0 } = {}) {
    const o = bus(0.6, pan);
    noise(t, 0.05, 1, o, { type: "highpass", f0: 3000, attack: 0.001 });
    for (let i = 0; i < 7; i++) {
      const tt = t + Math.random() * 0.15;
      osc("triangle", rnd(1800, 5200), rnd(1500, 4000), tt, 0.08 + Math.random() * 0.15, 0.22, o, 0.001);
    }
    osc("sine", 160, 60, t, 0.15, 0.6, o);
    return 0.4;
  },
  fire(t, { pan = 0, w = 0.5 } = {}) {
    const o = bus(0.55, pan);
    noise(t, 0.35 + w * 0.3, 0.7, o, { type: "lowpass", f0: 600, f1: 2200, q: 0.8, attack: 0.04 });
    for (let i = 0; i < 6; i++) noise(t + Math.random() * 0.4, 0.02, 0.3, o, { type: "highpass", f0: 2500, attack: 0.001 });
    return 0.7;
  },
  magic(t, { pan = 0, pitch = 1 } = {}) {
    const o = bus(0.3, pan);
    [0, 4, 7, 12].forEach((s, i) => osc("sine", 660 * pitch * 2 ** (s / 12), 660 * pitch * 2 ** (s / 12), t + i * 0.03, 0.18, 0.35, o, 0.004));
    noise(t, 0.25, 0.25, o, { type: "bandpass", f0: 5000, f1: 8000, q: 3 });
    return 0.35;
  },
  missile(t, { pan = 0 } = {}) {
    const o = bus(0.28, pan);
    osc("square", 900, 300, t, 0.12, 0.3, o);
    noise(t, 0.12, 0.3, o, { type: "bandpass", f0: 3000, f1: 1200, q: 2 });
    return 0.15;
  },
  laser(t, { pan = 0 } = {}) {
    const o = bus(0.3, pan);
    osc("sawtooth", 1600, 200, t, 0.18, 0.4, o);
    osc("square", 800, 120, t, 0.16, 0.2, o);
    return 0.2;
  },
  shoot(t, { pan = 0 } = {}) {
    const o = bus(0.45, pan), c = crunch(o, 20);
    noise(t, 0.08, 1, c, { type: "lowpass", f0: 5000, f1: 600, q: 0.8, attack: 0.001 });
    osc("sine", 300, 60, t, 0.07, 0.6, o, 0.001);
    return 0.12;
  },
  poison(t, { pan = 0 } = {}) {
    const o = bus(0.35, pan);
    for (let i = 0; i < 5; i++) osc("sine", rnd(180, 420), rnd(500, 900), t + i * 0.05, 0.08, 0.3, o, 0.01);
    noise(t, 0.3, 0.25, o, { type: "bandpass", f0: 900, f1: 500, q: 4 });
    return 0.4;
  },
  earth(t, { pan = 0 } = {}) {
    const o = bus(0.7, pan), c = crunch(o, 15);
    noise(t, 0.4, 0.9, c, { type: "lowpass", f0: 700, f1: 90, q: 1 });
    osc("sine", 90, 35, t, 0.35, 0.8, o);
    for (let i = 0; i < 6; i++) noise(t + Math.random() * 0.3, 0.03, 0.3, o, { type: "bandpass", f0: 1500, q: 2 });
    return 0.5;
  },
  holy(t, { pan = 0 } = {}) {
    const o = bus(0.38, pan);
    [0, 7, 12, 16, 19].forEach((s, i) => osc("triangle", 523 * 2 ** (s / 12), 523 * 2 ** (s / 12), t + i * 0.02, 0.5, 0.18, o, 0.01));
    noise(t, 0.4, 0.3, o, { type: "highpass", f0: 7000, q: 0.5, attack: 0.05 });
    return 0.6;
  },
  xp(t, { pitch = 1 } = {}) {
    const o = bus(0.22);
    osc("square", 1046 * pitch, 1568 * pitch, t, 0.06, 0.35, o, 0.001);
    return 0.08;
  },
  coin(t) {
    const o = bus(0.25);
    osc("square", 1318, 1318, t, 0.05, 0.3, o, 0.001);
    osc("square", 1976, 1976, t + 0.05, 0.16, 0.3, o, 0.001);
    return 0.25;
  },
  heal(t) {
    const o = bus(0.3);
    [0, 4, 7, 11, 14].forEach((s, i) => osc("sine", 523 * 2 ** (s / 12), 523 * 2 ** (s / 12), t + i * 0.05, 0.3, 0.3, o, 0.01));
    return 0.6;
  },
  levelup(t) {
    const o = bus(0.4);
    [0, 4, 7, 12, 16, 19, 24].forEach((s, i) => {
      osc("triangle", 392 * 2 ** (s / 12), 392 * 2 ** (s / 12), t + i * 0.055, 0.35, 0.4, o, 0.004);
      osc("square", 784 * 2 ** (s / 12), 784 * 2 ** (s / 12), t + i * 0.055, 0.12, 0.08, o, 0.002);
    });
    noise(t + 0.3, 0.5, 0.3, o, { type: "highpass", f0: 6000, q: 0.5, attack: 0.05 });
    return 1;
  },
  card(t) {
    const o = bus(0.25);
    osc("square", 660, 990, t, 0.05, 0.3, o, 0.001);
    return 0.08;
  },
  select(t) {
    const o = bus(0.4);
    osc("square", 523, 523, t, 0.06, 0.3, o, 0.001);
    osc("square", 784, 784, t + 0.06, 0.06, 0.3, o, 0.001);
    osc("square", 1046, 1046, t + 0.12, 0.22, 0.3, o, 0.001);
    return 0.4;
  },
  hurt(t) {
    const o = bus(0.7), c = crunch(o, 30);
    osc("sawtooth", 220, 70, t, 0.22, 0.6, c, 0.001);
    noise(t, 0.15, 0.6, o, { type: "lowpass", f0: 2000, f1: 300 });
    return 0.3;
  },
  warn(t) {
    const o = bus(0.3);
    osc("square", 880, 880, t, 0.07, 0.35, o, 0.001);
    osc("square", 660, 660, t + 0.1, 0.1, 0.35, o, 0.001);
    return 0.25;
  },
  roar(t) {
    const o = bus(0.9), c = crunch(o, 40);
    const s = ac.createOscillator(), g = ac.createGain(), lfo = ac.createOscillator(), lg = ac.createGain();
    s.type = "sawtooth";
    s.frequency.setValueAtTime(90, t);
    s.frequency.exponentialRampToValueAtTime(48, t + 1.3);
    lfo.frequency.value = 18;
    lg.gain.value = 14;
    lfo.connect(lg).connect(s.frequency);
    env(g, t, 0.08, 0.7, 1.3);
    s.connect(g).connect(c);
    s.start(t);
    lfo.start(t);
    s.stop(t + 1.5);
    lfo.stop(t + 1.5);
    noise(t, 1.2, 0.6, o, { type: "lowpass", f0: 900, f1: 200, q: 3, attack: 0.08 });
    return 1.5;
  },
  portal(t) {
    const o = bus(0.3);
    noise(t, 0.6, 0.5, o, { type: "bandpass", f0: 400, f1: 2400, q: 6, attack: 0.15 });
    osc("sine", 200, 600, t, 0.5, 0.25, o, 0.1);
    return 0.7;
  },
  spawn(t) {
    const o = bus(0.25);
    noise(t, 0.3, 0.5, o, { type: "bandpass", f0: 2000, f1: 300, q: 4, attack: 0.05 });
    return 0.35;
  },
  shield(t) {
    const o = bus(0.5);
    osc("triangle", 1200, 1150, t, 0.4, 0.4, o, 0.001);
    osc("sine", 300, 280, t, 0.4, 0.4, o, 0.01);
    noise(t, 0.05, 0.6, o, { type: "highpass", f0: 4000 });
    return 0.45;
  },
  vortex(t) {
    const o = bus(0.6);
    const s = ac.createOscillator(), g = ac.createGain(), f = ac.createBiquadFilter();
    s.type = "sawtooth";
    s.frequency.setValueAtTime(220, t);
    s.frequency.exponentialRampToValueAtTime(40, t + 1.2);
    f.type = "lowpass";
    f.frequency.setValueAtTime(1600, t);
    f.frequency.exponentialRampToValueAtTime(150, t + 1.2);
    f.Q.value = 9;
    env(g, t, 0.1, 0.5, 1.2);
    s.connect(f).connect(g).connect(o);
    s.start(t);
    s.stop(t + 1.4);
    return 1.4;
  },
  rush(t) {
    const o = bus(0.7);
    noise(t, 0.45, 0.7, o, { type: "bandpass", f0: 300, f1: 6000, q: 2, attack: 0.3 });
    osc("sawtooth", 110, 880, t, 0.45, 0.25, o, 0.3);
    return 0.8;
  },
  whoosh(t, { pan = 0 } = {}) {
    const o = bus(0.4, pan);
    noise(t, 0.25, 0.6, o, { type: "bandpass", f0: 600, f1: 2500, q: 1.5, attack: 0.08 });
    return 0.3;
  },
  jump(t) {
    const o = bus(0.25);
    osc("square", 300, 600, t, 0.08, 0.2, o, 0.002);
    noise(t, 0.08, 0.2, o, { type: "highpass", f0: 3000 });
    return 0.1;
  },
  land(t) {
    const o = bus(0.4);
    osc("sine", 140, 50, t, 0.1, 0.6, o, 0.001);
    noise(t, 0.12, 0.3, o, { type: "lowpass", f0: 900, f1: 200 });
    return 0.15;
  },
  combo(t, { pitch = 1 } = {}) {
    const o = bus(0.35);
    [0, 7, 12].forEach((s, i) => osc("square", 523 * pitch * 2 ** (s / 12), 523 * pitch * 2 ** (s / 12), t + i * 0.045, 0.12, 0.25, o, 0.001));
    return 0.3;
  },
  ui(t) {
    const o = bus(0.18);
    osc("square", 1200, 1200, t, 0.02, 0.25, o, 0.001);
    return 0.04;
  },
  chest(t) {
    const o = bus(0.4);
    noise(t, 0.12, 0.5, o, { type: "bandpass", f0: 900, q: 3 });
    [0, 4, 7, 12, 16].forEach((s, i) => osc("triangle", 784 * 2 ** (s / 12), 784 * 2 ** (s / 12), t + 0.15 + i * 0.05, 0.3, 0.3, o, 0.004));
    return 0.6;
  },
  stage(t) {
    const o = bus(0.45);
    [0, 3, 7, 10, 12, 15].forEach((s, i) => osc("sawtooth", 220 * 2 ** (s / 12), 220 * 2 ** (s / 12), t + i * 0.07, 0.4, 0.18, o, 0.01));
    return 0.9;
  },
  victory(t) {
    const o = bus(0.45);
    const seq = [0, 4, 7, 12, 7, 12, 16, 19, 24];
    seq.forEach((s, i) => osc("square", 392 * 2 ** (s / 12), 392 * 2 ** (s / 12), t + i * 0.11, 0.25, 0.22, o, 0.004));
    osc("triangle", 196, 196, t + 0.99, 1.2, 0.4, o, 0.02);
    return 2.2;
  },
  defeat(t) {
    const o = bus(0.45);
    [12, 10, 7, 3, 0].forEach((s, i) => osc("triangle", 220 * 2 ** (s / 12), 220 * 2 ** (s / 12), t + i * 0.16, 0.4, 0.3, o, 0.01));
    return 1.4;
  },
};

// ---- recorded samples
const samples = {}; // name -> { voices: [{ buf, offset, gain }], bag: [], last, dur }
let samplesAsked = false;

/** Where a decoded sound really starts: encoders put silence in front, and a hit must land on its frame. */
function onsetOf(buf) {
  const d = buf.getChannelData(0);
  let peak = 0;
  for (let i = 0; i < d.length; i++) peak = Math.max(peak, Math.abs(d[i]));
  const limit = peak * 0.02;
  for (let i = 0; i < d.length; i++) if (Math.abs(d[i]) > limit) return i / buf.sampleRate;
  return 0;
}
function loadSamples() {
  if (samplesAsked) return;
  samplesAsked = true;
  const base = import.meta.env?.BASE_URL ?? "./";
  const queue = Object.entries(SFX_SAMPLES).flatMap(([name, s]) => s.files.map((v) => ({ name, ...v })));
  const worker = async () => {
    for (let job = queue.shift(); job; job = queue.shift()) {
      try {
        const res = await fetch(`${base}audio/sfx/${job.file}`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const buf = await ac.decodeAudioData(await res.arrayBuffer());
        const s = (samples[job.name] ??= { voices: [], bag: [], last: -1, dur: 0 });
        s.voices.push({ buf, offset: onsetOf(buf), gain: job.gain });
        s.bag.length = 0;
        s.dur = Math.max(s.dur, buf.duration);
      } catch (e) {
        console.warn("sample", job.file, e); // this one stays on the synth voice
      }
    }
  };
  for (let i = 0; i < 4; i++) worker();
}
/** Variants come from a shuffle bag, never the same one twice running. */
function nextVoice(s) {
  if (!s.bag.length) {
    s.bag = s.voices.map((_, i) => i);
    for (let i = s.bag.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [s.bag[i], s.bag[j]] = [s.bag[j], s.bag[i]];
    }
    if (s.bag.length > 1 && s.bag[s.bag.length - 1] === s.last) s.bag.reverse();
  }
  s.last = s.bag.pop();
  return s.voices[s.last];
}
function playVoice(v, t, { w = 0.5, pan = 0, pitch = 1, gainK = 1, jitter = 0.025 } = {}) {
  // a heavier blow is a little louder and lower; rapid bursts get subtle pitch/pan spread to prevent ear fatigue
  const src = ac.createBufferSource();
  src.buffer = v.buf;
  src.playbackRate.value = Math.max(0.4, Math.min(2.4, pitch * (1.08 - w * 0.16) * rnd(1 - jitter, 1 + jitter)));
  const p = pan + (jitter > 0.03 ? rnd(-0.14, 0.14) : 0);
  src.connect(bus(v.gain * (0.8 + w * 0.4) * gainK, p));
  src.start(t, v.offset);
}

/** Play a named sound now (or `delay` seconds from now). */
export function sfx(name, opts = {}, delaySec = 0) {
  if (!ac || ac.state !== "running") return;
  const f = SOUNDS[name], s = samples[name];
  if (!f && !s) return;
  const gainK = gate(name, s ? s.dur : 0.4);
  if (!gainK) return;
  try {
    const t = ac.currentTime + 0.002 + delaySec;
    if (s) playVoice(nextVoice(s), t, { ...opts, gainK, jitter: gainK < 0.85 ? 0.048 : 0.025 });
    else f(t, opts);
  } catch (e) {
    console.warn("sfx", name, e);
  }
}

/** For tools/audition.html and tools/sfx-measure.mjs: both sources through the game's own chain, and a level meter. */
export const audioLab = {
  context: () => ac,
  activeVoices: () => activeVoices,
  mood: () => mood,
  synth(name, opts = {}) {
    SOUNDS[name]?.(ac.currentTime + 0.002, opts);
  },
  decode: (bytes) => ac.decodeAudioData(bytes),
  sample(buf, gain, opts = {}) {
    playVoice({ buf, offset: onsetOf(buf), gain }, ac.currentTime + 0.002, opts);
  },
  sampleNames: () => Object.keys(samples),
  /** A meter on the effects bus, before the compressor, so levels stay linear and comparable; or on the final output. */
  meter(output = false) {
    const a = ac.createAnalyser();
    a.fftSize = 32768;
    (output ? master : sfxBus).connect(a);
    return a;
  },
};

// ---- music: step sequencer with A/B phrase evolution, bar fills and intensity-driven counter-melody
const NOTE = (n) => 440 * 2 ** ((n - 69) / 12);
const SONGS = {
  ember: {
    bpm: 126, root: 38, scale: [0, 2, 3, 5, 7, 8, 10],
    bass: [0, 0, -1, 0, 0, -1, 3, -1, 0, 0, -1, 0, 5, -1, 4, -1],
    prog: [0, 5, 3, 4], progB: [0, 2, 5, 4],
    arp: [0, 2, 4, 7, 4, 2, 0, 2], arpB: [4, 7, 9, 7, 4, 2, 4, 7],
    melody: [7, -1, 9, 7, 5, -1, 4, 2],
    lead: "square", kick: "x...x...x...x..x", snare: "....x.......x...", hat: "..x...x...x...xx", pad: 0.05, flavor: "ember",
  },
  frost: {
    bpm: 112, root: 45, scale: [0, 2, 3, 5, 7, 9, 10],
    bass: [0, -1, -1, 0, -1, -1, 4, -1, 0, -1, -1, 0, 3, -1, -1, -1],
    prog: [0, 3, 5, 4], progB: [5, 3, 2, 4],
    arp: [0, 4, 7, 9, 11, 9, 7, 4], arpB: [7, 9, 11, 14, 11, 9, 7, 4],
    melody: [11, -1, 9, -1, 7, 9, 4, -1],
    lead: "triangle", kick: "x.......x.....x.", snare: "....x.......x...", hat: "x.x.x.x.x.x.x.x.", pad: 0.065, flavor: "frost",
  },
  void: {
    bpm: 134, root: 40, scale: [0, 1, 3, 5, 7, 8, 10],
    bass: [0, 0, 7, 0, 0, 7, 0, 5, 0, 0, 7, 0, 3, 3, 5, 4],
    prog: [0, 1, 5, 4], progB: [0, 5, 3, 1],
    arp: [0, 7, 3, 7, 10, 7, 3, 7], arpB: [7, 10, 12, 10, 7, 5, 3, 7],
    melody: [10, 7, -1, 8, 7, -1, 5, 3],
    lead: "sawtooth", kick: "x...x...x...x...", snare: "....x.......x..x", hat: "xxx.xxx.xxx.xxxx", pad: 0.05, flavor: "void",
  },
  boss: {
    bpm: 150, root: 38, scale: [0, 1, 3, 5, 7, 8, 11],
    bass: [0, 0, 0, 0, 1, 1, 0, 0, 0, 0, 0, 0, 5, 5, 4, 4],
    prog: [0, 0, 5, 6], progB: [0, 1, 5, 4],
    arp: [0, 4, 7, 4, 0, 4, 7, 11], arpB: [4, 7, 11, 12, 11, 7, 4, 7],
    melody: [11, -1, 11, 8, 7, -1, 5, 4],
    lead: "square", kick: "x.x.x...x.x.x.x.", snare: "....x.......x.xx", hat: "xxxxxxxxxxxxxxxx", pad: 0.04, flavor: "boss",
  },
  title: {
    bpm: 96, root: 45, scale: [0, 2, 3, 5, 7, 8, 10],
    bass: [0, -1, -1, -1, -1, -1, -1, -1, 5, -1, -1, -1, 3, -1, -1, -1],
    prog: [0, 5, 3, 4], progB: [0, 3, 5, 4],
    arp: [0, 2, 4, 7, 9, 7, 4, 2], arpB: [4, 7, 9, 11, 9, 7, 4, 2],
    melody: null,
    lead: "triangle", kick: "x...............", snare: "................", hat: "....x.......x...", pad: 0.075, flavor: "frost",
  },
};
let song = null, nextStep = 0, step = 0, timer = 0, songGain = null, intensity = 1;
function deg(s, d, oct = 0) {
  const L = s.scale.length, o = Math.floor(d / L), i = ((d % L) + L) % L;
  return s.root + s.scale[i] + 12 * (o + oct);
}
function schedule() {
  if (!ac || !song) return;
  const s = SONGS[song], spb = 60 / s.bpm / 4;
  while (nextStep < ac.currentTime + 0.14) {
    const t = nextStep, i = step % 16, bar = Math.floor(step / 16);
    const secB = (bar >> 2) % 2 === 1; // 4-bar A section -> 4-bar B section
    const fillBar = bar % 4 === 3 && song !== "title";
    const prog = secB && s.progB ? s.progB : s.prog;
    const arpPat = secB && s.arpB ? s.arpB : s.arp;
    const chord = prog[bar % prog.length];
    const out = songGain;

    if (s.kick[i] === "x" || (fillBar && i === 14 && intensity > 0.6)) {
      osc("sine", 150, 42, t, 0.22, 0.82, out, 0.001);
      noise(t, 0.015, 0.22, out, { type: "highpass", f0: 3000, attack: 0.001 });
    }
    const snareFill = fillBar && (i === 13 || i === 15) && intensity > 0.55;
    if (s.snare[i] === "x" || snareFill) {
      noise(t, snareFill ? 0.09 : 0.14, snareFill ? 0.3 : 0.4, out, { type: "bandpass", f0: snareFill ? 2400 : 1900, q: 0.8, attack: 0.001 });
      osc("triangle", snareFill ? 240 : 210, 160, t, 0.07, snareFill ? 0.2 : 0.28, out, 0.001);
    }
    if (s.hat[i] === "x" && intensity > 0.3) noise(t, i % 4 === 2 ? 0.07 : 0.025, 0.13, out, { type: "highpass", f0: 8000, attack: 0.001 });
    const b = s.bass[i];
    if (b >= 0) {
      const f = NOTE(deg(s, b + chord, -1));
      const o = ac.createOscillator(), g = ac.createGain(), fl = ac.createBiquadFilter();
      o.type = "sawtooth";
      o.frequency.value = f;
      fl.type = "lowpass";
      fl.frequency.setValueAtTime(secB ? 1050 : 880, t);
      fl.frequency.exponentialRampToValueAtTime(180, t + spb * 1.8);
      fl.Q.value = s.flavor === "ember" ? 5 : 4;
      env(g, t, 0.004, 0.4, spb * 1.8);
      o.connect(fl).connect(g).connect(out);
      o.start(t);
      o.stop(t + spb * 2);
    }
    if (i % 2 === 0 && intensity > 0.48) {
      const a = arpPat[(i / 2) % arpPat.length];
      const f = NOTE(deg(s, a + chord, 1));
      const o = ac.createOscillator(), g = ac.createGain(), fl = ac.createBiquadFilter();
      o.type = s.lead;
      o.frequency.value = f;
      fl.type = "lowpass";
      fl.frequency.value = s.lead === "sawtooth" ? 2300 : 3000;
      env(g, t, 0.003, 0.085, spb * 1.6);
      o.connect(fl).connect(g);
      if (s.flavor === "void" && ac.createStereoPanner) {
        const pan = ac.createStereoPanner();
        pan.pan.value = Math.sin(step * 0.5) * 0.38;
        g.connect(pan).connect(out);
      } else g.connect(out);
      g.connect(delay);
      o.start(t);
      o.stop(t + spb * 2);
    }
    // Intensity-driven counter-melody in B sections or boss/high-density fights
    if (s.melody && i % 2 === 0 && (secB || intensity > 0.72)) {
      const m = s.melody[(i / 2) % s.melody.length];
      if (m >= 0) {
        const f = NOTE(deg(s, m + chord, 1));
        const o = ac.createOscillator(), g = ac.createGain();
        o.type = s.flavor === "frost" ? "sine" : "triangle";
        o.frequency.value = f;
        env(g, t, 0.008, s.flavor === "boss" ? 0.085 : 0.065, spb * 2.4);
        o.connect(g).connect(out);
        g.connect(delay);
        o.start(t);
        o.stop(t + spb * 2.6);
      }
    }
    // Scene signature shimmer: crystalline bell chime on bar starts in Frozen Ruins / title
    if (i === 0 && s.flavor === "frost") {
      const bf = NOTE(deg(s, chord + (secB ? 7 : 4), 2));
      osc("sine", bf, bf, t, spb * 5, 0.045, delay, 0.01);
    }
    if (i === 0) {
      // a soft pad on each bar
      for (const d of [0, 2, 4]) {
        const o = ac.createOscillator(), g = ac.createGain(), fl = ac.createBiquadFilter();
        o.type = "sawtooth";
        o.frequency.value = NOTE(deg(s, d + chord, 0));
        o.detune.value = rnd(-8, 8);
        fl.type = "lowpass";
        fl.frequency.value = secB ? 820 : 680;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(s.pad, t + spb * 4);
        g.gain.linearRampToValueAtTime(0.0001, t + spb * 16);
        o.connect(fl).connect(g).connect(out);
        o.start(t);
        o.stop(t + spb * 16 + 0.05);
      }
    }
    nextStep += spb;
    step++;
  }
}
export function playMusic(name) {
  if (!ac || song === name) return;
  stopMusic(0.6);
  song = name;
  songGain = ac.createGain();
  songGain.gain.setValueAtTime(0.0001, ac.currentTime);
  songGain.gain.linearRampToValueAtTime(0.5, ac.currentTime + 1.2);
  songGain.connect(musicDuck);
  step = 0;
  nextStep = ac.currentTime + 0.1;
  clearInterval(timer);
  timer = setInterval(schedule, 25);
}
export function stopMusic(fade = 0.5) {
  if (!ac || !songGain) return;
  const g = songGain;
  g.gain.cancelScheduledValues(ac.currentTime);
  g.gain.setValueAtTime(g.gain.value, ac.currentTime);
  g.gain.linearRampToValueAtTime(0.0001, ac.currentTime + fade);
  setTimeout(() => g.disconnect(), fade * 1000 + 300);
  song = null;
  clearInterval(timer);
}
export function musicIntensity(v) {
  intensity = v;
}

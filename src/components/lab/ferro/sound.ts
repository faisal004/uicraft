let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let bus: GainNode | null = null;
let noise: AudioBuffer | null = null;
let muted = false;
const listeners = new Set<(m: boolean) => void>();

export function audio() {
  if (typeof window === "undefined") return null;
  if (!ctx) {
    ctx = new AudioContext({ latencyHint: "interactive" });
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16; comp.ratio.value = 4;
    master = ctx.createGain(); master.gain.value = muted ? 0 : 0.8;
    bus = ctx.createGain();
    bus.connect(comp); comp.connect(master); master.connect(ctx.destination);
    const len = ctx.sampleRate * 2;
    noise = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  }
  if (ctx.state !== "running") ctx.resume();
  return ctx;
}
export const output = () => bus;
export const isMuted = () => muted;
export function setMuted(m: boolean) {
  muted = m;
  if (ctx && master) master.gain.setTargetAtTime(m ? 0 : 0.8, ctx.currentTime, 0.02);
  listeners.forEach((f) => f(m));
}
export function onMuted(f: (m: boolean) => void) {
  listeners.add(f);
  return () => { listeners.delete(f); };
}
const live = () => !!ctx && ctx.state === "running" && !muted;

function voice(pan: number) {
  const g = ctx!.createGain(), p = ctx!.createStereoPanner();
  p.pan.value = Math.max(-1, Math.min(1, pan));
  g.connect(p); p.connect(bus!);
  return g;
}
function env(g: AudioParam, t: number, a: number, peak: number, d: number) {
  g.setValueAtTime(0.0001, t);
  g.exponentialRampToValueAtTime(Math.max(peak, 0.0002), t + a);
  g.exponentialRampToValueAtTime(0.0001, t + a + d);
}

export function bubble(f: number, dur: number, amp: number, pan = 0, delay = 0) {
  if (!live()) return;
  const t = ctx!.currentTime + delay, o = ctx!.createOscillator(), v = voice(pan);
  o.frequency.setValueAtTime(f, t);
  o.frequency.exponentialRampToValueAtTime(f * (1.5 + Math.random() * 0.5), t + dur);
  o.connect(v); env(v.gain, t, 0.002, amp, dur);
  o.start(t); o.stop(t + dur + 0.05);
}
export function grain(f: number, q: number, dur: number, amp: number, pan = 0, delay = 0) {
  if (!live()) return;
  const t = ctx!.currentTime + delay, n = ctx!.createBufferSource(), bp = ctx!.createBiquadFilter(), v = voice(pan);
  n.buffer = noise; bp.type = "bandpass"; bp.frequency.value = f; bp.Q.value = q;
  n.connect(bp); bp.connect(v); env(v.gain, t, 0.0015, amp, dur);
  n.start(t, Math.random() * 1.8); n.stop(t + dur + 0.05);
}
export function thud(f0: number, f1: number, dur: number, amp: number, pan = 0) {
  if (!live()) return;
  const t = ctx!.currentTime, o = ctx!.createOscillator(), v = voice(pan);
  o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  o.connect(v); env(v.gain, t, 0.003, amp, dur);
  o.start(t); o.stop(t + dur + 0.05);
}
export function chord(freqs: number[], dur: number, amp: number) {
  if (!live()) return;
  const t = ctx!.currentTime;
  freqs.forEach((f, i) => {
    const o = ctx!.createOscillator(), v = voice((i % 2 ? 1 : -1) * 0.3);
    o.frequency.value = f; o.connect(v);
    v.gain.setValueAtTime(0.0001, t + i * 0.03);
    v.gain.exponentialRampToValueAtTime(amp, t + i * 0.03 + 0.05);
    v.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.03 + dur);
    o.start(t + i * 0.03); o.stop(t + i * 0.03 + dur + 0.05);
  });
}
export const gulp = (pan = 0) => bubble(130, 0.22, 0.16, pan);
export const plip = (pan = 0) => bubble(620 + Math.random() * 400, 0.06, 0.05, pan);

export type Drone = { set: (level: number, freq?: number) => void; stop: () => void };
export function hum(): Drone {
  let nodes: { g: GainNode; f: BiquadFilterNode; o: OscillatorNode[] } | null = null;
  const make = () => {
    if (nodes || !ctx || !bus) return nodes;
    const f = ctx.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 500;
    const g = ctx.createGain(); g.gain.value = 0;
    f.connect(g); g.connect(bus);
    const o = [1, 1.5, 2, 3].map((m, i) => {
      const osc = ctx!.createOscillator(); osc.frequency.value = 80 * m;
      const og = ctx!.createGain(); og.gain.value = [0.5, 0.3, 0.18, 0.06][i];
      osc.connect(og); og.connect(f); osc.start();
      return osc;
    });
    nodes = { g, f, o };
    return nodes;
  };
  return {
    set(level, freq) {
      const n = make();
      if (!n || !ctx) return;
      n.g.gain.setTargetAtTime(Math.max(level, 0), ctx.currentTime, 0.06);
      if (freq) n.o.forEach((o, i) => o.frequency.setTargetAtTime(freq * [1, 1.5, 2, 3][i], ctx!.currentTime, 0.05));
    },
    stop() { nodes?.o.forEach((o) => o.stop()); nodes?.g.disconnect(); nodes = null; },
  };
}
export function bed(): Drone {
  let nodes: { g: GainNode; f: BiquadFilterNode; s: AudioBufferSourceNode } | null = null;
  const make = () => {
    if (nodes || !ctx || !bus || !noise) return nodes;
    const s = ctx.createBufferSource(); s.buffer = noise; s.loop = true;
    const f = ctx.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 300; f.Q.value = 0.8;
    const g = ctx.createGain(); g.gain.value = 0;
    s.connect(f); f.connect(g); g.connect(bus); s.start();
    nodes = { g, f, s };
    return nodes;
  };
  return {
    set(level, freq) {
      const n = make();
      if (!n || !ctx) return;
      n.g.gain.setTargetAtTime(Math.max(level, 0), ctx.currentTime, 0.04);
      if (freq) n.f.frequency.setTargetAtTime(freq, ctx.currentTime, 0.05);
    },
    stop() { nodes?.s.stop(); nodes?.g.disconnect(); nodes = null; },
  };
}
export function bubbler() {
  let debt = 0;
  return (dt: number, rate: number, lo: number, hi: number, amp: number, pan = 0) => {
    debt += rate * dt;
    while (debt > 1) { debt -= 1; bubble(lo + Math.random() * (hi - lo), 0.03 + Math.random() * 0.06, amp, pan); }
  };
}
export function crackler() {
  let debt = 0;
  return (dt: number, rate: number, amp: number, pan = 0) => {
    debt += rate * dt;
    while (debt > 1) { debt -= 1; grain(3000 + Math.random() * 5500, 8 + Math.random() * 6, 0.004 + Math.random() * 0.008, amp * (0.5 + Math.random()), pan); }
  };
}

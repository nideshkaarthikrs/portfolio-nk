import type { Creature } from "../sea/hit";

/**
 * A drum kit written down as numbers: what each drum is made of, and who in
 * the reef plays it. `strike` turns a drum into sound, so there are no files
 * to load.
 */

type Envelope = { at?: number; attack?: number; decay: number; gain: number };
type Layer = Envelope &
  (
    | { type: "tone"; wave?: OscillatorType; from: number; to: number; drop: number }
    | { type: "noise"; filter: BiquadFilterType; freq: number; q?: number }
    /** Clashing square waves: what makes a cymbal sound like metal. */
    | { type: "metal"; base: number; freq: number }
  );

const KICK: Layer[] = [
  { type: "tone", from: 165, to: 48, drop: 0.07, decay: 0.6, gain: 0.95 },
  // Phone speakers can't reach the low note: this is the part they play.
  { type: "tone", wave: "triangle", from: 420, to: 120, drop: 0.05, decay: 0.14, gain: 0.3 },
  { type: "noise", filter: "lowpass", freq: 2600, decay: 0.018, gain: 0.5 },
];
const SNARE: Layer[] = [
  { type: "tone", wave: "triangle", from: 260, to: 182, drop: 0.04, decay: 0.22, gain: 0.55 },
  { type: "noise", filter: "highpass", freq: 1500, decay: 0.34, gain: 0.6 },
  { type: "noise", filter: "bandpass", freq: 4200, q: 0.8, decay: 0.12, gain: 0.4 },
];
const TOM: Layer[] = [
  { type: "tone", from: 200, to: 120, drop: 0.09, decay: 0.85, gain: 0.85 },
  { type: "tone", from: 300, to: 190, drop: 0.06, decay: 0.16, gain: 0.2 },
  { type: "noise", filter: "bandpass", freq: 1500, q: 0.7, decay: 0.035, gain: 0.35 },
];

export const DRUMS = {
  kick: KICK,
  snare: SNARE,
  tom: TOM,
  hat: [
    { type: "metal", base: 330, freq: 7600, decay: 0.11, gain: 0.5 },
    { type: "noise", filter: "highpass", freq: 8200, decay: 0.08, gain: 0.55 },
  ],
  openhat: [
    { type: "metal", base: 330, freq: 7200, decay: 0.7, gain: 0.42 },
    { type: "noise", filter: "highpass", freq: 8000, decay: 0.6, gain: 0.34 },
  ],
  crash: [
    { type: "noise", filter: "highpass", freq: 3600, decay: 2.7, gain: 0.45 },
    { type: "metal", base: 245, freq: 4800, decay: 2.3, gain: 0.22 },
    { type: "noise", filter: "bandpass", freq: 2400, q: 0.6, decay: 0.3, gain: 0.3 },
  ],
  ride: [
    { type: "metal", base: 410, freq: 5200, decay: 2.8, gain: 0.34 },
    { type: "tone", wave: "triangle", from: 2950, to: 2950, drop: 0.01, decay: 0.8, gain: 0.16 },
    { type: "noise", filter: "highpass", freq: 7000, decay: 1.2, gain: 0.16 },
  ],
  rim: [
    { type: "tone", wave: "triangle", from: 1720, to: 1660, drop: 0.01, decay: 0.08, gain: 0.75 },
    { type: "tone", wave: "triangle", from: 520, to: 480, drop: 0.01, decay: 0.035, gain: 0.45 },
    { type: "noise", filter: "bandpass", freq: 3000, q: 1.5, decay: 0.012, gain: 0.5 },
  ],
  // There and back, like a wrist.
  shaker: [
    { type: "noise", filter: "bandpass", freq: 6200, q: 1.1, attack: 0.035, decay: 0.06, gain: 0.5 },
    { type: "noise", filter: "bandpass", freq: 7200, q: 1.1, at: 0.11, attack: 0.015, decay: 0.09, gain: 0.7 },
  ],
} satisfies Record<string, Layer[]>;

export type Drum = keyof typeof DRUMS;

/** Who plays what. `tune` raises or lowers it: no two animals sound the same. */
export const KIT: Record<Creature, { drum: Drum; tune: number }> = {
  shark: { drum: "kick", tune: 0.9 },
  ray: { drum: "kick", tune: 1.06 },
  turtle: { drum: "kick", tune: 1 },
  crab: { drum: "snare", tune: 1.18 },
  puffer: { drum: "snare", tune: 0.92 },
  dolphin: { drum: "tom", tune: 0.66 },
  octopus: { drum: "tom", tune: 0.84 },
  parrot: { drum: "tom", tune: 1.1 },
  angel: { drum: "tom", tune: 1.45 },
  tang: { drum: "hat", tune: 0.9 },
  yellowtang: { drum: "hat", tune: 1 },
  clown: { drum: "hat", tune: 1.1 },
  anthias: { drum: "hat", tune: 1.2 },
  butterfly: { drum: "openhat", tune: 1 },
  jelly: { drum: "ride", tune: 1 },
  lion: { drum: "crash", tune: 1 },
  clam: { drum: "rim", tune: 0.72 },
  starfish: { drum: "rim", tune: 1 },
  seahorse: { drum: "shaker", tune: 1 },
  eels: { drum: "shaker", tune: 0.8 },
};

const ends = (l: Layer) => (l.at ?? 0) + (l.attack ?? 0) + l.decay;

/** How long a drum takes to die away, in seconds. */
export const lasts = (drum: Drum) => Math.max(...DRUMS[drum].map(ends));

const CLASH = [1, 1.342, 1.2312, 1.6532, 1.9523, 2.1523];

/** A second of hiss, made once and played from a new place each time. */
export function hiss(ctx: BaseAudioContext) {
  const buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return buffer;
}

/** Play one drum into `out`, starting at `when`. */
export function strike(ctx: BaseAudioContext, out: AudioNode, noise: AudioBuffer, drum: Drum, when: number, tune = 1, force = 1) {
  for (const l of DRUMS[drum] as Layer[]) {
    const at = when + (l.at ?? 0), peak = at + (l.attack ?? 0.001), end = when + ends(l) + 0.02;
    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0.0001, at);
    amp.gain.linearRampToValueAtTime(l.gain * force, peak);
    amp.gain.exponentialRampToValueAtTime(0.0001, end);
    amp.connect(out);
    const through = (type: BiquadFilterType, freq: number, q = 0.7) => {
      const f = ctx.createBiquadFilter();
      f.type = type;
      f.frequency.value = Math.min(freq * tune, ctx.sampleRate * 0.45);
      f.Q.value = q;
      f.connect(amp);
      return f;
    };
    if (l.type === "noise") {
      const src = ctx.createBufferSource();
      src.buffer = noise;
      src.loop = true;
      src.connect(through(l.filter, l.freq, l.q));
      src.start(at, Math.random());
      src.stop(end);
      continue;
    }
    const osc = (type: OscillatorType, freq: number, to: AudioNode) => {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.setValueAtTime(freq * tune, at);
      o.connect(to);
      o.start(at);
      o.stop(end);
      return o;
    };
    if (l.type === "tone") osc(l.wave ?? "sine", l.from, amp).frequency.exponentialRampToValueAtTime(l.to * tune, at + l.drop);
    else {
      const high = through("highpass", l.freq);
      const each = ctx.createGain();
      each.gain.value = 1 / 3;
      each.connect(high);
      for (const ratio of CLASH) osc("square", l.base * ratio, each);
    }
  }
}

/**
 * SALARYMAN sound effects, synthesised with Web Audio (no files to download). Lives only inside the sim.
 * The audio context starts on the first tap or key, as phones require. Mute comes from the sim menu.
 */
let ctx: AudioContext | null = null;
let muted = false;
let master: GainNode | null = null;

/** The sound mixer (SETTINGS > SOUND): every channel 0 to 1. Each audio module reads its own channel. */
export const mix = { master: 0.8, music: 0.8, ambience: 0.8, voices: 0.9, effects: 0.8 };
export function setMix(next: Partial<typeof mix>) {
  Object.assign(mix, next);
  if (ctx && master) master.gain.setTargetAtTime(0.6 * mix.master, ctx.currentTime, 0.05);
}

/**
 * Phones (Safari above all) only let sound start inside a tap or key press. Every tap resumes the context and plays one
 * silent sample, so the sound that the game schedules later from timers is heard (user, Dec 17: "no sound at all").
 */
function unlock() {
  if (muted) return;
  const c = audio(true);
  if (!c) return;
  if (c.state !== "running") void c.resume();
  try { const b = c.createBuffer(1, 1, 22050); const s = c.createBufferSource(); s.buffer = b; s.connect(c.destination); s.start(0); } catch { /* ignore */ }
}
if (typeof window !== "undefined") {
  // play through the phone's silent switch, like a game, not a ringtone
  try { const as = (navigator as Navigator & { audioSession?: { type: string } }).audioSession; if (as) as.type = "playback"; } catch { /* ignore */ }
  for (const ev of ["pointerdown", "touchend", "keydown", "click"]) window.addEventListener(ev, unlock, { capture: true, passive: true });
  document.addEventListener("visibilitychange", () => { if (!document.hidden && ctx && !muted) void ctx.resume(); });
}

function audio(gesture = false): AudioContext | null {
  if (muted || typeof window === "undefined") return null;
  const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  // browsers refuse to start sound before the player has clicked, tapped or pressed a key: wait for that instead of
  // creating a context that only logs a warning
  const act = (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation;
  if (!ctx && !gesture && act && !act.hasBeenActive) return null;
  if (!ctx) {
    ctx = new Ctor();
    master = ctx.createGain();
    master.gain.value = 0.6 * mix.master;
    master.connect(ctx.destination);
    master.connect(roomIn(ctx));
  }
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}

function tone(freq: number, dur: number, type: OscillatorType, vol: number, slideTo?: number, delay = 0) {
  const c = audio();
  if (!c || !master) return;
  const t = c.currentTime + delay;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol * mix.effects), t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(master);
  o.start(t);
  o.stop(t + dur + 0.02);
}

function noise(dur: number, vol: number, lowpass: number) {
  const c = audio();
  if (!c || !master) return;
  const len = Math.floor(c.sampleRate * dur);
  const buf = c.createBuffer(1, len, c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = c.createBufferSource();
  src.buffer = buf;
  const f = c.createBiquadFilter();
  f.type = "lowpass";
  f.frequency.value = lowpass;
  const g = c.createGain();
  g.gain.value = vol * mix.effects;
  src.connect(f).connect(g).connect(master);
  src.start();
}

export const sfx = {
  setMuted(value: boolean) { muted = value; },
  /** Wake the audio context from a user gesture. */
  unlock() { audio(); },
  /** A footstep; the sound follows the ground: tile clicks, carpet thuds, metal rings. */
  step(surface: "tile" | "carpet" | "metal" = "tile") {
    // quiet by design: marble and tile give a faint dry tick, carpet a soft pad, metal a light ring
    const j = Math.random();
    if (surface === "carpet") noise(0.04, 0.003, 600 + j * 200);
    else if (surface === "metal") noise(0.04, 0.005, 2800 + j * 600);
    else noise(0.025, 0.004, 1800 + j * 700);
  },
  /** Three knuckle raps on wood. */
  knock() { for (let i = 0; i < 3; i++) { tone(150, 0.05, "triangle", 0.12, 90, i * 0.17); } },
  click() { tone(660, 0.05, "square", 0.08); },
  /** One letter of speech: a tiny blip whose pitch follows the speaker. */
  blip(pitch = 1) { tone((300 + Math.random() * 90) * pitch, 0.04, "square", 0.045); },
  coin() { tone(988, 0.07, "square", 0.08); tone(1319, 0.14, "square", 0.08, undefined, 0.07); },
  lift() { tone(880, 0.35, "sine", 0.12); tone(660, 0.5, "sine", 0.1, undefined, 0.3); },
  /** A door sliding open. */
  door() { noise(0.2, 0.09, 900); tone(420, 0.14, "sine", 0.05, 560); },
  /** A blow: a dull slap of paper and a body thud. */
  hit() { noise(0.09, 0.3, 2400); tone(90, 0.22, "sine", 0.22, 50, 0.02); noise(0.18, 0.12, 400); },
  gun(volume = 1) { noise(0.05, 0.55 * volume, 6000); noise(0.28, 0.3 * volume, 900); tone(120, 0.18, "square", 0.16 * volume, 38); },
  deny() { tone(180, 0.16, "sawtooth", 0.09, 110); },
  collapse() { tone(220, 0.7, "sawtooth", 0.14, 45); noise(0.5, 0.25, 300); },
  rest() { tone(523, 0.4, "sine", 0.08); tone(659, 0.4, "sine", 0.08, undefined, 0.15); tone(784, 0.6, "sine", 0.08, undefined, 0.3); },
  /** SHADOW COURT: the judge gathering itself out of the dark, thinking, and the one stroke that ends it. */
  judgeRise() { tone(55, 2.4, "sine", 0.16, 110); tone(82.5, 2.4, "sine", 0.08, 220, 0.2); tone(660, 1.4, "sine", 0.03, 1320, 0.9); },
  judgeThink(i = 0) { tone(196 * Math.pow(2, (i % 5) / 12), 0.18, "sine", 0.05); tone(48, 0.3, "sine", 0.14, 40); },
  gavel(won: boolean) { noise(0.12, 0.4, 900); tone(70, 1.1, "sine", 0.3, 34); for (const [i, f] of (won ? [392, 494, 587, 784] : [233, 220, 185, 147]).entries()) tone(f, 1.3, "sine", 0.06, undefined, 0.25 + i * 0.09); },
  hologram() { tone(1200, 0.12, "sine", 0.03, 2400); noise(0.16, 0.05, 5000); },
  pay() { tone(784, 0.1, "triangle", 0.1); tone(1047, 0.2, "triangle", 0.1, undefined, 0.1); },
};

/** The shared audio context for the sim's music (created on demand, null when muted). */
export function simAudio(): AudioContext | null { return audio(); }

// ── Room echo (user, Dec 20, the @ansenjeo chapel clip: reverb by room) ─────────────────────────────
// One shared send: every sound also feeds a convolver whose tail follows the room you stand in. The lobby and the
// Mezzanine (high ceilings, stone) ring long; halls and basements a little; a suite's office is nearly dry.
export type RoomSize = "dry" | "small" | "hall" | "grand";
const ROOM: Record<RoomSize, { secs: number; wet: number }> = { dry: { secs: 0.2, wet: 0 }, small: { secs: 0.3, wet: 0 }, hall: { secs: 0.6, wet: 0.03 }, grand: { secs: 1.0, wet: 0.05 } };
let send: GainNode | null = null, conv: ConvolverNode | null = null, room: RoomSize = "hall";
const impulses = new Map<RoomSize, AudioBuffer>();
function impulse(c: BaseAudioContext, size: RoomSize): AudioBuffer {
  const hit = impulses.get(size);
  if (hit) return hit;
  const secs = ROOM[size].secs, len = Math.max(1, Math.floor(c.sampleRate * secs));
  const b = c.createBuffer(2, len, c.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = b.getChannelData(ch);
    // decaying noise, darker as it fades (a soft room, not a metal plate)
    let lp = 0;
    for (let i = 0; i < len; i++) { const t = i / len; lp += ((Math.random() * 2 - 1) - lp) * (0.6 - 0.45 * t); d[i] = lp * Math.pow(1 - t, 2.4); }
  }
  impulses.set(size, b);
  return b;
}
/** The room echo's input: connect any sound here as well as to the speakers. */
export function roomIn(c: AudioContext): AudioNode {
  if (!send) {
    send = c.createGain(); send.gain.value = ROOM[room].wet;
    conv = c.createConvolver(); conv.buffer = impulse(c, room);
    send.connect(conv).connect(c.destination);
  }
  return send;
}
/** Tell the echo which room the player is in. */
export function setRoom(size: RoomSize) {
  if (size === room) return;
  room = size;
  if (!send || !conv || !ctx) return;
  send.gain.setTargetAtTime(ROOM[size].wet, ctx.currentTime, 0.4);
  conv.buffer = impulse(ctx, size);
}

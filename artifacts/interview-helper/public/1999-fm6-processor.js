// SALARYMAN 1999 · FM6 engine
// Original six-operator phase-modulation synth written for 1999.
// No manufacturer firmware, ROM data or third-party source is used.

const TABLE_SIZE = 4096;
const SINE = new Float32Array(TABLE_SIZE + 1);
for (let i = 0; i <= TABLE_SIZE; i += 1) SINE[i] = Math.sin((i / TABLE_SIZE) * Math.PI * 2);

function sineCycles(x) {
  const wrapped = x - Math.floor(x);
  const position = wrapped * TABLE_SIZE;
  const index = position | 0;
  const frac = position - index;
  return SINE[index] + (SINE[index + 1] - SINE[index]) * frac;
}

function levelToAmp(level) {
  if (level <= 0) return 0;
  return Math.pow(2, (level - 99) / 8);
}

const MAX_VOICES = 8;

class Envelope {
  constructor() { this.stage = 0; this.value = 0; }
  start() { this.stage = 1; }
  release() { if (this.stage !== 0) this.stage = 4; }
  kill() { this.stage = 0; this.value = 0; }
  next(attack, decay, sustain, release) {
    switch (this.stage) {
      case 1:
        this.value += attack;
        if (this.value >= 1) { this.value = 1; this.stage = 2; }
        break;
      case 2:
        this.value = sustain + (this.value - sustain) * decay;
        if (Math.abs(this.value - sustain) < 1e-4) { this.value = sustain; this.stage = 3; }
        break;
      case 4:
        this.value *= release;
        if (this.value < 1e-5) { this.value = 0; this.stage = 0; }
        break;
      default:
        break;
    }
    return this.value;
  }
}

class Voice {
  constructor() {
    this.note = -1;
    this.velocity = 0;
    this.held = false;
    this.age = 0;
    this.phases = new Float64Array(7);
    this.outs = new Float64Array(7);
    this.fbHistory = [0, 0];
    this.envs = [null, new Envelope(), new Envelope(), new Envelope(), new Envelope(), new Envelope(), new Envelope()];
  }
  get active() { return this.envs.some(env => env && env.stage !== 0); }
}

class Salaryman1999Fm6Processor extends AudioWorkletProcessor {
  constructor(options) {
    super();
    const opts = options.processorOptions || {};
    this.algorithms = Array.isArray(opts.algorithms) ? opts.algorithms : [];
    this.events = Array.isArray(opts.events) ? opts.events.slice() : [];
    this.voices = Array.from({ length: MAX_VOICES }, () => new Voice());
    this.counter = 0;
    this.bendRatio = 1;
    this.setParams(opts.params || {});
    this.port.onmessage = event => {
      const data = event.data;
      if (!data) return;
      if (data.type === "params") this.setParams(data.params || {});
      else this.insertEvent(data);
    };
  }

  insertEvent(event) {
    if (typeof event.time !== "number") return;
    let index = this.events.length;
    while (index > 0 && this.events[index - 1].time > event.time) index -= 1;
    this.events.splice(index, 0, event);
  }

  setParams(params) {
    this.params = params;
    const algorithmIndex = Math.max(1, Math.min(32, Math.round(params.algorithm || 1))) - 1;
    const algorithm = this.algorithms[algorithmIndex] || { mods: [], carriers: [1], feedback: 6 };
    this.modSources = [null, [], [], [], [], [], []];
    for (const [source, target] of algorithm.mods) this.modSources[target].push(source);
    this.carriers = algorithm.carriers;
    this.feedbackOp = algorithm.feedback;
    const fb = Math.max(0, Math.min(7, Math.round(params.feedback || 0)));
    this.feedbackAmount = fb === 0 ? 0 : Math.pow(2, fb - 7) * 0.5;
    this.carrierScale = 1 / Math.sqrt(Math.max(1, this.carriers.length));
    const brightness = (params.brightness ?? 100) / 100;
    this.ops = [null];
    for (let op = 1; op <= 6; op += 1) {
      const get = (key, fallback) => (typeof params[`op${op}_${key}`] === "number" ? params[`op${op}_${key}`] : fallback);
      const isCarrier = this.carriers.includes(op);
      const attackMs = Math.max(0.5, get("attack", 2));
      const decayMs = Math.max(5, get("decay", 600));
      const releaseMs = Math.max(5, get("release", 300));
      this.ops.push({
        ratio: get("ratio", 1),
        detune: Math.pow(2, get("detune", 0) * 2.5 / 1200),
        amp: levelToAmp(get("level", 0)) * (isCarrier ? 1 : 2 * brightness),
        attack: 1 / (attackMs * 0.001 * sampleRate),
        decay: Math.exp(-6.9 / (decayMs * 0.001 * sampleRate)),
        sustain: levelToAmp(get("sustain", 70)) * (get("sustain", 70) > 0 ? 1 : 0),
        release: Math.exp(-6.9 / (releaseMs * 0.001 * sampleRate)),
        vel: get("vel", 3) / 7,
      });
    }
    this.transpose = Math.round(params.transpose || 0);
    this.level = (params.level ?? 80) / 100;
  }

  noteOn(note, velocity) {
    let voice = this.voices.find(candidate => candidate.note === note && candidate.held);
    if (!voice) voice = this.voices.find(candidate => !candidate.active);
    if (!voice) voice = this.voices.reduce((oldest, candidate) => (candidate.age < oldest.age ? candidate : oldest), this.voices[0]);
    voice.note = note;
    voice.velocity = Math.max(1, Math.min(127, velocity)) / 127;
    voice.held = true;
    voice.age = ++this.counter;
    voice.fbHistory[0] = 0;
    voice.fbHistory[1] = 0;
    for (let op = 1; op <= 6; op += 1) {
      voice.phases[op] = 0;
      voice.envs[op].start();
    }
  }

  noteOff(note) {
    let target = null;
    for (const voice of this.voices) {
      if (voice.note === note && voice.held && (!target || voice.age < target.age)) target = voice;
    }
    if (!target) return;
    target.held = false;
    for (let op = 1; op <= 6; op += 1) target.envs[op].release();
  }

  panic() {
    for (const voice of this.voices) {
      voice.held = false;
      for (let op = 1; op <= 6; op += 1) voice.envs[op].kill();
    }
  }

  applyEvent(event) {
    if (event.type === "on") this.noteOn(event.note, event.velocity);
    else if (event.type === "off") this.noteOff(event.note);
    else if (event.type === "bend") this.bendRatio = Math.pow(2, (event.semitones || 0) / 12);
    else if (event.type === "panic") this.panic();
  }

  process(_inputs, outputs) {
    const output = outputs[0];
    if (!output || !output[0]) return true;
    const channel = output[0];
    const frames = channel.length;
    const ops = this.ops;
    const invRate = 1 / sampleRate;
    for (let i = 0; i < frames; i += 1) {
      const now = currentTime + i * invRate;
      while (this.events.length && this.events[0].time <= now) this.applyEvent(this.events.shift());
      let sample = 0;
      for (const voice of this.voices) {
        if (voice.note < 0) continue;
        const baseFreq = 440 * Math.pow(2, (voice.note + this.transpose - 69) / 12) * this.bendRatio;
        let alive = false;
        for (let op = 6; op >= 1; op -= 1) {
          const spec = ops[op];
          const env = voice.envs[op].next(spec.attack, spec.decay, spec.sustain, spec.release);
          if (voice.envs[op].stage !== 0) alive = true;
          let mod = 0;
          const sources = this.modSources[op];
          for (let s = 0; s < sources.length; s += 1) mod += voice.outs[sources[s]];
          if (op === this.feedbackOp && this.feedbackAmount > 0) {
            mod += (voice.fbHistory[0] + voice.fbHistory[1]) * 0.5 * this.feedbackAmount;
          }
          const velocityScale = 1 - spec.vel * (1 - voice.velocity);
          const out = sineCycles(voice.phases[op] + mod) * env * spec.amp * velocityScale;
          if (op === this.feedbackOp) {
            voice.fbHistory[1] = voice.fbHistory[0];
            voice.fbHistory[0] = out;
          }
          voice.outs[op] = out;
          voice.phases[op] += baseFreq * spec.ratio * spec.detune * invRate;
          if (voice.phases[op] > 1e6) voice.phases[op] -= Math.floor(voice.phases[op]);
        }
        if (!alive) { voice.note = -1; continue; }
        for (let c = 0; c < this.carriers.length; c += 1) sample += voice.outs[this.carriers[c]];
      }
      channel[i] = Math.tanh(sample * this.carrierScale * this.level * 0.35);
    }
    for (let c = 1; c < output.length; c += 1) output[c].set(channel);
    return true;
  }
}

registerProcessor("salaryman-1999-fm6", Salaryman1999Fm6Processor);

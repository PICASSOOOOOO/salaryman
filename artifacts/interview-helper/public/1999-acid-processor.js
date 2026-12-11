// SALARYMAN 1999 · ACID engine
// Original monophonic bass synth in the style of late-70s/early-80s
// transistor bass machines: one oscillator, a resonant 4-pole low-pass,
// accent and slide. Written from scratch; no third-party firmware or code.

function polyBlep(t, dt) {
  if (t < dt) { const x = t / dt; return x + x - x * x - 1; }
  if (t > 1 - dt) { const x = (t - 1) / dt; return x * x + x + x + 1; }
  return 0;
}

class Salaryman1999AcidProcessor extends AudioWorkletProcessor {
  constructor(options) {
    super();
    const opts = options.processorOptions || {};
    this.events = Array.isArray(opts.events) ? opts.events.slice() : [];
    this.setParams(opts.params || {});
    this.phase = 0;
    this.freq = 55;
    this.targetFreq = 55;
    this.stack = [];
    this.gate = false;
    this.amp = 0;
    this.ampTarget = 0;
    this.filterEnv = 0;
    this.accentCharge = 0;
    this.accentNow = 0;
    this.velocity = 1;
    this.bendRatio = 1;
    this.y1 = 0; this.y2 = 0; this.y3 = 0; this.y4 = 0;
    this.dc = 0;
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

  setParams(p) {
    this.params = p;
    this.square = (p.waveform || 0) >= 1;
    this.cutoff = (p.cutoff ?? 35) / 100;
    this.resonance = (p.resonance ?? 70) / 100;
    this.envMod = (p.envmod ?? 60) / 100;
    this.decayCoef = Math.exp(-6.9 / (Math.max(0.05, (p.decay ?? 600) / 1000) * sampleRate));
    this.accentAmount = (p.accent ?? 70) / 100;
    this.slideCoef = Math.exp(-1 / (Math.max(0.005, (p.slide ?? 60) / 1000) * sampleRate / 3));
    this.drive = 1 + ((p.drive ?? 20) / 100) * 6;
    this.level = (p.level ?? 80) / 100;
    this.transpose = Math.round(p.transpose || 0);
  }

  frequencyFor(note) {
    return 440 * Math.pow(2, (note + this.transpose - 69) / 12);
  }

  noteOn(note, velocity, accent) {
    const legato = this.gate && this.stack.length > 0;
    this.stack = this.stack.filter(existing => existing !== note);
    this.stack.push(note);
    this.targetFreq = this.frequencyFor(note);
    this.velocity = Math.max(1, Math.min(127, velocity)) / 127;
    const isAccent = accent === true || (accent === undefined && velocity >= 110);
    if (!legato) {
      this.freq = this.targetFreq;
      this.filterEnv = 1;
      this.accentNow = isAccent ? 1 : 0;
      if (isAccent) this.accentCharge = Math.min(1.6, this.accentCharge * 0.6 + 1);
    }
    this.gate = true;
    this.ampTarget = 1;
  }

  noteOff(note) {
    this.stack = this.stack.filter(existing => existing !== note);
    if (this.stack.length) {
      this.targetFreq = this.frequencyFor(this.stack[this.stack.length - 1]);
      return;
    }
    this.gate = false;
    this.ampTarget = 0;
  }

  panic() {
    this.stack = [];
    this.gate = false;
    this.ampTarget = 0;
    this.amp = 0;
  }

  applyEvent(event) {
    if (event.type === "on") this.noteOn(event.note, event.velocity, event.accent);
    else if (event.type === "off") this.noteOff(event.note);
    else if (event.type === "bend") this.bendRatio = Math.pow(2, (event.semitones || 0) / 12);
    else if (event.type === "panic") this.panic();
  }

  process(_inputs, outputs) {
    const output = outputs[0];
    if (!output || !output[0]) return true;
    const channel = output[0];
    const frames = channel.length;
    const invRate = 1 / sampleRate;
    const attackCoef = Math.exp(-1 / (0.003 * sampleRate));
    const releaseCoef = Math.exp(-1 / (0.008 * sampleRate));
    const accentDecay = Math.exp(-6.9 / (0.2 * sampleRate));
    const chargeLeak = Math.exp(-1 / (0.6 * sampleRate));
    for (let i = 0; i < frames; i += 1) {
      const now = currentTime + i * invRate;
      while (this.events.length && this.events[0].time <= now) this.applyEvent(this.events.shift());

      this.freq = this.targetFreq + (this.freq - this.targetFreq) * this.slideCoef;
      const freq = this.freq * this.bendRatio;
      const dt = Math.min(0.45, freq * invRate);
      this.phase += dt;
      if (this.phase >= 1) this.phase -= 1;
      let osc = 2 * this.phase - 1 - polyBlep(this.phase, dt);
      if (this.square) {
        let shifted = this.phase + 0.5;
        if (shifted >= 1) shifted -= 1;
        osc -= 2 * shifted - 1 - polyBlep(shifted, dt);
      }

      this.filterEnv *= this.decayCoef;
      this.accentNow *= accentDecay;
      this.accentCharge *= chargeLeak;
      const accentEnv = this.accentNow * this.accentAmount * (0.6 + 0.4 * this.accentCharge);
      const octaves = this.cutoff * 8.5 + this.envMod * this.filterEnv * 4.5 + accentEnv * 3;
      const cutoffHz = Math.min(sampleRate * 0.45, 35 * Math.pow(2, octaves));
      const g = 1 - Math.exp(-2 * Math.PI * cutoffHz * invRate);
      const k = this.resonance * 3.8;
      const x = Math.tanh(osc * 0.8 - k * this.y4);
      this.y1 += g * (x - this.y1);
      this.y2 += g * (this.y1 - this.y2);
      this.y3 += g * (this.y2 - this.y3);
      this.y4 += g * (this.y3 - this.y4);
      const filtered = this.y4 * (1 + k * 0.35);

      const coef = this.ampTarget > this.amp ? attackCoef : releaseCoef;
      this.amp = this.ampTarget + (this.amp - this.ampTarget) * coef;
      const accentGain = 1 + accentEnv * 0.9;
      let sample = Math.tanh(filtered * this.drive) / Math.tanh(this.drive) * this.amp * accentGain * (0.55 + 0.45 * this.velocity);
      this.dc += 0.0005 * (sample - this.dc);
      sample -= this.dc;
      channel[i] = sample * this.level * 0.5;
    }
    for (let c = 1; c < output.length; c += 1) output[c].set(channel);
    return true;
  }
}

registerProcessor("salaryman-1999-acid", Salaryman1999AcidProcessor);

// Voice nearby (user, Dec 18: "proximity chat and voice chat ... with transcripts above heads"; "automatic like in real
// life: if they have a mic they just talk to people within close proximity, then it fades out"). Open mic: once your
// mic is on it stays on, and you are connected to every player within VOICE_RANGE on your floor as they come near. Browsers talk directly
// (WebRTC); the city server only passes the handshake between two players in range. Each voice gets quieter with
// distance and goes silent past range. Where the browser can turn speech into text, your words show over your head.
export const VOICE_RANGE = 20;
/** How loud a voice is at a distance: full up close, fading to nothing at the edge of range. */
export const voiceGain = (d: number): number => (d >= VOICE_RANGE ? 0 : d <= 3 ? 1 : 1 - (d - 3) / (VOICE_RANGE - 3));

type Signal = { kind: "offer" | "answer"; sdp: string; n?: number } | { kind: "ice"; candidate: RTCIceCandidateInit } | { kind: "bye" };
type Peer = { pc: RTCPeerConnection; audio: HTMLAudioElement; sender?: RTCRtpSender; meter?: AnalyserNode };
/** Who is talking right now (their opaque ids): the scene puts a pulsing mic over them. */
export const TALKING = new Set<string>();
let meterCtx: AudioContext | null = null;
const base = () => (import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? "/";
const ICE: RTCIceServer[] = [{ urls: "stun:stun.l.google.com:19302" }];

export class VoiceNearby {
  private peers = new Map<string, Peer>();
  private loud = new Map<string, number>();
  private mic: MediaStream | null = null;
  private talking = false;
  private rec: { stop: () => void } | null = null;
  /** Breaks ties when two open mics call each other at the same moment: the higher number's call wins. */
  private nonce = Math.random();
  constructor(private floor: () => string, private onWords: (text: string) => void, private onState: (s: string) => void) {}

  static supported(): boolean {
    return typeof RTCPeerConnection !== "undefined" && !!navigator.mediaDevices?.getUserMedia;
  }

  private async send(to: string, data: Signal): Promise<void> {
    try {
      await fetch(`${base()}api/sim/world/${this.floor().replace(/^floor-/, "")}/signal`, { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ to, data }) });
    } catch { /* offline */ }
  }

  private peer(id: string): Peer {
    let p = this.peers.get(id);
    if (p) return p;
    const pc = new RTCPeerConnection({ iceServers: ICE });
    const audio = new Audio();
    audio.autoplay = true;
    pc.ontrack = (e) => {
      const stream = e.streams[0] ?? new MediaStream([e.track]);
      audio.srcObject = stream;
      void audio.play().catch(() => undefined);
      // a quiet meter on the incoming voice, only to know when they are speaking
      try {
        meterCtx ??= new AudioContext();
        const an = meterCtx.createAnalyser();
        an.fftSize = 256;
        meterCtx.createMediaStreamSource(stream).connect(an);
        const pp = this.peers.get(id); if (pp) pp.meter = an;
      } catch { /* no meter: voice still plays */ }
    };
    pc.onicecandidate = (e) => { if (e.candidate) void this.send(id, { kind: "ice", candidate: e.candidate.toJSON() }); };
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === "failed") {
        // no relay (user, Dec 18: sim-only voice): a pair whose networks block a direct line falls back to typing
        this.drop(id);
        this.onState("VOICE COULDN'T CONNECT · TYPE INSTEAD");
        window.setTimeout(() => this.onState(this.talking ? "MIC ON" : ""), 4000);
      } else if (pc.connectionState === "closed") this.drop(id);
    };
    p = { pc, audio };
    this.peers.set(id, p);
    return p;
  }

  private drop(id: string): void {
    const p = this.peers.get(id);
    if (!p) return;
    try { p.pc.close(); } catch { /* closed */ }
    p.audio.srcObject = null;
    this.peers.delete(id);
    TALKING.delete(id);
  }

  /** Reads each incoming voice's level; anyone above a whisper counts as talking. */
  meter(): void {
    const buf = new Uint8Array(128);
    for (const [id, p] of this.peers) {
      if (!p.meter) continue;
      p.meter.getByteTimeDomainData(buf);
      let sum = 0;
      for (const v of buf) sum += (v - 128) * (v - 128);
      // a voice counts as talking for a moment after each loud bit, so the mic doesn't flicker between words
      if (Math.sqrt(sum / buf.length) > 3) this.loud.set(id, Date.now());
      if (Date.now() - (this.loud.get(id) ?? 0) < 700) TALKING.add(id); else TALKING.delete(id);
    }
  }

  /** A handshake message from another player (comes in on the city stream). */
  async onSignal(from: string, data: Signal): Promise<void> {
    if (!data) return;
    if (data.kind === "bye") { this.drop(from); return; }
    const p = this.peer(from);
    try {
      if (data.kind === "offer") {
        if (p.pc.signalingState === "have-local-offer") {
          if ((data.n ?? 0) < this.nonce) return; // our call wins; they will answer it
          await p.pc.setLocalDescription({ type: "rollback" });
        }
        await p.pc.setRemoteDescription({ type: "offer", sdp: data.sdp });
        if (this.mic && !p.sender) p.sender = p.pc.addTrack(this.mic.getAudioTracks()[0], this.mic);
        const ans = await p.pc.createAnswer();
        await p.pc.setLocalDescription(ans);
        void this.send(from, { kind: "answer", sdp: ans.sdp ?? "" });
      } else if (data.kind === "answer") await p.pc.setRemoteDescription({ type: "answer", sdp: data.sdp });
      else if (data.kind === "ice") await p.pc.addIceCandidate(data.candidate);
    } catch { /* a stale handshake: the next talk starts fresh */ }
  }

  /** Keeps each voice's volume to the distance, and lets go of anyone out of range. */
  place(near: Array<{ id: string; d: number; walled?: boolean }>): void {
    const ids = new Set(near.filter((n) => n.d <= VOICE_RANGE).map((n) => n.id));
    for (const n of near) { const p = this.peers.get(n.id); if (p) p.audio.volume = voiceGain(n.d) * (n.walled ? 0.06 : 1); }
    for (const id of [...this.peers.keys()]) if (!ids.has(id)) this.drop(id);
    if (this.talking) { void this.connect(near); this.onState(ids.size ? `MIC ON · ${ids.size} NEARBY` : "MIC ON"); }
  }

  /** Calls everyone in range who does not hear us yet (open mic: new arrivals are picked up as they come near). */
  private async connect(near: Array<{ id: string; d: number }>): Promise<void> {
    if (!this.mic) return;
    const track = this.mic.getAudioTracks()[0];
    for (const n of near) {
      if (n.d > VOICE_RANGE) continue;
      const p = this.peer(n.id);
      if (p.sender || p.pc.signalingState !== "stable") continue;
      p.sender = p.pc.addTrack(track, this.mic);
      try {
        const offer = await p.pc.createOffer();
        await p.pc.setLocalDescription(offer);
        void this.send(n.id, { kind: "offer", sdp: offer.sdp ?? "", n: this.nonce });
      } catch { this.drop(n.id); }
    }
  }

  /** Mic on: opens the mic (asked once) and stays live to everyone in range until turned off. */
  async start(near: Array<{ id: string; d: number }>): Promise<void> {
    if (this.talking) return;
    this.talking = true;
    try {
      if (!this.mic) this.mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    } catch { this.talking = false; this.onState("MIC BLOCKED · ALLOW THE MICROPHONE TO TALK"); window.setTimeout(() => { if (!this.talking) this.onState(""); }, 4000); return; }
    const track = this.mic.getAudioTracks()[0];
    track.enabled = true;
    const inRange = near.filter((n) => n.d <= VOICE_RANGE);
    this.onState(inRange.length ? `MIC ON · ${inRange.length} NEARBY` : "MIC ON");
    await this.connect(near);
    this.listen();
  }

  get on(): boolean { return this.talking; }

  stop(): void {
    if (!this.talking) return;
    this.talking = false;
    const track = this.mic?.getAudioTracks()[0];
    if (track) track.enabled = false;
    this.rec?.stop(); this.rec = null;
    this.onState("");
  }

  /** Words to text while talking, where the browser has it (Chrome, Safari): each finished phrase goes over your head. */
  private listen(): void {
    const W = window as unknown as { SpeechRecognition?: new () => SpeechLike; webkitSpeechRecognition?: new () => SpeechLike };
    const Rec = W.SpeechRecognition ?? W.webkitSpeechRecognition;
    if (!Rec || this.rec) return;
    try {
      const r = new Rec();
      r.continuous = true; r.interimResults = false; r.lang = navigator.language || "en-US";
      r.onresult = (e) => { for (let i = e.resultIndex; i < e.results.length; i++) if (e.results[i].isFinal) { const t = e.results[i][0].transcript.trim(); if (t) this.onWords(t); } };
      r.onend = () => { if (this.talking && this.rec) { try { r.start(); } catch { /* already running */ } } };
      r.start();
      this.rec = { stop: () => { try { r.stop(); } catch { /* stopped */ } } };
    } catch { /* no speech-to-text here; voice still works */ }
  }

  close(): void {
    this.stop();
    for (const id of [...this.peers.keys()]) { void this.send(id, { kind: "bye" }); this.drop(id); }
    this.mic?.getTracks().forEach((t) => t.stop());
    this.mic = null;
  }
}
type SpeechLike = {
  continuous: boolean; interimResults: boolean; lang: string;
  onresult: (e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void;
  onend: () => void; start: () => void; stop: () => void;
};

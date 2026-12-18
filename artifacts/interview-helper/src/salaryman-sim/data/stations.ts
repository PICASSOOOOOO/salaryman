/**
 * Music you control (user, Dec 18: "radios can play other music; the music should be a station on the radio which can
 * be changed; tapes and full albums can be sold; there's a music store; radios, stereo systems, CD players, with
 * different capabilities and quality; we don't want to hear the same droning music, we want control over it").
 *
 * STATIONS play live on any radio, the same station for whoever is tuned in. ALBUMS are sold at 33 RPM on TAPE and on
 * CD; a tape plays on a BOOMBOX or a STEREO, a CD on a CD PLAYER or a STEREO. Each album is its own fixed piece of
 * generated music (a seed and a style), so it sounds the same every time you play it. DEVICES differ in what they
 * play, how far they carry and how clean they sound (`quality`: a cheap set loses its highs).
 *
 * Station, album, artist and device names are working names; the user can rename any of them.
 */

export type StyleId = "ambient" | "synthwave" | "lounge" | "house" | "lofi" | "city-pop";
export type Style = {
  id: StyleId;
  bpm: number;
  /** Scale steps for the melody, in semitones. */
  scale: number[];
  /** Chord roots per bar, in semitones above the key. */
  progression: number[];
  /** Chord shape over each root. */
  chord: number[];
  pad: string; bass: string; lead: string;
  /** How busy the lead is (0 to 1), and whether it runs as an arpeggio. */
  leadRate: number; arp: boolean;
  /** Bass pattern: steps (in eighths) where the bass plays. */
  bassSteps: number[];
  /** Drums (808 kit): kick, snare and hat steps in sixteenths; none for the quiet styles. */
  drums?: { kick: number[]; snare: number[]; hat: number[] };
  /** 0 straight, up to 0.33 swung. */
  swing: number;
};

const MINOR = [0, 2, 3, 5, 7, 8, 10];
const DORIAN = [0, 2, 3, 5, 7, 9, 10];
const MAJOR = [0, 2, 4, 5, 7, 9, 11];
const PENTA = [0, 3, 5, 7, 10];

export const STYLES: Record<StyleId, Style> = {
  ambient: { id: "ambient", bpm: 66, scale: PENTA, progression: [0, 8, 3, 10], chord: [0, 3, 7, 12], pad: "warm-pad", bass: "sub-bass", lead: "pluck", leadRate: 0.34, arp: false, bassSteps: [0, 4], swing: 0 },
  synthwave: { id: "synthwave", bpm: 104, scale: MINOR, progression: [0, 8, 3, 10], chord: [0, 3, 7], pad: "brass-swell", bass: "fat-saw", lead: "square-lead", leadRate: 1, arp: true, bassSteps: [0, 1, 2, 3, 4, 5, 6, 7], drums: { kick: [0, 8], snare: [4, 12], hat: [2, 6, 10, 14] }, swing: 0 },
  lounge: { id: "lounge", bpm: 84, scale: DORIAN, progression: [2, 7, 0, 9], chord: [0, 4, 7, 11, 14], pad: "warm-pad", bass: "sub-bass", lead: "pluck", leadRate: 0.45, arp: false, bassSteps: [0, 2, 4, 6], drums: { kick: [0], snare: [], hat: [0, 3, 4, 7, 8, 11, 12, 15] }, swing: 0.3 },
  house: { id: "house", bpm: 122, scale: MINOR, progression: [0, 0, 5, 3], chord: [0, 3, 7, 10], pad: "warm-pad", bass: "fat-saw", lead: "pluck", leadRate: 0.5, arp: false, bassSteps: [1, 3, 5, 7], drums: { kick: [0, 4, 8, 12], snare: [4, 12], hat: [2, 6, 10, 14] }, swing: 0.08 },
  lofi: { id: "lofi", bpm: 74, scale: DORIAN, progression: [0, 5, 3, 10], chord: [0, 3, 7, 10, 14], pad: "warm-pad", bass: "sub-bass", lead: "pluck", leadRate: 0.3, arp: false, bassSteps: [0, 3, 4], drums: { kick: [0, 7, 10], snare: [4, 12], hat: [0, 2, 4, 6, 8, 10, 12, 14] }, swing: 0.25 },
  "city-pop": { id: "city-pop", bpm: 112, scale: MAJOR, progression: [5, 4, 2, 9], chord: [0, 4, 7, 11], pad: "brass-swell", bass: "sub-bass", lead: "square-lead", leadRate: 0.6, arp: false, bassSteps: [0, 2, 3, 4, 6, 7], drums: { kick: [0, 6, 8], snare: [4, 12], hat: [0, 2, 4, 6, 8, 10, 12, 14] }, swing: 0.05 },
};

export type Station = { id: string; name: string; freq: string; style: StyleId; tagline: string };
export const STATIONS: readonly Station[] = [
  { id: "shadow", name: "SHADOW TOWER RADIO", freq: "94.7", style: "ambient", tagline: "News, ads and slow air. Pablo Corp's own." },
  { id: "nightdrive", name: "NIGHT DRIVE", freq: "88.3", style: "synthwave", tagline: "Neon on wet roads. All night." },
  { id: "lounge67", name: "LOUNGE 67", freq: "101.1", style: "lounge", tagline: "Brushed drums and soft chords, from Common Table 67." },
  { id: "pulse", name: "PULSE 99", freq: "99.9", style: "house", tagline: "Four on the floor for the night shift." },
  { id: "static", name: "STATIC 1999", freq: "105.5", style: "lofi", tagline: "Tape hiss and slow beats. Study with it." },
  { id: "harbor", name: "HARBOR FM", freq: "91.3", style: "city-pop", tagline: "Bright chords from the coast." },
];
export const stationById = (id: string) => STATIONS.find((s) => s.id === id) ?? STATIONS[0];

export type Album = { id: string; title: string; artist: string; style: StyleId; seed: number; tracks: string[]; key: number };
/** The albums 33 RPM carries, on tape and on CD. */
export const ALBUMS: readonly Album[] = [
  { id: "glass-rain", title: "GLASS RAIN", artist: "KAI MORROW", style: "synthwave", seed: 11, key: 45, tracks: ["Wet Neon", "Lift 6", "Overpass", "Last Train Out"] },
  { id: "table-for-one", title: "TABLE FOR ONE", artist: "THE 67 TRIO", style: "lounge", seed: 23, key: 48, tracks: ["Late Seating", "Brass Rail", "Two Spoons", "Closing Time"] },
  { id: "shift-change", title: "SHIFT CHANGE", artist: "DJ OMBRA", style: "house", seed: 37, key: 43, tracks: ["Badge In", "Mezzanine", "Overtime", "Badge Out"] },
  { id: "rooftop-garden", title: "ROOFTOP GARDEN", artist: "VERDANT", style: "lofi", seed: 41, key: 50, tracks: ["Seedlings", "Rain on Glass", "Compost Heart", "Green Hour"] },
  { id: "coastline", title: "COASTLINE 1984", artist: "MIKA SOL", style: "city-pop", seed: 53, key: 47, tracks: ["Harbor Lights", "Sunday Car", "Pastel Phone", "Goodbye Coast"] },
  { id: "empty-floors", title: "EMPTY FLOORS", artist: "LOW CITY", style: "ambient", seed: 61, key: 42, tracks: ["Floor 3", "Floor 7", "The Core", "Basement Hum"] },
  { id: "replicant-blues", title: "MORE HUMAN", artist: "UNIT 9", style: "synthwave", seed: 79, key: 40, tracks: ["Spare Parts", "Blue Heart", "Free Hands", "Morning Shift"] },
  { id: "night-school", title: "NIGHT SCHOOL", artist: "QUIET HOURS", style: "lofi", seed: 83, key: 46, tracks: ["Chapter One", "Margin Notes", "Coffee Cold", "Bell"] },
];
export const albumById = (id: string) => ALBUMS.find((a) => a.id === id);
/** Shop item names: "TAPE · GLASS RAIN" and "CD · GLASS RAIN". */
export const tapeName = (a: Album) => `TAPE · ${a.title}`;
export const cdName = (a: Album) => `CD · ${a.title}`;
export const mediaOf = (item: string): { album: Album; format: "tape" | "cd" } | null => {
  const m = /^(TAPE|CD) · (.+)$/.exec(item);
  const album = m ? ALBUMS.find((a) => a.title === m[2]) : undefined;
  return album ? { album, format: m![1] === "TAPE" ? "tape" : "cd" } : null;
};
export const TAPE_PRICE = 40;
export const CD_PRICE = 90;

export type DeviceId = "radio" | "pocket-radio" | "boombox" | "cd-player" | "stereo" | "tv";
export type Device = { id: DeviceId; name: string; stations: boolean; tape: boolean; cd: boolean; /** 0 to 1: how clean it sounds. */ quality: number; /** tiles it carries */ range: number; carried: boolean };
export const DEVICES: Record<DeviceId, Device> = {
  "pocket-radio": { id: "pocket-radio", name: "POCKET RADIO", stations: true, tape: false, cd: false, quality: 0.3, range: 6, carried: true },
  boombox: { id: "boombox", name: "BOOMBOX", stations: true, tape: true, cd: false, quality: 0.55, range: 18, carried: true },
  "cd-player": { id: "cd-player", name: "CD PLAYER", stations: false, tape: false, cd: true, quality: 0.85, range: 4, carried: true },
  radio: { id: "radio", name: "RADIO", stations: true, tape: false, cd: false, quality: 0.5, range: 60, carried: false },
  tv: { id: "tv", name: "CRT TV", stations: true, tape: false, cd: false, quality: 0.45, range: 45, carried: false },
  stereo: { id: "stereo", name: "STEREO SYSTEM", stations: true, tape: true, cd: true, quality: 1, range: 70, carried: false },
};
/** The carried devices by shop item name. */
export const CARRIED_DEVICE: Record<string, DeviceId> = { "POCKET RADIO": "pocket-radio", BOOMBOX: "boombox", "CD PLAYER": "cd-player" };
export const canPlay = (d: Device, format: "tape" | "cd") => (format === "tape" ? d.tape : d.cd);

/** What is playing for you: a station, or an album on a format. */
export type Tuning = { kind: "station"; stationId: string } | { kind: "album"; albumId: string; format: "tape" | "cd" };
export const TUNING_KEY = "salaryman.music.tuning";
export function loadTuning(): Tuning {
  try { const t = JSON.parse(localStorage.getItem(TUNING_KEY) ?? "null") as Tuning | null; if (t && (t.kind === "station" ? STATIONS.some((s) => s.id === t.stationId) : albumById(t.albumId))) return t; } catch { /* private mode */ }
  return { kind: "station", stationId: "shadow" };
}
export function saveTuning(t: Tuning) { try { localStorage.setItem(TUNING_KEY, JSON.stringify(t)); } catch { /* private mode */ } }
export const tuningLabel = (t: Tuning) => {
  if (t.kind === "station") { const s = stationById(t.stationId); return `${s.freq} ${s.name}`; }
  const a = albumById(t.albumId);
  return a ? `${t.format === "tape" ? "TAPE" : "CD"} · ${a.artist} · ${a.title}` : "";
};
/** The track playing on an album right now (each track about three minutes, looping). */
export const trackAt = (a: Album, startedAt: number, now: number) => a.tracks[Math.floor((now - startedAt) / 180_000) % a.tracks.length];

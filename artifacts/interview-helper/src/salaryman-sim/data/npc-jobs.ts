/**
 * Public NPCs are Pablo Corp staff, and Pablo Corp works for Picasso. Each has a real job.
 * Each incumbent has a 20% chance per month of being replaced (game time is real time).
 * The schedule of turnover is never shown to the player.
 */
export const PUBLIC_EMPLOYER = "Pablo Corp";
export const TURNOVER_CHANCE = 0.2;
const TURNOVER_EPOCH_MS = Date.UTC(2026, 0, 1);
const MONTH_MS = 30 * 24 * 3600 * 1000;

export type NpcJob = { employer: string; title: string; duty: string };

/** What each lobby worker is actually there to do. */
export const LOBBY_JOBS: Record<string, NpcJob> = {
  "lobby-receptionist": { employer: PUBLIC_EMPLOYER, title: "Receptionist", duty: "Registers new arrivals and assigns hostel beds." },
  "lobby-security-west": { employer: PUBLIC_EMPLOYER, title: "Security", duty: "Patrols the west lobby and answers witness reports." },
  "lobby-security-east": { employer: PUBLIC_EMPLOYER, title: "Security", duty: "Patrols the east lobby and answers witness reports." },
  "lobby-builder-1": { employer: PUBLIC_EMPLOYER, title: "Elevator Crew", duty: "Fits the elevator doors flush into the wall." },
  "lobby-builder-2": { employer: PUBLIC_EMPLOYER, title: "Elevator Crew", duty: "Fits the elevator doors flush into the wall." },
  "lobby-engineer-1": { employer: PUBLIC_EMPLOYER, title: "Systems", duty: "Wires the tower's terminals into one network." },
  "lobby-engineer-2": { employer: PUBLIC_EMPLOYER, title: "Systems", duty: "Wires the tower's terminals into one network." },
};

export function jobFor(npcId: string): NpcJob | null {
  return LOBBY_JOBS[npcId] ?? null;
}

function unit(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  return (h >>> 0) / 4294967296;
}

const GIVEN = ["Noor", "Teo", "Ada", "Jun", "Lena", "Omar", "Priya", "Mateo", "Sana", "Kofi", "Ines", "Rafa"];
const FAMILY = ["Vale", "Ruiz", "Okoye", "Lindqvist", "Tran", "Haddad", "Moreau", "Silva", "Ito", "Brandt"];

/** How many times this post has changed hands since launch. */
export function turnovers(npcId: string, now: number): number {
  const months = Math.max(0, Math.floor((now - TURNOVER_EPOCH_MS) / MONTH_MS));
  let n = 0;
  for (let m = 1; m <= months; m++) if (unit(`${npcId}:turnover:${m}`) < TURNOVER_CHANCE) n++;
  return n;
}

/** The person holding a post right now: the original until the post turns over. */
export function incumbentName(npcId: string, original: string, now: number): string {
  const n = turnovers(npcId, now);
  if (n === 0) return original;
  const g = GIVEN[Math.floor(unit(`${npcId}:g:${n}`) * GIVEN.length)];
  const f = FAMILY[Math.floor(unit(`${npcId}:f:${n}`) * FAMILY.length)];
  return `${g} ${f}`;
}

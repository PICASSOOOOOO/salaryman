import { atMarket } from "./pablo-corp";
/**
 * The work loop, basics only: Pablo Corp posts building jobs, the player takes one, it runs in real time,
 * and the wage is paid in fiat when it is done. NPCs and other employers build on this later.
 * The job board is officially called CLASSIFIEDS (named by the user).
 */
export type Job = { id: string; title: string; duty: string; wageFiat: number; minutes: number };

export const JOBS: readonly Job[] = [
  { id: "bulbs", title: "Replace light bulbs", duty: "Hallway fixtures, floors 2 to 7", wageFiat: 60, minutes: 3 },
  { id: "boxes", title: "Move deliveries", duty: "Mailroom to the service lift", wageFiat: 80, minutes: 4 },
  { id: "clean", title: "Clean the concourse", duty: "Lobby floor and glass", wageFiat: 70, minutes: 4 },
  { id: "paint", title: "Paint a vacant suite", duty: "One coat, floor 7", wageFiat: 140, minutes: 7 },
  { id: "wire", title: "Pull cable for a suite", duty: "Electrical, floor 7", wageFiat: 180, minutes: 9 },
  { id: "lift", title: "Service a lift", duty: "Inspection with the elevator crew", wageFiat: 220, minutes: 12 },
];
export const BOARD_SIZE = 6;
const SLOT_MS = 3600 * 1000;

/** The jobs on the board this hour: a rotating, deterministic pick so everyone sees the same board. */
export function jobsOnBoard(now: number): Job[] {
  const slot = Math.floor(now / SLOT_MS);
  return Array.from({ length: BOARD_SIZE }, (_, i) => JOBS[(slot + i) % JOBS.length]);
}

/** The elevator crew works the board too: the first jobs each hour are already taken by them, so the board is honest. */
export const CREW = ["Ode", "Reyes"] as const;
export const jobTakenBy = (boardIndex: number): string | null => CREW[boardIndex] ?? null;

export type ActiveJob = { id: string; startedAt: number };
export const jobById = (id: string) => JOBS.find((j) => j.id === id);
export const readyAt = (a: ActiveJob) => a.startedAt + (jobById(a.id)?.minutes ?? 0) * 60_000;
export const msLeft = (a: ActiveJob, now: number) => Math.max(0, readyAt(a) - now);
/** Pay is only due once the time is up. */
export const wageDue = (a: ActiveJob | null, now: number): number => (a && jobById(a.id) && now >= readyAt(a) ? atMarket(jobById(a.id)!.wageFiat) : 0);

export function parseActiveJob(raw: unknown): ActiveJob | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  if (typeof o.id !== "string" || !jobById(o.id) || typeof o.startedAt !== "number" || !Number.isFinite(o.startedAt)) return null;
  return { id: o.id, startedAt: o.startedAt };
}

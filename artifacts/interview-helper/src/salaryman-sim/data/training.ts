/**
 * Training (user, Dec 19: "there should be a training system as well; employees come and go but people forget that they
 * need to be trained"). Everyone you take on starts green. Training is a course at NIGHT SCHOOL: they leave the desk for
 * it, you pay for it, and they come back better. Skills fade without a refresher, so a team needs training again in time.
 * The game reminds you when someone on your staff is untrained or rusty.
 */
import type { Hire } from "./hires";

export type Course = { id: string; name: string; price: number; minutes: number; to: number };
export const COURSES: readonly Course[] = [
  { id: "basics", name: "FRONT DESK BASICS", price: 400, minutes: 20, to: 50 },
  { id: "pro", name: "OFFICE PROFESSIONAL", price: 1200, minutes: 45, to: 100 },
];
/** New people start here; PRIME secretaries come in a little ahead. */
export const START_LEVEL = 15, PRIME_START = 30;
/** Skills fade a point a day after the first week without training. */
const FADE_AFTER_DAYS = 7;

export function levelOf(h: Pick<Hire, "trained" | "trainedAt" | "hiredAt">, now: number): number {
  const base = h.trained ?? START_LEVEL;
  const days = (now - (h.trainedAt ?? h.hiredAt)) / 86_400_000;
  return Math.max(0, Math.round(base - Math.max(0, days - FADE_AFTER_DAYS)));
}
export const tierOf = (lvl: number) => (lvl >= 85 ? "EXPERT" : lvl >= 50 ? "TRAINED" : lvl >= 25 ? "LEARNING" : "UNTRAINED");
/** How long their work takes, against a fully trained hand: twice as long when green. */
export const paceFactor = (lvl: number) => 2 - Math.min(100, lvl) / 100;
/** The course that would help them next, or null when they are at the top. */
export function nextCourse(lvl: number): Course | null { return COURSES.find((c) => lvl < c.to) ?? null; }
export const inTraining = (h: Pick<Hire, "trainingUntil">, now: number) => (h.trainingUntil ?? 0) > now;
/** Someone the game should remind you about. */
export const needsTraining = (h: Hire, now: number) => !inTraining(h, now) && levelOf(h, now) < 50;
/** The finished course lands. */
export function finishTraining(h: Hire, now: number): Hire {
  if (!h.trainingUntil || h.trainingUntil > now) return h;
  const c = COURSES.find((x) => x.id === h.trainingCourse);
  return { ...h, trainingUntil: undefined, trainingCourse: undefined, trained: Math.max(levelOf(h, now), c?.to ?? 50), trainedAt: now };
}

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

export function levelOf(h: Pick<Hire, "trained" | "trainedAt" | "hiredAt" | "workedHours">, now: number): number {
  const base = h.trained ?? START_LEVEL;
  const days = (now - (h.trainedAt ?? h.hiredAt)) / 86_400_000;
  const fade = hasPerk(h, "steady") ? 0.5 : 1;
  return Math.max(0, Math.round(base - Math.max(0, days - FADE_AFTER_DAYS) * fade));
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

/**
 * NPCs train them if you don't (user, Dec 19: "training can be conducted by NPCs; players don't train their employees,
 * NPCs will eventually do it"): one night green (user: "try 1 night") and a NIGHT SCHOOL trainer comes to the office and brings them to
 * TRAINED; ten days short of the top and the next course is run on site too. Free, but slow.
 */
export const NPC_TRAIN_AFTER_DAYS = [1, 10] as const; // user, Dec 19: "try 1 night"
export function npcTrain(h: Hire, now: number): Hire {
  if (inTraining(h, now)) return h;
  const lvl = levelOf(h, now);
  const since = (now - (h.trainedAt ?? h.hiredAt)) / 86_400_000;
  if (lvl < 50 && since >= NPC_TRAIN_AFTER_DAYS[0]) return { ...h, trained: 50, trainedAt: now };
  if (lvl < 100 && lvl >= 50 && since >= NPC_TRAIN_AFTER_DAYS[1]) return { ...h, trained: 100, trainedAt: now };
  return h;
}

/**
 * Trainees (user, Dec 19: "the trainees will have limited assistant shifts and eventually become a replacement if an
 * emergency takes place"): every office with a front desk carries one trainee who works a short assistant shift
 * (10 AM to 2 PM), learns as they go, covers the desk while a receptionist is away at training, and steps onto any desk
 * leg that falls empty (someone quits, is let go, or goes unpaid).
 */
export const TRAINEE_FROM = 10, TRAINEE_TO = 14;
export const TRAINEE_WAGE = 60;
export const traineeOnShift = (hour: number) => hour >= TRAINEE_FROM && hour < TRAINEE_TO;

/**
 * Staff levels (user, Dec 19: "a level system for NPCs as well where they level up and the focus is working more
 * efficiently with perks"). Every hour on shift is experience; level = 1 + √(hours ÷ 4), up to 10 (4 hours to level 2,
 * 16 to 3, 36 to 4, a week of full shifts about 5). Each level makes their work 5% quicker, and perks unlock on the way.
 */
export type PerkId = "quick" | "steady" | "thrifty" | "phone" | "mentor";
export const PERKS: ReadonlyArray<{ id: PerkId; at: number; name: string; what: string }> = [
  { id: "quick", at: 2, name: "QUICK HANDS", what: "desk work 10% quicker" },
  { id: "steady", at: 3, name: "STEADY", what: "skills fade half as fast" },
  { id: "thrifty", at: 5, name: "THRIFTY", what: "courses at half price" },
  { id: "phone", at: 7, name: "PHONE MANNER", what: "answers every call" },
  { id: "mentor", at: 9, name: "MENTOR", what: "the trainee learns from them" },
];
export const MAX_STAFF_LEVEL = 10;
export const staffLevel = (h: Pick<Hire, "workedHours">) => Math.min(MAX_STAFF_LEVEL, 1 + Math.floor(Math.sqrt((h.workedHours ?? 0) / 4)));
export const hasPerk = (h: Pick<Hire, "workedHours">, id: PerkId) => staffLevel(h) >= (PERKS.find((p) => p.id === id)?.at ?? 99);
export const perksOf = (h: Pick<Hire, "workedHours">) => PERKS.filter((p) => staffLevel(h) >= p.at);
/** How long their work takes against the base: training and level together (never under 40%). */
export function workPace(h: Hire, now: number): number {
  const lvl = staffLevel(h);
  return Math.max(0.4, paceFactor(levelOf(h, now)) * (1 - 0.05 * (lvl - 1)) * (hasPerk(h, "quick") ? 0.9 : 1));
}
export const coursePrice = (h: Hire, price: number) => (hasPerk(h, "thrifty") ? Math.round(price / 2) : price);

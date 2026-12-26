/**
 * Terminal models (user, Dec 18: "the terminal desks are exactly what people use to work and must be able to access all
 * sim life functions and work functions of our widgets inside, ASCII style"; "these terminals are expensive and should be
 * extra with the original floor plan; different models exist with different styles and perks").
 * Layouts never include a terminal: each one is bought at VOLTAGE ALLEY, waits in the B1 warehouse and is installed on a
 * desk (the TERMINAL STATION stands on its own). Model names are working names; the user can rename any.
 */
import type { PieceType } from "./build";

/** What a terminal can open. Every model has LIFE; better ones add the rest. */
export type TermApp = "status" | "money" | "case" | "body" | "skills" | "standing" | "deals" | "map" | "jobs" | "messages" | "calendar" | "pablo" | "prime" | "market" | "net" | "office" | "comms" | "leave" | "hustle" | "quests" | "court";
export const APP_LABEL: Record<TermApp, string> = {
  status: "STATUS", money: "MONEY", case: "SUITCASE", body: "BODY", skills: "SKILL CABINET", standing: "STANDING", deals: "DEALS", map: "TOWER MAP",
  jobs: "CLASSIFIEDS", messages: "MESSAGES", calendar: "CALENDAR", pablo: "PABLO AI", prime: "PABLO PRIME", market: "MARKET", net: "NET", office: "MONITOR", comms: "STATIC", leave: "CALL IT A DAY", hustle: "HUSTLE", quests: "QUESTS & PARTY", court: "SHADOW COURT",
};
const LIFE: TermApp[] = ["hustle", "quests", "office", "comms", "status", "money", "case", "body", "skills", "standing", "deals", "court", "map", "net", "leave"];
const WORK: TermApp[] = ["jobs", "messages", "calendar"];

export type TermModel = {
  /** the piece bought and stored in the warehouse */
  piece: PieceType;
  /** the desk it makes when installed (the station stands alone) */
  desk: PieceType | null;
  name: string;
  price: number;
  /** phosphor colour of the screen and its type */
  ink: string;
  glow: string;
  tagline: string;
  apps: TermApp[];
  /** work done at it pays this much more */
  payBonus: number;
  /** experience earned while working at it */
  xpBonus: number;
  /** PABLO PRIME requests from it cost this share of the usual fee */
  primeFee: number;
  /** not in any shop: only the family sells it, for cash */
  blackMarket?: boolean;
};

export const TERMINALS: readonly TermModel[] = [
  { piece: "terminal", desk: "deskterm", name: "BEIGE 80", price: 6500, ink: "#35ff6a", glow: "rgba(53,255,106,.35)", tagline: "GREEN PHOSPHOR · THE BASICS OF LIFE", apps: [...LIFE], payBonus: 0, xpBonus: 0, primeFee: 1 },
  { piece: "termamber", desk: "deskamber", name: "AMBERLINE 2", price: 18000, ink: "#ffb347", glow: "rgba(255,179,71,.35)", tagline: "AMBER SCREEN · LIFE AND WORK · JOBS PAY +10%", apps: [...LIFE, ...WORK], payBonus: 0.1, xpBonus: 0, primeFee: 1 },
  { piece: "termcyan", desk: "deskcyan", name: "KESTREL 9", price: 42000, ink: "#5ff2ff", glow: "rgba(95,242,255,.35)", tagline: "CYAN TRINITRON · PABLO AI ON THE LINE · +10% PAY, +15% XP", apps: [...LIFE, ...WORK, "pablo"], payBonus: 0.1, xpBonus: 0.15, primeFee: 1 },
  // a collector's edition (user, Dec 18: "a Fallout anniversary model"; trademarked names stay out: working name)
  { piece: "termatomic", desk: "deskatomic", name: "ATOMIC ANNIVERSARY", price: 60000, ink: "#9dff57", glow: "rgba(157,255,87,.38)", tagline: "1950s ATOMIC CASE · LIME SCREEN · COLLECTOR'S EDITION · +10% PAY, +30% XP", apps: [...LIFE, ...WORK, "pablo", "market"], payBonus: 0.1, xpBonus: 0.3, primeFee: 1 },
  { piece: "console", desk: null, name: "TERMINAL STATION", price: 95000, ink: "#ff5fd2", glow: "rgba(255,95,210,.35)", tagline: "1950s MAINFRAME · EVERYTHING · +20% PAY, +25% XP, PRIME AT HALF", apps: [...LIFE, ...WORK, "pablo", "prime", "market"], payBonus: 0.2, xpBonus: 0.25, primeFee: 0.5 },
  // the black market model (user, Dec 18: "a black market one called the Night City Edition"; working name): only the
  // family sells it, cash only, to associates; off the books, so jobs pay the most but nothing teaches you
  { piece: "termblack", desk: "deskblack", name: "LOW CITY EDITION", price: 75000, ink: "#ff4040", glow: "rgba(255,64,64,.4)", tagline: "BLACK MARKET · RED SCREEN · OFF THE BOOKS · +30% PAY, PRIME AT HALF", apps: [...LIFE, ...WORK, "pablo", "prime", "market"], payBonus: 0.3, xpBonus: 0, primeFee: 0.5, blackMarket: true },
];

/** The model behind a placed piece: a desk with its terminal, or the station. */
export function modelOf(type: string): TermModel | null {
  return TERMINALS.find((m) => m.desk === type || m.piece === type) ?? null;
}
export const isTerminalPiece = (type: string) => TERMINALS.some((m) => m.piece === type && m.desk);
export const isDeskType = (type: string) => type === "desk" || TERMINALS.some((m) => m.desk === type);

/** The best model you are standing beside, for the work perks. */
export function bestModel(types: string[]): TermModel | null {
  let best: TermModel | null = null;
  for (const t of types) { const m = modelOf(t); if (m && (!best || m.price > best.price)) best = m; }
  return best;
}

/** The model a world prop shows, from its sprite. */
export function modelBySprite(sprite: string): TermModel | null {
  if (sprite.startsWith("console-1950")) return TERMINALS.find((m) => m.piece === "console") ?? null;
  if (!sprite.startsWith("desk-terminal")) return null;
  const tail = sprite.slice("desk-terminal".length).replace(/^-/, "");
  return TERMINALS.find((m) => m.desk && (tail ? m.piece === `term${tail}` : m.piece === "terminal")) ?? null;
}

export const BLACK_MARKET_TERMINAL = TERMINALS.find((m) => m.blackMarket)!;

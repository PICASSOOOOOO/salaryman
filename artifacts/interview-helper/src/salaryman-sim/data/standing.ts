/**
 * Standing with the tower's factions (user, Dec 17: the yakuza "can be ally or an enemy, considered a faction. Same as
 * the suits. Same as the citizens. Same as the replicants."). Each faction thinks of you somewhere from -100 to 100:
 * ENEMY, WARY, NEUTRAL, FRIENDLY, ALLY. Where you come from sets the start; what you do moves it. Saved with the save.
 *
 * The yakuza, headed by Pablo's half brother, work extortion, collections, blackmail and muscle. They go after
 * criminals and the connected: anyone with a record on file, and anyone working a building crew.
 */
import type { Origin } from "./origins";
import { priceNow } from "./pablo-corp";

export type StandingFaction = "yakuza" | "suits" | "citizens" | "replicants";
export const STANDING_FACTIONS: ReadonlyArray<{ id: StandingFaction; name: string; who: string }> = [
  { id: "yakuza", name: "YAKUZA", who: "Pablo's half brother's family: extortion, collections, blackmail, muscle" },
  { id: "suits", name: "SUITS", who: "management, the bank, the money upstairs" },
  { id: "citizens", name: "CITIZENS", who: "the shops, the crews, the families who live here" },
  { id: "replicants", name: "REPLICANTS", who: "the made, few in the building, slow to trust" },
];
export type Standing = Record<StandingFaction, number>;
export const STANDING_KEY = "salaryman.sim.standing";
const clamp = (n: number) => Math.max(-100, Math.min(100, Math.round(n)));
/** Where you come from sets where you start. */
export function startStanding(o: Origin): Standing {
  const s: Standing = { yakuza: 0, suits: 0, citizens: 0, replicants: 0 };
  if (o.faction === "suit") { s.suits += 20; s.citizens -= 5; }
  if (o.faction === "citizen") { s.citizens += 20; }
  if (o.faction === "outlander") { s.yakuza += 10; s.suits -= 10; }
  if (o.body === "replicant") { s.replicants += 30; s.citizens -= 10; }
  return s;
}
export function loadStanding(o: Origin): Standing {
  try {
    const raw = JSON.parse(localStorage.getItem(STANDING_KEY) ?? "null") as Partial<Standing> | null;
    if (!raw) return startStanding(o);
    const base = startStanding(o);
    for (const f of STANDING_FACTIONS) if (typeof raw[f.id] === "number") base[f.id] = clamp(raw[f.id]!);
    return base;
  } catch { return startStanding(o); }
}
export function saveStanding(s: Standing): void { try { localStorage.setItem(STANDING_KEY, JSON.stringify(s)); } catch { /* private mode */ } }
export const shift = (s: Standing, d: Partial<Standing>): Standing => ({ yakuza: clamp(s.yakuza + (d.yakuza ?? 0)), suits: clamp(s.suits + (d.suits ?? 0)), citizens: clamp(s.citizens + (d.citizens ?? 0)), replicants: clamp(s.replicants + (d.replicants ?? 0)) });
/**
 * Relationships are business terms (user, Dec 17: "war should be established and labeled as active competitors, or
 * competitors, or violent competitors; or partners, associates, colleagues"). VIOLENT COMPETITORS is war. PARTNERS
 * means you are partners in that faction's NPC businesses and draw a share of their income (PARTNER_INCOME).
 */
export type StandingLabel = "VIOLENT COMPETITORS" | "ACTIVE COMPETITORS" | "COMPETITORS" | "NEUTRAL" | "COLLEAGUES" | "ASSOCIATES" | "PARTNERS";
export const labelOf = (n: number): StandingLabel => (n <= -60 ? "VIOLENT COMPETITORS" : n <= -30 ? "ACTIVE COMPETITORS" : n <= -10 ? "COMPETITORS" : n < 15 ? "NEUTRAL" : n < 35 ? "COLLEAGUES" : n < 60 ? "ASSOCIATES" : "PARTNERS");
/** War: violent competitors. */
export const atWar = (n: number) => labelOf(n) === "VIOLENT COMPETITORS";
const tier = (n: number, t: [number, number, number, number, number, number, number]) => {
  const i = ["VIOLENT COMPETITORS", "ACTIVE COMPETITORS", "COMPETITORS", "NEUTRAL", "COLLEAGUES", "ASSOCIATES", "PARTNERS"].indexOf(labelOf(n));
  return t[i];
};
/** Partners draw a share of the faction's NPC businesses every hour (yakuza rackets, the bank, the shops, the made trades). */
export const PARTNER_INCOME: Record<StandingFaction, { perHour: number; from: string }> = {
  yakuza: { perHour: 90, from: "A CUT OF THE FAMILY'S PROTECTION AND COLLECTIONS" },
  suits: { perHour: 120, from: "A SHARE OF BANCO OMBRA'S INTEREST" },
  citizens: { perHour: 70, from: "A SHARE OF THE LOBBY SHOPS' TAKINGS" },
  replicants: { perHour: 60, from: "A SHARE OF THE REPLICANT MECHANICS' TRADE" },
};

/** What moves standing. */
export const STANDING_EVENTS = {
  pickpocketCaught: { citizens: -8, yakuza: 4 } as Partial<Standing>,
  crewJob: { citizens: 2 } as Partial<Standing>,
  loanPaidOnTime: { suits: 2 } as Partial<Standing>,
  artificialHeart: { replicants: 15 } as Partial<Standing>,
  paidProtection: { yakuza: 10, suits: -3 } as Partial<Standing>,
  yakuzaJob: { yakuza: 15, citizens: -6, suits: -4 } as Partial<Standing>,
  blackmailJob: { yakuza: 18, citizens: -10, suits: -6 } as Partial<Standing>,
  refusedYakuza: { yakuza: -20, citizens: 3 } as Partial<Standing>,
  beatEnforcer: { yakuza: -25, citizens: 5 } as Partial<Standing>,
};

/** Is the player someone the yakuza go after: a record on file, or working a building crew. */
/** The family comes for the criminal and the connected; at war, they come for you regardless. Partners are left alone. */
export const yakuzaTarget = (offenses: number, onCrew: boolean, s: Standing) => labelOf(s.yakuza) !== "PARTNERS" && (offenses > 0 || onCrew || atWar(s.yakuza));
/** How often an enforcer comes round: every two hours, sooner the worse they think of you. */
export const enforcerEveryMs = (s: Standing) => tier(s.yakuza, [30, 60, 90, 120, 150, 180, 240]) * 60_000;
/** Protection: 5% of what you carry and keep in the bank, at least ƒ100. */
export const protectionFee = (cash: number, bank: number) => Math.max(100, Math.round((cash + bank) * 0.05));
/** A collections run for the family pays this, once an hour. */
export const YAKUZA_JOB_PAY = 300;
/** A blackmail run pays more, and costs more standing with the citizens and the suits. */
export const BLACKMAIL_PAY = 600;

/** Shops are citizens: friends pay less, the people they distrust pay more (user, Dec 17: standing works both ways). */
export function priceFactor(citizens: number): number {
  return tier(citizens, [1.4, 1.2, 1.1, 1, 0.95, 0.9, 0.8]);
}
/** Shop prices move with the market (live bitcoin and the tower's inflation) and with your standing with the citizens. */
export const shopPrice = (price: number, citizens: number) => Math.max(1, Math.round(price * priceNow() * priceFactor(citizens)));
/** The bank is the suits: their standing moves the rate you are offered. */
export function aprFactor(suits: number): number {
  return tier(suits, [1.35, 1.2, 1.1, 1, 0.95, 0.9, 0.8]);
}
/** Security answers to the suits: the less the suits trust you, the harder it is to talk your way out. */
export function securityTrust(suits: number): number {
  return tier(suits, [0.55, 0.7, 0.85, 1, 1.05, 1.1, 1.2]);
}

/**
 * The black market (user, Dec 18: "black market dealers that sell drugs and weapons"; Dec 17: drugs are fictional, with
 * addiction, withdrawal, dealers under the family, busts and recovery; no real-world details). Every name here is a
 * working name until the user names them. Each one is a short lift with a crash after it, and every dose builds a habit:
 * three doses inside two days make you hooked, and going without for two hours brings withdrawal (a slow drain on your
 * hearts) until a day clean or another dose. DETOX at Lumen Care Clinic (data/medicine.ts) ends it at once.
 */
export type DrugEffect = { pace?: number; focus?: boolean; iron?: boolean; steady?: boolean };
export type Drug = { name: string; price: number; minutes: number; effect: DrugEffect; note: string; crashQuarters: number };
export const DRUGS: Record<string, Drug> = {
  "VOLTA": { name: "VOLTA", price: 180, minutes: 10, effect: { pace: 0.7 }, note: "FAST FEET · 10 MIN · CRASH AFTER", crashQuarters: 2 },
  "HALO DUST": { name: "HALO DUST", price: 260, minutes: 15, effect: { focus: true }, note: "SHARP MIND +XP · 15 MIN · CRASH AFTER", crashQuarters: 3 },
  "IRONBLOOM": { name: "IRONBLOOM", price: 340, minutes: 10, effect: { iron: true }, note: "FEEL NO PAIN · 10 MIN · CRASH AFTER", crashQuarters: 4 },
  "QUIET": { name: "QUIET", price: 150, minutes: 30, effect: { steady: true }, note: "NOTHING TIRES YOU · 30 MIN · HOOKS FAST", crashQuarters: 1 },
};
export const drugByName = (name: string): Drug | undefined => DRUGS[name];

export const HABIT_KEY = "salaryman.sim.habit";
export type Habit = { doses: number[]; lastDose: number };
export const HOOK_DOSES = 3, HOOK_WINDOW = 48 * 3_600_000, WITHDRAWAL_AFTER = 2 * 3_600_000, CLEAN_AFTER = 24 * 3_600_000;
export function loadHabit(): Habit { try { const h = JSON.parse(localStorage.getItem(HABIT_KEY) ?? "null") as Habit | null; return h && Array.isArray(h.doses) ? h : { doses: [], lastDose: 0 }; } catch { return { doses: [], lastDose: 0 }; } }
export function saveHabit(h: Habit): void { try { localStorage.setItem(HABIT_KEY, JSON.stringify(h)); } catch { /* private mode */ } }
export const dose = (h: Habit, now: number): Habit => ({ doses: [...h.doses.filter((t) => now - t < HOOK_WINDOW), now], lastDose: now });
export const hooked = (h: Habit, now: number) => h.doses.filter((t) => now - t < HOOK_WINDOW).length >= HOOK_DOSES || (h.doses.length >= HOOK_DOSES && now - h.lastDose < CLEAN_AFTER);
/** withdrawal: hooked, two hours without, not yet a day clean */
export const inWithdrawal = (h: Habit, now: number) => h.doses.length >= HOOK_DOSES && now - h.lastDose > WITHDRAWAL_AFTER && now - h.lastDose < CLEAN_AFTER;

/** the dealers: the family's people, after dark in the lobby's back walkways and on the family's floor at any hour */
export const DEALER_MIN_YAKUZA = 15;
export const dealerOut = (hour: number) => hour >= 20 || hour < 4;
export const DEALER_LINES = ["Keep your voice down.", "Cash. Only cash.", "You didn't get it from me."];

/** busts: a drug held in hand within 3 tiles of security is taken and fined (at market price), once per 10 minutes */
export const BUST_FINE = 500;

/** the dealers by name (working names, renamable): each works set spots and hours, the same for every player */
export type Dealer = { name: string; line: string; temper: string };
export const DEALERS: Dealer[] = [
  { name: "ROOK", line: "Make it quick. I don't stand still long.", temper: "stern" },
  { name: "VESPER", line: "You look like you need something to get through the night.", temper: "warm" },
  { name: "TALLY", line: "Everything's counted. Don't make me count you.", temper: "blunt" },
  { name: "MOTH", line: "Lights draw people. I stay out of them.", temper: "shy" },
];
/** who works a spot now: the family's table has a day and a night dealer; the lobby's two corners rotate night by night */
export function dealerAt(spot: string, at: Date): Dealer {
  const h = at.getHours();
  if (spot === "dealer-09") return DEALERS[h >= 4 && h < 20 ? 0 : 2];
  const night = Math.floor((at.getTime() - (h < 4 ? 86_400_000 : 0)) / 86_400_000);
  const pair = night % 2 === 0 ? [1, 3] : [3, 1];
  return DEALERS[spot === "dealer-01w" ? pair[0] : pair[1]];
}

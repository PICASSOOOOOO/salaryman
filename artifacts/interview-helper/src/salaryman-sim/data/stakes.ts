/**
 * Stakes in NPC businesses (user, Dec 17: "partners means we are partners in NPC businesses for extra income"; outside
 * money is needed for investment): at any shop counter a player can buy a stake in the business. Each stake pays a
 * share of the shop's takings into the bank every hour and makes the citizens think better of you. Stakes are kept
 * per shop and saved with the account save.
 */
export const STAKES_KEY = "salaryman.sim.stakes";
export type Stakes = Record<string, number>; // shop name -> ƒ invested
export const STAKE_SIZES = [2_000, 10_000] as const;
/** 0.2% of the stake an hour: a stake pays itself back in about three weeks of real time. */
export const STAKE_RATE_PER_HOUR = 0.002;
/** Most a player can hold in one business. */
export const STAKE_CAP = 50_000;
export function loadStakes(): Stakes {
  try {
    const o = JSON.parse(localStorage.getItem(STAKES_KEY) ?? "{}") as Record<string, unknown>;
    const out: Stakes = {};
    for (const [k, v] of Object.entries(o)) if (typeof v === "number" && v > 0) out[k] = Math.min(STAKE_CAP, v);
    return out;
  } catch { return {}; }
}
export function saveStakes(s: Stakes): void { try { localStorage.setItem(STAKES_KEY, JSON.stringify(s)); } catch { /* private mode */ } }
export const addStake = (s: Stakes, shop: string, amount: number): Stakes => ({ ...s, [shop]: Math.min(STAKE_CAP, (s[shop] ?? 0) + amount) });
/** What all stakes pay in an hour. */
export const stakesPerHour = (s: Stakes) => Math.round(Object.values(s).reduce((n, v) => n + v * STAKE_RATE_PER_HOUR, 0));
/** Citizens' standing for a stake: +4 for every ƒ2,000. */
export const stakeStanding = (amount: number) => Math.round((amount / 2_000) * 4);

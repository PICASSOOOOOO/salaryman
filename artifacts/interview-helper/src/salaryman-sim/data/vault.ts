/**
 * Banco Ombra's vault (user, Dec 23: "the bank should have a vault as well"): a walk-in strongroom behind the teller's
 * counter with a round steel door. Buy a safe deposit box once at the teller and the door knows you. What is in the box is
 * out of everyone's reach: no pickpocket, no drill, no autopay, nothing dropped when you die. It earns nothing either.
 */
export const VAULT_KEY = "salaryman.sim.vault";
/** The keycard a box holder carries for the vault door. */
export const VAULT_LOCK = "vault";
/** Once, before the cost strain and the market. */
export const BOX_FEE = 1500;
export const BOX_CAP = 250_000;
export const BOX_ITEMS = 12;
export type DepositBox = { owned: boolean; fiat: number; items: string[] };
export function loadBox(): DepositBox {
  try {
    const v = JSON.parse(localStorage.getItem(VAULT_KEY) ?? "null") as Partial<DepositBox> | null;
    return { owned: v?.owned === true, fiat: Number.isFinite(v?.fiat) && v!.fiat! > 0 ? v!.fiat! : 0, items: Array.isArray(v?.items) ? v!.items!.filter((s): s is string => typeof s === "string").slice(0, BOX_ITEMS) : [] };
  } catch { return { owned: false, fiat: 0, items: [] }; }
}
export function saveBox(b: DepositBox): void { try { localStorage.setItem(VAULT_KEY, JSON.stringify(b)); } catch { /* blocked */ } }
/** Litter and other people's freight don't go in a bank vault; neither do the keys of a ride you still use. */
export const boxTakes = (item: string, rides: readonly string[] = []): boolean => item !== "TRASH" && !item.startsWith("CRATE FOR") && !rides.includes(item);

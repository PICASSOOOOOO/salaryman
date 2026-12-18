/**
 * Water (user, Dec 18: "free water should only be in offices you own, or if you're a customer in a shop and they have
 * it; carefully placed water coolers in the public should cost money; there should be a distinction between clean water,
 * spring water, purified water, dirty water and irradiated water").
 *
 * Coolers: one in a suite you hold is free; one in a shop (the clinic's waiting room) is free to that shop's customers
 * (anyone who bought there in the last two hours); the few public PAY COOLERS by the lounges charge per sip or refill.
 * Grades: what each does when you drink it. Dirty and irradiated water quench thirst but can poison you.
 */
export type WaterGrade = "CLEAN" | "SPRING" | "PURIFIED" | "DIRTY" | "IRRADIATED";
export const WATER: Record<WaterGrade, { label: string; regen: string; poisonChance: number; poison: number; note: string }> = {
  CLEAN: { label: "CLEAN WATER", regen: "WATER BOTTLE", poisonChance: 0, poison: 0, note: "+12 PTS/S · 30S" },
  SPRING: { label: "SPRING WATER", regen: "SPRING", poisonChance: 0, poison: 0, note: "+16 PTS/S · 35S · THE GOOD STUFF" },
  PURIFIED: { label: "PURIFIED WATER", regen: "PURIFIED", poisonChance: 0, poison: 0, note: "+14 PTS/S · 30S" },
  DIRTY: { label: "DIRTY WATER", regen: "DIRTY", poisonChance: 0.4, poison: 15, note: "+8 PTS/S · 20S · MAY MAKE YOU SICK" },
  IRRADIATED: { label: "IRRADIATED WATER", regen: "IRRADIATED", poisonChance: 1, poison: 30, note: "+10 PTS/S · 20S · IT GLOWS" },
};
/** A public pay cooler's price per sip or refill, before the price level. */
export const PAY_COOLER_FIAT = 10;
/** How long a purchase makes you a shop's customer. */
export const CUSTOMER_MS = 2 * 3_600_000;
/** Which shop a cooler belongs to, by its prop id (none: public or your own). */
export const COOLER_SHOP: Record<string, string> = { "clinic-cooler": "Lumen Care Clinic" };
export const isPayCooler = (id: string) => id.startsWith("paycooler-");
/** The grade of a bottled water item, by name. */
export function gradeOfItem(name: string): WaterGrade | null {
  if (/SPRING WATER/.test(name)) return "SPRING";
  if (/PURIFIED|CLEARLINE/.test(name)) return "PURIFIED";
  if (/IRRADIATED|GLOW WATER/.test(name)) return "IRRADIATED";
  if (/DIRTY|UNFILTERED/.test(name)) return "DIRTY";
  if (name === "WATER BOTTLE") return "CLEAN";
  return null;
}

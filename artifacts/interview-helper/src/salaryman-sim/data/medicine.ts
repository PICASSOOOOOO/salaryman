/**
 * Lumen Care Clinic's front counter: medicine for stamina, short buffs, and the IV drip (lie in a ward bed and the
 * doctors put you on fluids). Prices are in ƒ, paid from cash. A buff lasts in real minutes.
 */
export type Buff = "steady" | "focus" | "iron";
export type Medicine = {
  id: string;
  name: string;
  price: number;
  /** quarter hearts restored on use */
  quarters?: number;
  /** a buff and how long it lasts, in minutes */
  buff?: { kind: Buff; minutes: number };
  /** what it does, one short line */
  note: string;
  /** stops bleeding (see data/body.ts) */
  stopsBleeding?: boolean;
  /** ends withdrawal and clears a black-market habit (see data/drugs.ts) */
  detox?: boolean;
  /** sets hurt legs and feet: +40 to each (see legFactor in data/body.ts) */
  mendsLegs?: boolean;
};

export const MEDICINE: readonly Medicine[] = [
  { id: "electrolytes", name: "ELECTROLYTES", price: 120, quarters: 4, note: "+1 HEART · QUENCHES THIRST" },
  { id: "stamina-tabs", name: "STAMINA TABS", price: 250, quarters: 8, note: "+2 HEARTS" },
  { id: "steady", name: "STEADY", price: 400, buff: { kind: "steady", minutes: 30 }, note: "WORK TIRES YOU HALF AS FAST · 30 MIN" },
  { id: "focus", name: "FOCUS", price: 600, buff: { kind: "focus", minutes: 30 }, note: "+25% XP · 30 MIN" },
  { id: "iron", name: "IRON SKIN", price: 800, buff: { kind: "iron", minutes: 20 }, note: "TAKE HALF DAMAGE · 20 MIN" },
  { id: "bandage", name: "BANDAGE", price: 150, stopsBleeding: true, note: "STOPS BLEEDING" },
  { id: "splint", name: "SPLINT", price: 300, mendsLegs: true, note: "SETS A HURT LEG · STOPS THE LIMP" },
  { id: "detox", name: "DETOX", price: 2000, quarters: 2, detox: true, note: "ENDS WITHDRAWAL · CLEARS THE HABIT" },
];

export const medicineByName = (name: string) => MEDICINE.find((m) => m.name === name);

/** The IV drip: a doctor puts you on fluids in a ward bed. Full hearts after the drip runs (real time). */
/** Health care costs ten times what it did (user, Dec 17: "health care is too cheap"). */
export const IV_FIAT = 1500;
export const IV_SECONDS = 90;

export const BUFF_LABEL: Record<Buff, string> = { steady: "STEADY", focus: "FOCUS", iron: "IRON SKIN" };

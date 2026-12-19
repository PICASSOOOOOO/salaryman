/**
 * The body. Exhaustion (stamina, the hearts) only ever knocks you out; this is what kills you.
 * Parts and organs run 0-100. Blood runs 0-100 (100 = a full 5 litres).
 * You die only a few ways: blood loss, blunt force, a broken neck, poison, an organ that fails, or natural causes.
 */
export type PartId = "head" | "neck" | "torso" | "leftArm" | "rightArm" | "leftHand" | "rightHand" | "leftLeg" | "rightLeg" | "leftFoot" | "rightFoot";
export type OrganId = "brain" | "heart" | "lungs" | "liver" | "kidneys";
export type DamageKind = "blunt" | "sharp" | "gunshot" | "poison";

export type Body = {
  parts: Record<PartId, number>;
  organs: Record<OrganId, number>;
  blood: number;
  /** Blood lost per minute while open wounds bleed; clots down on its own. */
  bleed: number;
  /** Poison in the blood, 0-100; it works through the liver and kidneys. */
  poison: number;
  /** What did the most recent serious harm, for the cause of death. */
  lastKind?: DamageKind;
  lastDrinkAt: number;
  lastMealAt: number;
};

export const PART_LABEL: Record<PartId, string> = {
  head: "HEAD", neck: "NECK", torso: "TORSO", leftArm: "LEFT ARM", rightArm: "RIGHT ARM", leftHand: "LEFT HAND", rightHand: "RIGHT HAND",
  leftLeg: "LEFT LEG", rightLeg: "RIGHT LEG", leftFoot: "LEFT FOOT", rightFoot: "RIGHT FOOT",
};
export const ORGAN_LABEL: Record<OrganId, string> = { brain: "BRAIN", heart: "HEART", lungs: "LUNGS", liver: "LIVER", kidneys: "KIDNEYS" };

const PARTS = Object.keys(PART_LABEL) as PartId[];
const ORGANS = Object.keys(ORGAN_LABEL) as OrganId[];

export function freshBody(now = Date.now()): Body {
  return {
    parts: Object.fromEntries(PARTS.map((p) => [p, 100])) as Record<PartId, number>,
    organs: Object.fromEntries(ORGANS.map((o) => [o, 100])) as Record<OrganId, number>,
    blood: 100, bleed: 0, poison: 0, lastDrinkAt: now, lastMealAt: now,
  };
}

/** Where a blow lands, by weight: mostly the torso and arms, the head now and then, the neck rarely. */
const HIT_WEIGHTS: Array<[PartId, number]> = [
  ["torso", 32], ["head", 12], ["neck", 3], ["leftArm", 10], ["rightArm", 10], ["leftHand", 4], ["rightHand", 4],
  ["leftLeg", 9], ["rightLeg", 9], ["leftFoot", 3], ["rightFoot", 4],
];
/** Organs behind each part, and the share of a blow that reaches them. */
const BEHIND: Partial<Record<PartId, Array<[OrganId, number]>>> = {
  head: [["brain", 0.45]],
  torso: [["heart", 0.12], ["lungs", 0.22], ["liver", 0.16], ["kidneys", 0.12]],
};

export type Wound = { part: PartId; damage: number; organ?: OrganId; bleeding: boolean };

/**
 * One blow. `quarters` is the combat damage (quarter hearts); each quarter is about 9 points on the part hit.
 * Blunt hits bruise and break; sharp hits and gunshots cut and bleed; a hit through a part can reach the organ behind it.
 */
export function hitBody(body: Body, quarters: number, kind: DamageKind, rnd: () => number = Math.random): Wound | null {
  if (quarters <= 0) return null;
  let r = rnd() * HIT_WEIGHTS.reduce((s, [, w]) => s + w, 0);
  let part: PartId = "torso";
  for (const [p, w] of HIT_WEIGHTS) { r -= w; if (r <= 0) { part = p; break; } }
  const damage = Math.round(quarters * 9 * (kind === "gunshot" ? 1.6 : 1));
  body.parts[part] = Math.max(0, body.parts[part] - damage);
  body.lastKind = kind;
  let organ: OrganId | undefined;
  for (const [o, share] of BEHIND[part] ?? []) {
    if (rnd() < share * (kind === "blunt" ? 0.6 : 1.4)) { organ = o; body.organs[o] = Math.max(0, body.organs[o] - Math.round(damage * (kind === "blunt" ? 0.5 : 0.9))); break; }
  }
  // the brain takes blunt force to the head even without a clean hit
  if (part === "head" && kind === "blunt" && body.parts.head < 40) body.organs.brain = Math.max(0, body.organs.brain - Math.round(damage * 0.3));
  const bleeding = kind === "sharp" || kind === "gunshot" || (kind === "blunt" && damage >= 25);
  if (bleeding) body.bleed += kind === "gunshot" ? damage * 0.25 : kind === "sharp" ? damage * 0.15 : damage * 0.04;
  return { part, damage, organ, bleeding };
}

export function poisonBody(body: Body, amount: number) {
  body.poison = Math.min(100, body.poison + amount);
  body.lastKind = "poison";
}

/**
 * Time passes (`minutes` of real time): wounds bleed and slowly clot, poison wears on the liver and kidneys,
 * lungs and heart give out without blood, and whatever is not failing mends a little.
 */
export function tickBody(body: Body, minutes: number) {
  if (minutes <= 0) return;
  body.blood = Math.max(0, body.blood - body.bleed * minutes);
  body.bleed = Math.max(0, body.bleed - 0.35 * minutes);
  if (body.poison > 0) {
    const bite = Math.min(body.poison, 1.5 * minutes);
    body.organs.liver = Math.max(0, body.organs.liver - bite * 0.6);
    body.organs.kidneys = Math.max(0, body.organs.kidneys - bite * 0.4);
    if (body.poison > 60) body.organs.heart = Math.max(0, body.organs.heart - bite * 0.2);
    body.poison = Math.max(0, body.poison - 0.5 * minutes);
  }
  // starved of blood, the heart and brain go too
  if (body.blood < 55) { body.organs.heart = Math.max(0, body.organs.heart - (55 - body.blood) * 0.05 * minutes); body.organs.brain = Math.max(0, body.organs.brain - (55 - body.blood) * 0.03 * minutes); }
  if (body.bleed === 0) body.blood = Math.min(100, body.blood + 0.08 * minutes);
  const mend = 0.05 * minutes;
  for (const p of PARTS) if (body.parts[p] > 0) body.parts[p] = Math.min(100, body.parts[p] + mend);
  for (const o of ORGANS) if (body.organs[o] > 15) body.organs[o] = Math.min(100, body.organs[o] + mend * 0.4);
}

export type CauseOfDeath = "BLOOD LOSS" | "BLUNT FORCE TRAUMA" | "BROKEN NECK" | "POISONING" | "HEART FAILURE" | "BRAIN FAILURE" | "LUNG FAILURE" | "LIVER FAILURE" | "KIDNEY FAILURE" | "NATURAL CAUSES";

/** Null while alive. */
export function causeOfDeath(body: Body): CauseOfDeath | null {
  if (body.parts.neck <= 0) return "BROKEN NECK";
  if (body.blood <= 35) return "BLOOD LOSS";
  if (body.organs.brain <= 0) return body.lastKind === "blunt" ? "BLUNT FORCE TRAUMA" : "BRAIN FAILURE";
  if ((body.organs.liver <= 0 || body.organs.kidneys <= 0) && body.lastKind === "poison") return "POISONING";
  if (body.organs.heart <= 0) return "HEART FAILURE";
  if (body.organs.lungs <= 0) return "LUNG FAILURE";
  if (body.organs.liver <= 0) return "LIVER FAILURE";
  if (body.organs.kidneys <= 0) return "KIDNEY FAILURE";
  if (body.parts.head <= 0 || body.parts.torso <= 0) return "BLUNT FORCE TRAUMA";
  return null;
}

const HOUR = 3_600_000;
/** What you would see on the body screen: the plain-word state of the body, worst first. */
export function conditions(body: Body, now = Date.now(), opts: { stamina?: number; maxStamina?: number; hour?: number } = {}): string[] {
  const out: string[] = [];
  if (body.bleed >= 3) out.push("BLEEDING HEAVILY"); else if (body.bleed > 0.2) out.push("BLEEDING");
  if (body.blood < 70) out.push("LOST A LOT OF BLOOD");
  if (body.poison > 0) out.push(body.poison > 50 ? "BADLY POISONED" : "POISONED");
  for (const o of ORGANS) if (body.organs[o] < 50) out.push(`${ORGAN_LABEL[o]} ${body.organs[o] < 20 ? "FAILING" : "DAMAGED"}`);
  if (body.parts.head < 50) out.push("CONCUSSED");
  if (body.parts.neck < 60) out.push("NECK INJURED");
  for (const p of ["leftArm", "rightArm", "leftLeg", "rightLeg"] as PartId[]) if (body.parts[p] < 25) out.push(`BROKEN ${PART_LABEL[p]}`);
  if (body.parts.leftLeg < 50 || body.parts.rightLeg < 50 || body.parts.leftFoot < 40 || body.parts.rightFoot < 40) out.push("LIMPING");
  // thirst and hunger come on 20% slower (user, Dec 19): thirsty after 7.5 h, parched 20 h; hungry 10 h, starving 25 h
  if (now - body.lastDrinkAt > 7.5 * HOUR) out.push(now - body.lastDrinkAt > 20 * HOUR ? "PARCHED" : "THIRSTY");
  if (now - body.lastMealAt > 10 * HOUR) out.push(now - body.lastMealAt > 25 * HOUR ? "STARVING" : "HUNGRY");
  if (opts.stamina !== undefined && opts.maxStamina) { if (opts.stamina <= opts.maxStamina * 0.25) out.push("EXHAUSTED"); else if (opts.stamina <= opts.maxStamina * 0.5) out.push("TIRED"); }
  if (opts.hour !== undefined && (opts.hour >= 23 || opts.hour < 5)) out.push("SLEEPY");
  return out;
}

/** How hard you can hit with your right (striking) arm and hand, 0.3-1. */
export const strikeFactor = (body: Body) => Math.max(0.3, Math.min(body.parts.rightArm, body.parts.rightHand + 20) / 100);
/** Walking pace multiplier from the legs and feet, 0.45-1. */
export const legFactor = (body: Body) => Math.max(0.45, Math.min(1, (Math.min(body.parts.leftLeg, body.parts.rightLeg) + Math.min(body.parts.leftFoot, body.parts.rightFoot) * 0.5) / 120 + 0.2));

/** Read a saved body back, filling anything missing with healthy values. */
export function parseBody(raw: unknown, now = Date.now()): Body {
  const b = freshBody(now);
  if (!raw || typeof raw !== "object") return b;
  const r = raw as Partial<Body>;
  const num = (v: unknown, d: number) => (typeof v === "number" && Number.isFinite(v) ? Math.max(0, Math.min(100, v)) : d);
  for (const p of PARTS) b.parts[p] = num(r.parts?.[p], 100);
  for (const o of ORGANS) b.organs[o] = num(r.organs?.[o], 100);
  b.blood = num(r.blood, 100); b.bleed = num(r.bleed, 0); b.poison = num(r.poison, 0);
  b.lastDrinkAt = typeof r.lastDrinkAt === "number" ? r.lastDrinkAt : now;
  b.lastMealAt = typeof r.lastMealAt === "number" ? r.lastMealAt : now;
  if (r.lastKind) b.lastKind = r.lastKind;
  return b;
}

/** The weapon's kind of harm. */
export const damageKindFor = (weaponId: string): DamageKind => (weaponId === "knife" ? "sharp" : weaponId === "pistol" ? "gunshot" : "blunt");

/**
 * Killed (not passed out): you drop a share of the cash you carry where you fell.
 * 10% the first time, one point more for every death before (so keep your money in the bank).
 */
export const deathDropShare = (priorDeaths: number) => Math.min(1, 0.1 + 0.01 * Math.max(0, priorDeaths));
/** The hospital bill for bringing you back. */
export const REVIVE_FEE_FIAT = 20000;
/** Time in the ICU before you can play again. */
export const REVIVE_LOCK_MS = 30 * 60 * 1000;

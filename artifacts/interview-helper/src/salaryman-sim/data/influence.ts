/**
 * Influence (user, Dec 17: "influence is another system required for success"; made of "everything. Everyone has a
 * shot. It's how you position your house."): one score for your House, built from everything you do in the tower:
 * money, credit, property, stakes in other businesses, your work and title, the people who like you, and how each
 * faction counts you. Nobody starts with it and anyone can build it; it is how you place your House among the others.
 * What it unlocks comes next (see CLAUDE.md).
 */
export type InfluenceInput = {
  netWorth: number;
  credit: number;
  level: number;
  holdsSuite: boolean;
  ownsSuite: boolean;
  /** Your title in an org (OWNER counts most). */
  title?: string | null;
  stakes: number;
  /** Faction standing, -100 to 100 each. */
  standing: Record<string, number>;
  /** People in the tower who feel warm (20+) or close (55+) toward you. */
  warm: number;
  close: number;
  /** Things on your record (theft offenses) cost you standing in polite company. */
  record: number;
};

export type InfluencePart = { label: string; points: number };
export const TIERS = [
  { min: 0, name: "NOBODY" },
  { min: 60, name: "KNOWN" },
  { min: 160, name: "CONNECTED" },
  { min: 320, name: "INFLUENTIAL" },
  { min: 550, name: "POWERFUL" },
  { min: 850, name: "A GREAT HOUSE" },
] as const;

const log10p = (v: number) => Math.log10(Math.max(0, v) + 1);

export function influenceOf(i: InfluenceInput): { score: number; tier: string; next: number | null; parts: InfluencePart[] } {
  const parts: InfluencePart[] = [
    { label: "MONEY", points: Math.round(Math.max(0, log10p(i.netWorth) - 2) * 45) },
    { label: "CREDIT", points: Math.round(Math.max(0, i.credit - 550) / 5) },
    { label: "PROPERTY", points: i.ownsSuite ? 120 : i.holdsSuite ? 50 : 0 },
    { label: "STAKES", points: Math.round(log10p(i.stakes) * 30) },
    { label: "WORK", points: (i.title?.toUpperCase() === "OWNER" ? 90 : i.title ? 30 : 0) + Math.min(60, (i.level - 1) * 4) },
    { label: "PEOPLE", points: i.warm * 4 + i.close * 10 },
    { label: "FACTIONS", points: Math.round(Object.values(i.standing).reduce((a, v) => a + Math.max(0, v), 0) / 2) },
    { label: "RECORD", points: -i.record * 25 },
  ].filter((p) => p.points !== 0);
  const score = Math.max(0, parts.reduce((a, p) => a + p.points, 0));
  let t = 0;
  for (let k = 0; k < TIERS.length; k++) if (score >= TIERS[k].min) t = k;
  return { score, tier: TIERS[t].name, next: TIERS[t + 1]?.min ?? null, parts };
}

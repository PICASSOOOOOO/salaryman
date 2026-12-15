/** The body: physical stats of the person, hands and brains included. Names and starting values are placeholders until play-testing sets them. */
export type StatKey = "attack" | "defense" | "stealth" | "energy" | "tech" | "hands" | "brains";
export type Stats = Record<StatKey, number>;
export const STAT_LABEL: Record<StatKey, string> = {
  attack: "ATTACK", defense: "DEFENSE", stealth: "STEALTH", energy: "ENERGY", tech: "TECH", hands: "HANDS", brains: "BRAINS",
};
/** A poor, slender, rumpled worker: low across the board, a little sharper in the head. Stats grow naturally over time. */
export const PLAYER_START_STATS: Stats = { attack: 1, defense: 1, stealth: 2, energy: 2, tech: 2, hands: 2, brains: 3 };
export const meets = (stats: Stats, need?: { stat: StatKey; min: number }) => !need || stats[need.stat] >= need.min;

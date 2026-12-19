/**
 * Full-service secretaries (user, Dec 19: "all PABLO PRIME users with a real estate slot should have a full service
 * secretary. Different people. Different personalities."). A PRIME player's front desk is staffed by three people of
 * their own (one per leg), made for that player: a name, a face and a manner nobody else in the city shares. Their pay
 * is covered by the PRIME plan. Templates carry the set, so a copied suite gets the same desk team (user, Dec 19).
 */
import { registerPortrait, type PortraitSpec } from "./portraits";
import type { DeskShift, Hire } from "./hires";

export type SecTemper = "warm" | "brisk" | "dry" | "cheerful" | "stern" | "anxious";
export type Secretary = { id: string; name: string; temper: SecTemper; trait: string; face: PortraitSpec };

const FIRST = ["Ines", "Harlan", "Mei", "Otto", "Sabine", "Dario", "Yuna", "Felix", "Noor", "Caspian", "Lotte", "Rafael", "Hana", "Bastian", "Priya", "Emil", "Celeste", "Ivo", "Mina", "Teodor", "Amara", "Jun", "Odette", "Kenji", "Selma", "Rocco", "Ava", "Linus", "Zora", "Mateus", "Ilse", "Tomas"];
const LAST = ["Varga", "Okafor", "Lindqvist", "Moreau", "Tanaka", "Ruiz", "Kowal", "Achebe", "Sato", "Brandt", "Nakamura", "Duval", "Petrov", "Haddad", "Ferreira", "Quist", "Lund", "Abara", "Castell", "Ibsen", "Mori", "Serrano", "Vance", "Holm"];
const TEMPERS: SecTemper[] = ["warm", "brisk", "dry", "cheerful", "stern", "anxious"];
const TRAITS = ["never forgets a name", "keeps a spotless desk", "hums while filing", "reads every memo twice", "knows everyone's gossip", "types faster than anyone", "brings plants in", "always early", "collects stamps", "speaks four languages"];
const SKIN = ["#e2b394", "#d9a882", "#c08a66", "#a87a5a", "#8a5a3a", "#f0c8a8", "#b8876a"];
const HAIR = ["#1c1418", "#3a2630", "#6a4a2a", "#a8845e", "#d8c08a", "#7a1a2a", "#2a3038", "#c8c8c8"];
const STYLES: PortraitSpec["hairStyle"][] = ["bob", "slick", "crop", "bob", "slick"];
const OUTFIT = ["#2a3660", "#3a1a2a", "#1e2e26", "#4a3a5a", "#2a2a30", "#5a2a1a"];
const SHIRT = ["#f0ead8", "#d8e4f0", "#e8d0d8", "#e6e0d0", "#c8d6ee"];
const TIE = ["#b02a3e", "#c9a24a", "#16c6e0", "#ff3df2", "#4a8a5a", undefined];

function hash(s: string): number { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619) >>> 0; return h; }
const pick = <T,>(a: readonly T[], h: number, k: number) => a[(h >>> k) % a.length];

/** This player's own secretary key: random once, saved with the account, so their desk team is theirs alone. */
export function playerKey(): string {
  try {
    let k = localStorage.getItem("salaryman.sim.secKey");
    if (!k) { k = Math.random().toString(36).slice(2, 12); localStorage.setItem("salaryman.sim.secKey", k); }
    return k;
  } catch { return "local"; }
}

/** The secretary for one leg of one desk team. `gen` moves on when one is let go, so a new person takes the leg. */
export function secretaryFor(team: string, leg: DeskShift, gen = 0): Secretary {
  const id = `sec-${team}-${leg}-${gen}`;
  const h = hash(id), g = hash(id + "*");
  const face: PortraitSpec = { skin: pick(SKIN, h, 1), hair: pick(HAIR, h, 4), hairStyle: pick(STYLES, h, 7), outfit: pick(OUTFIT, g, 1), shirt: pick(SHIRT, g, 4), tie: pick(TIE, g, 7), accessory: (g >>> 10) % 4 === 0 ? "glasses" : "none", accessoryColor: "#c9a24a", seed: (h % 10000) / 10000 };
  registerPortrait(id, face);
  return { id, name: `${pick(FIRST, h, 3)} ${pick(LAST, g, 13)}`, temper: TEMPERS[(h >>> 9) % TEMPERS.length], trait: pick(TRAITS, g, 16), face };
}

/** A desk team of three for a player's suite. */
export const teamFor = (team: string, gens: number[] = [0, 0, 0]) => ([0, 1, 2] as DeskShift[]).map((l) => secretaryFor(team, l, gens[l] ?? 0));

export const isSecretary = (h: Pick<Hire, "rosterId">) => h.rosterId.startsWith("sec-");
export function secretaryById(id: string): Secretary | null {
  const m = /^sec-(.+)-([012])-(\d+)$/.exec(id);
  return m ? secretaryFor(m[1], Number(m[2]) as DeskShift, Number(m[3])) : null;
}

/** How they greet you, in their own manner. */
export function deskGreeting(s: Secretary, hour: number, unread: number): string {
  const part = hour < 12 ? "morning" : hour < 17 ? "afternoon" : "evening";
  const msg = unread ? `${unread} message${unread === 1 ? "" : "s"} for you.` : "";
  switch (s.temper) {
    case "warm": return `Good ${part}! ${unread ? `You've got ${unread} waiting, I kept them safe.` : "Everything's calm. Coffee?"}`;
    case "brisk": return `${part[0].toUpperCase()}${part.slice(1)}. ${msg || "Desk's clear."} What's next?`;
    case "dry": return `Oh. You're here. ${unread ? `${unread} message${unread === 1 ? "" : "s"}. Thrilling.` : "Nothing happened. As usual."}`;
    case "cheerful": return `Good ${part}, boss! ${unread ? `${unread} new on the bell!` : "Quiet one so far!"}`;
    case "stern": return `Good ${part}. ${msg || "No messages."} Your schedule is in order.`;
    default: return `Oh, good ${part}. ${unread ? `There ${unread === 1 ? "is" : "are"} ${unread}... I didn't open them.` : "No messages. I checked twice."}`;
  }
}

/** A short line when you stop by, by temper; the trait shows up now and then. */
export function deskAside(s: Secretary, minute: number): string {
  if (minute % 4 === 0) return `(${s.name.split(" ")[0]} ${s.trait}.)`;
  const lines: Record<SecTemper, string[]> = {
    warm: ["Take your time, I've got the phones.", "You look tired. Sit a minute."],
    brisk: ["Calls are logged. Next.", "I'll have it done before you ask."],
    dry: ["Another day in paradise.", "The phone rang. I answered it. Riveting."],
    cheerful: ["Love this office!", "Everyone who walks in gets a smile."],
    stern: ["Nobody gets past this desk without a reason.", "Appointments only. I mean it."],
    anxious: ["Is that... is everything all right?", "I triple-checked the calendar."],
  };
  return lines[s.temper][minute % 2];
}

/** Which desk team staffs a suite, and how far each leg has moved on. Saved per suite; templates copy the team. */
type DeskTeam = { team: string; gens: number[] };
const TEAM_KEY = "salaryman.sim.deskTeams";
function teams(): Record<string, DeskTeam> { try { return JSON.parse(localStorage.getItem(TEAM_KEY) ?? "{}") ?? {}; } catch { return {}; } }
function saveTeams(t: Record<string, DeskTeam>) { try { localStorage.setItem(TEAM_KEY, JSON.stringify(t)); } catch { /* storage blocked */ } }
export function deskTeam(slotId: string): DeskTeam { return teams()[slotId] ?? { team: `${playerKey()}${slotId.replace(/[^a-z0-9]/gi, "")}`, gens: [0, 0, 0] }; }
export function setDeskTeam(slotId: string, team: string): void { const t = teams(); t[slotId] = { team, gens: [0, 0, 0] }; saveTeams(t); }
/** One leg was let go: the next person for that leg takes the desk. */
export function nextOnLeg(slotId: string, leg: DeskShift): void { const t = teams(); const d = t[slotId] ?? deskTeam(slotId); const g = [...d.gens]; g[leg] = (g[leg] ?? 0) + 1; t[slotId] = { ...d, gens: g }; saveTeams(t); }
/** What a PRIME secretary earns a day (user, Dec 19: "they get paid very well"). PABLO PRIME pays it, never the player. */
export const SECRETARY_PAY = 900;

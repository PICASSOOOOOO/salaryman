/**
 * The hearing at SHADOW COURT (user, Dec 23: "Shadow Court should be virtual with an AI sphere as a judge; it should have
 * animation and everything for the sequence"). You stand in a dark virtual room before the judge, a sphere made of letters.
 * Each side speaks, each witness appears (or doesn't), you may say one thing, and the judge decides. The lines come from the
 * case itself, and so does the verdict: replaying a hearing gives the same one.
 */
import { caseLine, COUNSEL, damagesDue, statementOdds, verdict, winOdds, type Bench, type Case, type Statement } from "./lawsuit";
import { registerPortrait, type Expression } from "./portraits";
import { RAID_BY, type RaidBy } from "./raids";
import { ROSTER } from "./roster";

export type Beat = { who: "judge" | "you" | "them" | "witness"; name: string; portrait?: string; text: string; mood?: Expression; /** an empty stand */ empty?: boolean; /** the scale after this beat: 0 is lost, 1 is yours */ scale: number };

registerPortrait("Counsel-1", { skin: "#c9986f", hair: "#2a1a14", hairStyle: "bob", outfit: "#26304a", shirt: "#f0ead8", accessory: "glasses", accessoryColor: "#c9a24a", seed: 0.283 });
registerPortrait("Counsel-2", { skin: "#a87450", hair: "#b8b4aa", hairStyle: "slick", outfit: "#1c1a22", shirt: "#f4f0e4", tie: "#7a1a2a", accessory: "none", seed: 0.771 });
registerPortrait("Counsel-them", { skin: "#d8b49a", hair: "#1a1a1e", hairStyle: "slick", outfit: "#3a1c22", shirt: "#e8e0d0", tie: "#c9a24a", accessory: "none", seed: 0.519 });
const THEM: Record<RaidBy, { portrait: string; sues: string; sued: string }> = {
  family: { portrait: "Yakuza", sues: "We had an understanding, your honor. Somebody forgot it.", sued: "My clients were at dinner. All of them. Ask the restaurant." },
  gang: { portrait: "Counsel-them", sues: "They wrecked our corner. We want it paid for.", sued: "Nobody saw our faces, so it wasn't us." },
  rival: { portrait: "Counsel-them", sues: "My client built that business honestly. Look at who took it.", sued: "Competition is not a crime, your honor." },
  street: { portrait: "Counsel-them", sues: "My client was hurt, and nobody even said sorry.", sued: "My client is the real victim in this." },
  suits: { portrait: "Collector", sues: "The building's rules apply to everyone. Pablo Corp asks for what is owed.", sued: "Pablo Corp does not comment. It only signs." },
};
function hash(s: string): number { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619) >>> 0; h ^= h >>> 15; return h >>> 0; }
const pick = <T,>(list: readonly T[], key: string): T => list[hash(key) % list.length];
const AGAINST = ["I was there. I know what I saw, and I know who did it.", "They did it. I'd say it again tomorrow.", "I didn't want to come. But it happened the way they say it did.", "I saw the whole thing from the hall."];
const FOR = ["I saw them do it. Every bit of it.", "I was right there. It was no accident.", "I heard them talk about it the night before.", "They walked past me on the way out. Laughing."];
const money = (n: number) => `ƒ${Math.round(n).toLocaleString("en-US")}`;

/** Everything said before you are asked to speak. */
export function hearingBeats(c: Case, b: Bench, me: { portrait: string; name: string }): Beat[] {
  const none: Case = { ...c, witnesses: [], counsel: 0, tampered: false, said: undefined };
  const out: Beat[] = [];
  let sofar = none;
  const at = () => winOdds(sofar, b);
  const judge = (text: string) => out.push({ who: "judge", name: "THE JUDGE", portrait: "Judge", text, scale: at() });
  const them = THEM[c.by];
  judge(pick(["Shadow Court is in session. I have read every page. Twice.", "Be seated. You are not really here, and neither am I.", "Shadow Court is in session. I do not get tired, so please be brief."], `${c.id}:open`));
  judge(`${caseLine(c)}. ${c.claim.charAt(0)}${c.claim.slice(1).toLowerCase()}. ${money(c.damages)} is asked.`);
  out.push({ who: "them", name: RAID_BY[c.by], portrait: them.portrait, text: c.side === "defendant" ? them.sues : them.sued, mood: "mad", scale: at() });
  sofar = { ...sofar, counsel: c.counsel };
  if (c.counsel) out.push({ who: "you", name: `YOUR ${COUNSEL[c.counsel].name}`, portrait: `Counsel-${c.counsel}`, text: c.side === "defendant" ? (c.counsel === 2 ? "Your honor, there is less here than there appears. I will show you where." : "Your honor, we dispute every part of this.") : (c.counsel === 2 ? "Your honor, we ask only for what the evidence already says." : "Your honor, the damage is documented."), scale: at() });
  else out.push({ who: "you", name: me.name, portrait: me.portrait, text: "I speak for myself.", scale: at() });
  for (const w of c.witnesses) {
    const face = ROSTER.find((r) => r.id === w.id)?.face;
    if (face) registerPortrait(`witness-${w.id}`, face);
    const one = { name: w.name.toUpperCase(), portrait: face ? `witness-${w.id}` : "Visitor" };
    judge(`I call ${w.name}.`);
    sofar = { ...sofar, witnesses: [...sofar.witnesses, w] };
    if (b.dead?.has(w.id) || w.state === "dead") judge(`${w.name} is dead. The court has noticed.`);
    else if (w.state === "scared") out.push({ who: "witness", ...one, text: "…", empty: true, scale: at() });
    else if (w.state === "bought") out.push({ who: "witness", ...one, text: "I… don't remember anything. I must have been somewhere else.", mood: "nervous", scale: at() });
    else out.push({ who: "witness", ...one, text: pick(c.side === "defendant" ? AGAINST : FOR, `${c.id}:${w.id}:line`), mood: c.side === "defendant" ? "mad" : "sad", scale: at() });
    if (w.state === "scared") judge("An empty stand. That says something too, but not enough.");
  }
  if (c.tampered) { sofar = { ...sofar, tampered: true }; judge("Someone offered a witness money. I have the recording. I have every recording."); }
  judge("You may say one thing before I decide.");
  return out;
}
export type Choice = { id: Statement; label: string; note: string };
export function statements(c: Case, b: Bench): Choice[] {
  return [
    { id: "facts", label: "\"The facts speak for themselves.\"", note: "CHANGES NOTHING" },
    { id: "challenge", label: "\"Look closer at their story.\"", note: `BRAINS ${Math.round(statementOdds(b.brains) * 100)}% · HELPS OR HURTS` },
    c.side === "defendant"
      ? { id: "modest", label: "\"Whatever you decide, keep it fair.\"", note: "HARDER TO WIN · HALF THE BILL IF YOU LOSE" }
      : { id: "modest", label: "\"I only want back what I lost.\"", note: "EASIER TO WIN · FOR 60% OF THE MONEY" },
  ];
}
/** The judge's answer to what you said, then the verdict. */
export function rulingBeats(c: Case, b: Bench): { reply: Beat; ruling: Beat; won: boolean; amount: number } {
  const scale = winOdds(c, b), won = verdict(c, b) === "won", amount = damagesDue(c);
  const beat = (text: string, s = scale): Beat => ({ who: "judge", name: "THE JUDGE", portrait: "Judge", text, scale: s });
  const helped = scale >= winOdds({ ...c, said: "facts" }, b);
  const reply = c.said === "challenge" ? (helped ? "I looked. There is a gap in it. Noted." : "I looked. It holds. You have wasted my time, and I have a great deal of it.") : c.said === "modest" ? "Restraint. I see it less often than you would think." : "They do. I only listen.";
  const text = c.side === "defendant"
    ? won ? "The claim does not hold. Dismissed." : `The claim holds. You will pay ${money(amount)}.`
    : won ? `The claim holds. They will pay you ${money(amount)}.` : "It is not enough. The claim is dismissed.";
  return { reply: beat(reply), ruling: beat(text, won ? 1 : 0), won, amount };
}

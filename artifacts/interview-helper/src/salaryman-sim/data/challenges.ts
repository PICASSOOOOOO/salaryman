/**
 * Terminal challenges: a short code, password or puzzle the player solves at a terminal for the hardest jobs.
 * Solving pays a bonus on top of the wage. Pure data and checks; the screen is ui/TerminalChallenge.tsx.
 */
export type Challenge = { id: string; kind: "sequence" | "cipher" | "password"; prompt: string[]; answer: string; hint: string; tries: number };

const clean = (s: string) => s.trim().toLowerCase().replace(/\s+/g, "");
export const checkAnswer = (c: Challenge, input: string): boolean => clean(input) === clean(c.answer);

const WORDS = ["ledger", "invoice", "quarter", "audit", "budget", "payroll", "margin", "tender", "banker", "ticker"];
const shiftWord = (w: string, n: number) => w.replace(/[a-z]/g, (ch) => String.fromCharCode(((ch.charCodeAt(0) - 97 + n) % 26) + 97));

/** Pick a challenge from a seed (a job start time), so the same job always asks the same question. */
export function challengeFor(seed: number, difficulty: 1 | 2 | 3): Challenge {
  const r = (n: number, salt = 0) => Math.abs(Math.floor(Math.sin(seed * 12.9898 + salt * 78.233) * 43758.5453)) % n;
  if (difficulty === 1) {
    const a = 2 + r(5), d = 2 + r(5, 1);
    const seq = [0, 1, 2, 3, 4].map((i) => a + d * i);
    return { id: `seq-${seed}`, kind: "sequence", prompt: ["ACCESS REQUIRED", `SEQUENCE: ${seq.join(" ")} _`], answer: String(a + d * 5), hint: "the gap stays the same", tries: 3 };
  }
  if (difficulty === 2) {
    const w = WORDS[r(WORDS.length)], n = 1 + r(5, 2);
    return { id: `cipher-${seed}`, kind: "cipher", prompt: ["ACCESS REQUIRED", `LOCKED WORD: ${shiftWord(w, n)}`, `EACH LETTER WAS MOVED FORWARD ${n}. TYPE THE ORIGINAL.`], answer: w, hint: `step each letter back ${n}`, tries: 3 };
  }
  const base = 3 + r(4), code = [base, base * 2, base * 2 + 3, (base * 2 + 3) * 2].join("");
  return { id: `pass-${seed}`, kind: "password", prompt: ["PASSWORD REQUIRED", `RULE: DOUBLE, ADD 3, DOUBLE. START ${base}.`, "TYPE THE FOUR STEPS JOINED TOGETHER."], answer: code, hint: `${base} then ${base * 2}...`, tries: 3 };
}

/** Bonus for solving: half the wage again. */
export const challengeBonus = (wage: number): number => Math.round(wage * 0.5);
/** Only the hardest jobs ask for one. */
export const needsChallenge = (wage: number): boolean => wage >= 140;
export const difficultyFor = (wage: number): 1 | 2 | 3 => (wage >= 220 ? 3 : wage >= 180 ? 2 : 1);

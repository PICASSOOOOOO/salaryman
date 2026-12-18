/** The kinds of work, each with its own ASCII picture so the board can be read without reading. */
export const KINDS = [
  { id: "Calls", label: "CALLS", color: "#00f0d8", art: "  .--.\n ( () )\n /|__|\\\n  d  b" },
  { id: "Design", label: "DESIGN", color: "#ffb347", art: ".--------.\n| /\\  o  |\n|/  \\/\\  |\n'--------'" },
  { id: "Writing", label: "WRITING", color: "#f4edd8", art: " .-----.\n |=== /|\n |== / |\n '--'--'" },
  { id: "Website", label: "WEBSITE", color: "#7dff6a", art: ".-------.\n| > _   |\n|_______|\n /_____\\" },
  { id: "Video", label: "VIDEO", color: "#ff3ea5", art: " o  o\n.-----.<|\n| REC |<|\n'-----'" },
  { id: "Music", label: "MUSIC", color: "#b58cff", art: "  .---.\n  |   |\n  |   |\n (_) (_)" },
  { id: "Accounting", label: "MONEY", color: "#7dff6a", art: " .-----.\n |[123]|\n |[456]|\n |[789]|" },
  { id: "Construction", label: "BUILD", color: "#ff3ea5", art: " _______\n|[] [] []|\n|[] [] []|\n|___|_|__|" },
  { id: "Repair", label: "FIX", color: "#ffb347", art: "  __ /\n (  X\n  \\/ \\\n  /   o" },
  { id: "Delivery", label: "DELIVER", color: "#00f0d8", art: "   ____\n  /   /|\n /___/ |\n |___|/" },
  { id: "Cleaning", label: "CLEAN", color: "#8fd3ff", art: "    |\n    |\n   /_\\\n  /|||\\" },
  { id: "Other", label: "OTHER", color: "#f4edd8", art: "  .--.\n  '  )\n    /\n    o" },
] as const;
export type Kind = (typeof KINDS)[number];
export const kindOf = (category: string): Kind => KINDS.find((kind) => kind.id === category) ?? KINDS[KINDS.length - 1];

const FACES = [
  " .---.\n |o o|\n | u |\n /'-'\\",
  " .~~~.\n |- -|\n | _ |\n /'-'\\",
  " .===.\n |o-o|\n | v |\n /'-'\\",
  " .^^^.\n |* *|\n | - |\n /'-'\\",
  " .---.\n |> <|\n | o |\n /'-'\\",
];
export const ROBOT = " [___]\n |o_o|\n/|___|\\\n  d b";
/** The same person always gets the same face. */
export function faceOf(id: string): string {
  let sum = 0;
  for (const char of id) sum = (sum * 31 + char.charCodeAt(0)) >>> 0;
  return FACES[sum % FACES.length];
}

export const fiat = (amount: number) => `ƒ${Math.round(amount || 0).toLocaleString("en-US")}`;
export const pay = (job: { payFiat: number; kind: string }) => fiat(job.payFiat) + (job.kind === "steady" ? " AN HOUR" : "");
export const starText = (stars: number | null) =>
  stars == null ? "NEW" : "★".repeat(Math.round(stars)) + "☆".repeat(5 - Math.round(stars));

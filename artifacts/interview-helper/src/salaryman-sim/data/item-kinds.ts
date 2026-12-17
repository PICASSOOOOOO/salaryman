/**
 * What kind of thing an item is, from its name (user, Dec 17: an inventory grid "like in survival games" with a picture
 * of each item). The kind picks the icon and color in the SUITCASE grid and says whether the item can be used up.
 */
export type ItemKind = "drink" | "food" | "medicine" | "tool" | "tech" | "book" | "bag" | "valuable" | "trash" | "other";

const RULES: Array<[ItemKind, RegExp]> = [
  ["trash", /\b(trash|empty)\b/i],
  ["medicine", /electrolytes|tabs|steady|focus|iron skin|bandage|pill/i],
  ["drink", /water|cola|soda|juice|tea|coffee|espresso|lager|beer|whiskey|matcha|drip|chamomile|jasmine/i],
  ["food", /cracker|ramen|noodle|broth|bowl|mackerel|fish|croissant|dumpling|snack|pastry|rice|soup/i],
  ["tool", /lockpick|crowbar|pipe|\bbat\b|knife|wrench|hammer|notepad/i],
  ["tech", /flashlight|power bank|earbuds|radio|phone|cable|terminal/i],
  ["book", /book|class|guide|manual|ledger/i],
  ["bag", /briefcase|purse|backpack|\bbag\b/i],
  ["valuable", /gold|watch|coin|ring|necklace|jewel/i],
];

export function itemKind(name: string): ItemKind {
  for (const [k, re] of RULES) if (re.test(name)) return k;
  return "other";
}

/** Drinks, food and medicine are used up from the case; everything else goes to a hand to be used. */
export const consumable = (name: string) => { const k = itemKind(name); return (k === "drink" || k === "food" || k === "medicine") && !/empty/i.test(name); };

export const KIND_COLOR: Record<ItemKind, string> = {
  drink: "#3ec8ff", food: "#ffb347", medicine: "#7dffb0", tool: "#ff6b5a", tech: "#00e5ff",
  book: "#d9b8ff", bag: "#c89b5a", valuable: "#ffd700", trash: "#6b6b6b", other: "#ffb347",
};

/** The case holds 24 slots; identical items stack in one slot, up to 10 high. */
export const CASE_SLOTS = 24;
export const STACK = 10;
export type Stack = { name: string; count: number; first: number };
export function stacksOf(bag: readonly string[]): Stack[] {
  const out: Stack[] = [];
  bag.forEach((name, i) => {
    const s = out.find((x) => x.name === name && x.count < STACK);
    if (s) s.count++; else out.push({ name, count: 1, first: i });
  });
  return out;
}

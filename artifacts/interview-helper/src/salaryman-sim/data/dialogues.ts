import type { Expression } from "./portraits";

/**
 * Conversations are data: each node is one line from the other person, in a mood, with the replies the player can pick.
 * A reply with `next: null` ends the conversation. `{shop}` is replaced with the shop's name.
 */
export type DialogueReply = { label: string; next: string | null };
export type DialogueNode = { text: string; mood: Expression; replies: DialogueReply[] };
export type Dialogue = { title: string; portrait: string; nodes: Record<string, DialogueNode> };

export const DIALOGUES: Record<string, Dialogue> = {
  receptionist: {
    title: "MARA CHEN · RECEPTION",
    portrait: "Reception",
    nodes: {
      start: {
        mood: "professional",
        text: "Welcome to Shadow Tower. The lobby is open, and so is the Mezzanine. How can I help you?",
        replies: [
          { label: "I need somewhere to sleep.", next: "bed" },
          { label: "Where do the lifts go?", next: "lifts" },
          { label: "Who is in charge here?", next: "who" },
          { label: "Never mind.", next: null },
        ],
      },
      bed: {
        mood: "happy",
        text: "Of course. Every new arrival gets a hostel voucher: seven free nights. The Hostel is upstairs. Sleep well; your hearts come back faster in a bed.",
        replies: [{ label: "Thank you.", next: null }, { label: "What else is there?", next: "start" }],
      },
      lifts: {
        mood: "professional",
        text: "The lifts reach the Mezzanine and the floors above it as they open. The Clinic is on the Mezzanine, if you ever run out of strength.",
        replies: [{ label: "What does the clinic cost?", next: "clinic" }, { label: "Understood.", next: "start" }],
      },
      clinic: {
        mood: "nervous",
        text: "They will patch you up, but they will bill you. If you cannot pay, it becomes a debt at Banco Ombra, with interest. I would rather you slept at the hostel.",
        replies: [{ label: "Noted.", next: "start" }, { label: "Goodbye.", next: null }],
      },
      who: {
        mood: "professional",
        text: "Pablo Corp runs the Tower. I just keep the front desk and the visitors' log.",
        replies: [{ label: "Back to my questions.", next: "start" }, { label: "Goodbye.", next: null }],
      },
    },
  },
  security: {
    title: "TOWER SECURITY",
    portrait: "Security",
    nodes: {
      start: {
        mood: "professional",
        text: "Keep the entrance clear and follow the lobby signs. Anything I can help you with?",
        replies: [
          { label: "Is it safe here?", next: "safe" },
          { label: "Where is the clinic?", next: "clinic" },
          { label: "Just looking around.", next: null },
        ],
      },
      safe: {
        mood: "mad",
        text: "In the lobby, yes. Try anything funny and a debt agent will find you before I do.",
        replies: [{ label: "Relax, I am only a worker.", next: "calm" }, { label: "Understood.", next: null }],
      },
      calm: { mood: "happy", text: "Good. Keep it that way. Rest if you get tired; the hostel is cheaper than the clinic.", replies: [{ label: "Thanks.", next: null }] },
      clinic: { mood: "professional", text: "Lumen Care Clinic, up on the Mezzanine. Take the lifts.", replies: [{ label: "Thanks.", next: null }, { label: "Anything else?", next: "start" }] },
    },
  },
  visitor: {
    title: "TOWER VISITOR",
    portrait: "Visitor",
    nodes: {
      start: {
        mood: "nervous",
        text: "Excuse me, do you work here? I am looking for the lifts.",
        replies: [{ label: "North wall, by the lobby.", next: "thanks" }, { label: "Ask reception.", next: null }],
      },
      thanks: { mood: "happy", text: "Thank you!", replies: [{ label: "Good luck.", next: null }] },
    },
  },
  builder: {
    title: "LIFT CREW",
    portrait: "Builder",
    nodes: {
      start: {
        mood: "professional",
        text: "Mind the cables. We are bolting the lift doors flush into the wall. The Mezzanine is open; the rest of the Tower comes floor by floor.",
        replies: [
          { label: "How long until the upper floors?", next: "when" },
          { label: "Can I help?", next: "help" },
          { label: "Carry on.", next: null },
        ],
      },
      when: { mood: "nervous", text: "Depends on the budget. Floor by floor, when each one is stable.", replies: [{ label: "Fair enough.", next: "start" }, { label: "Goodbye.", next: null }] },
      help: { mood: "surprised", text: "A volunteer? Ha. Come back when jobs open up. Pay is split hourly, wage over twenty-four.", replies: [{ label: "I will.", next: null }] },
    },
  },
  engineer: {
    title: "SYSTEMS",
    portrait: "Engineer",
    nodes: {
      start: {
        mood: "professional",
        text: "We are wiring the Tower's terminals. Every shop, every phone, one network. What do you need?",
        replies: [
          { label: "What are you building?", next: "build" },
          { label: "Is the pay real?", next: "pay" },
          { label: "Nothing, thanks.", next: null },
        ],
      },
      build: { mood: "happy", text: "A whole building that runs like a company. Rooms, rules, hours. Eventually you will run a floor of your own.", replies: [{ label: "I would like that.", next: null }, { label: "Back.", next: "start" }] },
      pay: { mood: "professional", text: "Wages are paid by the hour now: the daily wage divided by twenty-four, straight into your bank.", replies: [{ label: "Good to know.", next: "start" }, { label: "Goodbye.", next: null }] },
    },
  },
  shopkeeper: {
    title: "{shop}",
    portrait: "shopkeeper",
    nodes: {
      start: {
        mood: "professional",
        text: "Welcome to {shop}. What can I do for you?",
        replies: [{ label: "What do you sell?", next: "stock" }, { label: "Just browsing.", next: null }],
      },
      stock: { mood: "nervous", text: "The shelves are still being stocked. Come back soon, I promise it will be worth it.", replies: [{ label: "I will.", next: null }, { label: "Back.", next: "start" }] },
    },
  },
};

export function dialogueNode(key: string, node: string, vars: Record<string, string> = {}) {
  const dialogue = DIALOGUES[key] ?? DIALOGUES.visitor;
  const n = dialogue.nodes[node] ?? dialogue.nodes.start;
  const fill = (t: string) => t.replace(/\{(\w+)\}/g, (_, k: string) => vars[k] ?? "");
  return {
    title: fill(dialogue.title),
    portrait: dialogue.portrait,
    script: fill(n.text),
    mood: n.mood,
    replies: n.replies,
  };
}

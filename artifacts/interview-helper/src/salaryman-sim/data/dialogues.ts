import type { Expression } from "./portraits";
import type { StatKey } from "./stats";

/**
 * Conversations are data: each node is one line from the other person, in a mood, with the replies the player can pick.
 * A reply with `next: null` ends the conversation. `{shop}` is replaced with the shop's name.
 */
/** A reply can be gated by a stat, Fallout style: it shows as [TECH 3] and is locked until you are good enough. */
export type DialogueReply = { label: string; next: string | null; action?: "tip" | "dance" | "plan" | "dismiss"; need?: { stat: StatKey; min: number } };
export type DialogueNode = { text: string; mood: Expression; replies: DialogueReply[] };
export type Dialogue = { title: string; portrait: string; nodes: Record<string, DialogueNode> };

export const DIALOGUES: Record<string, Dialogue> = {
  dancer: {
    title: "TORU UTSUMI",
    portrait: "Dancer",
    nodes: {
      start: {
        mood: "happy",
        text: "Oh! A new face. I used to sit up on 40, in the cubicles. Now the building is my floor. Dance with me?",
        replies: [
          { label: "Dance with him.", next: "dancing", action: "dance" },
          { label: "Leave a tip. (ƒ20)", next: "tipped", action: "tip" },
          { label: "Why did you quit?", next: "quit" },
          { label: "Does Pablo mind?", next: "pablo" },
          { label: "Never mind.", next: null },
        ],
      },
      quit: { mood: "happy", text: "Nobody ever danced at that desk. Mr. Pablo noticed. He gave me a little apartment upstairs. I work for tips, and for the music.", replies: [{ label: "Dance with him.", next: "dancing", action: "dance" }, { label: "Back.", next: "start" }] },
      pablo: { mood: "happy", text: "Mind? Pablo adores me. He lets me in everywhere, and the apartment up on 52 is mine. Sometimes he even claps.", replies: [{ label: "Dance with him.", next: "dancing", action: "dance" }, { label: "Back.", next: "start" }] },
      dancing: { mood: "happy", text: "Yes! Follow my lead. Move around and I will follow you, too.", replies: [{ label: "Thanks.", next: null }] },
      tipped: { mood: "happy", text: "Arigato! The best money I have ever made.", replies: [{ label: "Dance with him.", next: "dancing", action: "dance" }, { label: "Bye.", next: null }] },
      nocash: { mood: "nervous", text: "No worries. Dancing is free. The tips are just for ramen.", replies: [{ label: "Dance with him.", next: "dancing", action: "dance" }, { label: "Bye.", next: null }] },
    },
  },
  receptionist: {
    title: "MARA CHEN · RECEPTION",
    portrait: "Reception",
    nodes: {
      start: {
        mood: "professional",
        text: "Welcome to Shadow Tower. The lobby is open, and so is the Mezzanine. How can I help you?",
        replies: [
          { label: "I need somewhere to sleep.", next: "bed" },
          { label: "Where do the elevators go?", next: "elevators" },
          { label: "Who is in charge here?", next: "who" },
          { label: "Never mind.", next: null },
        ],
      },
      bed: {
        mood: "happy",
        text: "Of course. Every new arrival gets a hostel voucher: seven free nights. The Hostel is upstairs. Sleep well; your hearts come back faster in a bed.",
        replies: [{ label: "Thank you.", next: null }, { label: "What else is there?", next: "start" }],
      },
      elevators: {
        mood: "professional",
        text: "The elevators reach the Mezzanine and the floors above it as they open. The Clinic is on the Mezzanine, if you ever run out of strength.",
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
          { label: "I could cover the east door.", next: "cover", need: { stat: "defense", min: 3 } },
          { label: "Just looking around.", next: null },
        ],
      },
      safe: {
        mood: "mad",
        text: "In the lobby, yes. Try anything funny and a debt agent will find you before I do.",
        replies: [{ label: "Relax, I am only a worker.", next: "calm" }, { label: "Understood.", next: null }],
      },
      cover: { mood: "surprised", text: "You? Ha. Come back when you can take a hit. Then we talk.", replies: [{ label: "Fair.", next: null }] },
      calm: { mood: "happy", text: "Good. Keep it that way. Rest if you get tired; the hostel is cheaper than the clinic.", replies: [{ label: "Thanks.", next: null }] },
      clinic: { mood: "professional", text: "Lumen Care Clinic, up on the Mezzanine. Take the elevators.", replies: [{ label: "Thanks.", next: null }, { label: "Anything else?", next: "start" }] },
    },
  },
  collector: {
    title: "BANCO OMBRA · COLLECTIONS",
    portrait: "Collector",
    nodes: {
      start: {
        mood: "professional",
        text: "There you are. Banco Ombra. You owe the bank, and the interest does not sleep. Let us put you on a plan before this gets unpleasant.",
        replies: [
          { label: "Show me the plans.", next: null, action: "plan" },
          { label: "I can talk my way out of this.", next: "talk", need: { stat: "brains", min: 4 } },
          { label: "Not now.", next: "later" },
        ],
      },
      talk: { mood: "nervous", text: "...Fine. A week's grace. After that it is collections, then the Shadow Tower crews.", replies: [{ label: "Deal.", next: null, action: "dismiss" }] },
      later: { mood: "mad", text: "Every hour costs you points on your credit. I will find you again.", replies: [{ label: "Understood.", next: null, action: "dismiss" }, { label: "Wait. Show me the plans.", next: null, action: "plan" }] },
    },
  },
  visitor: {
    title: "TOWER VISITOR",
    portrait: "Visitor",
    nodes: {
      start: {
        mood: "nervous",
        text: "Excuse me, do you work here? I am looking for the elevators.",
        replies: [{ label: "North wall, by the lobby.", next: "thanks" }, { label: "Ask reception.", next: null }],
      },
      thanks: { mood: "happy", text: "Thank you!", replies: [{ label: "Good luck.", next: null }] },
    },
  },
  builder: {
    title: "ELEVATOR CREW",
    portrait: "Builder",
    nodes: {
      start: {
        mood: "professional",
        text: "Mind the cables. We are bolting the elevator doors flush into the wall. The Mezzanine is open; the rest of the Tower comes floor by floor.",
        replies: [
          { label: "How long until the upper floors?", next: "when" },
          { label: "Can I help?", next: "help" },
          { label: "I can hold that bolt steady.", next: "steady", need: { stat: "hands", min: 3 } },
          { label: "Carry on.", next: null },
        ],
      },
      when: { mood: "nervous", text: "Depends on the budget. Floor by floor, when each one is stable.", replies: [{ label: "Fair enough.", next: "start" }, { label: "Goodbye.", next: null }] },
      steady: { mood: "happy", text: "Steady hands, huh? Not many have those. Report to the crew chief when the next floor opens.", replies: [{ label: "Thanks.", next: null }] },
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
          { label: "Mind if I look at that terminal?", next: "hack", need: { stat: "tech", min: 3 } },
          { label: "Nothing, thanks.", next: null },
        ],
      },
      hack: { mood: "surprised", text: "You actually know your way around a terminal. Good hands, sharp eyes. Come back when jobs open, I will put in a word.", replies: [{ label: "I will.", next: null }, { label: "Back.", next: "start" }] },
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
        text: "{manner} {who} here, at {shop}. What do you need?",
        replies: [{ label: "What do you sell?", next: "stock" }, { label: "Heard anything lately?", next: "gossip" }, { label: "Just browsing.", next: null }],
      },
      gossip: { mood: "nervous", text: "{gossip}", replies: [{ label: "Thanks.", next: null }, { label: "Back.", next: "start" }] },
      stock: { mood: "nervous", text: "The shelves are still being stocked. Come back soon, I promise it will be worth it.", replies: [{ label: "I will.", next: null }, { label: "Back.", next: "start" }] },
    },
  },
};

const BYE = /goodbye|bye\.|never mind|carry on|just (looking|browsing)|nothing, thanks|not now|understood\.$/i;
/** Where someone is going, asked of anyone. */
const WHERE: DialogueNode = { mood: "professional", text: "{where}", replies: [] };

/**
 * A conversation never dead-ends: answers lead back to the other questions ("Ask something else") until you say goodbye,
 * and anyone can be asked where they are headed. People stop walking while you talk to them.
 */
export function dialogueNode(key: string, node: string, vars: Record<string, string> = {}) {
  const dialogue = DIALOGUES[key] ?? DIALOGUES.visitor;
  const n = node === "__where" && vars.where ? WHERE : dialogue.nodes[node] ?? dialogue.nodes.start;
  const fill = (t: string) => t.replace(/\{(\w+)\}/g, (_, k: string) => vars[k] ?? "");
  const isStart = n === dialogue.nodes.start;
  let replies: DialogueReply[] = n.replies.map((r) => (!isStart && r.next === null && !r.action && !BYE.test(r.label) ? { ...r, next: "start" } : r));
  if (isStart) {
    if (vars.where) replies = [...replies.filter((r) => !BYE.test(r.label) && r.next !== null || r.action), { label: "Where are you headed?", next: "__where" }, ...replies.filter((r) => r.next === null && !r.action)];
  } else if (!replies.some((r) => r.next === "start")) {
    replies = [{ label: "Ask something else.", next: "start" }, ...replies];
  }
  if (!replies.some((r) => r.next === null)) replies = [...replies, { label: "Goodbye.", next: null }];
  return {
    title: fill(dialogue.title),
    portrait: vars.portrait || dialogue.portrait,
    script: fill(n.text),
    mood: n.mood,
    replies,
  };
}

import type { Expression } from "./portraits";
import type { StatKey } from "./stats";

/**
 * Conversations are data: each node is one line from the other person, in a mood, with the replies the player can pick.
 * A reply with `next: null` ends the conversation. `{shop}` is replaced with the shop's name.
 */
/** A reply can be gated by a stat, Fallout style: it shows as [TECH 3] and is locked until you are good enough. */
export type DialogueReply = { label: string; next: string | null; action?: "tip" | "dance" | "plan" | "dismiss" | "deal" | "freeheart" | "shop" | "waypoint" | "report" | "talkout" | "payfine" | "labor" | "protect" | "yakjob" | "refuse" | "stake" | "refwork" | "famloan" | "fampay" | "talkdown" | "backoff" | "engage" | "haggle" | "hire" | "hire-yes" | "fire" | "desk" | "muscle" | "doorguard" | "famcollect" | "blackterm" | "train" | "security"; term?: number; /** a speech check: the odds show on the answer, pass and fail each say something and can act */ check?: { kind: CheckKind; base?: number; pass: string; fail: string; onPass?: DialogueReply["action"]; onFail?: DialogueReply["action"]; passDisp?: number; failDisp?: number }; /** only shows when their memory of you allows */ when?: When; /** how this answer moves their feelings (once per flag if `once`) */ disp?: number; once?: string; /** shown before the label, e.g. PERSUADE 62% */ tag?: string; /** a waypoint reply: the business (trade name) to mark on the map */ target?: string; need?: { stat: StatKey; min: number } };
import type { CheckKind, Rapport, When } from "./rapport";
import { allowed, CHECK_LABEL, checkOdds, memoLine, tierOf } from "./rapport";
import type { Stats } from "./stats";
export type DialogueNode = { text: string | string[]; mood: Expression; replies: DialogueReply[] };
export type Dialogue = { title: string; portrait: string; nodes: Record<string, DialogueNode> };

export const DIALOGUES: Record<string, Dialogue> = {
  // fights are staged encounters (user, Dec 17): nobody swings first without words. Talk them down (BRAINS helps),
  // walk away, or face them; only then does the encounter open
  standoff: {
    title: "STANDOFF",
    portrait: "Yakuza",
    nodes: {
      start: {
        mood: "mad",
        text: ["{name} squares up to you. {why}", "{name} blocks your way. {why}", "{name} steps in close. {why}"],
        replies: [
          { label: "Let's talk about this.", next: null, action: "talkdown" },
          { label: "You really want to do this? Look at me.", next: null, check: { kind: "intimidate", base: 0.25, pass: "They size you up, and something in them gives. They step back.", fail: "They laugh. That was the wrong thing to say.", onPass: "backoff", onFail: "engage", failDisp: -5 } },
          { label: "Security is right behind me. Your call.", next: null, check: { kind: "lie", base: 0.3, pass: "Their eyes flick past you. Long enough. They walk.", fail: "They glance back. Nobody's there. Now they're angry.", onPass: "backoff", onFail: "engage", failDisp: -8 } },
          { label: "We've always been good, you and me.", next: null, when: { minDisp: 25 }, check: { kind: "charm", base: 0.45, pass: "They breathe out. \"Yeah. Yeah, we have.\" They let it go.", fail: "\"Not today we haven't.\"", onPass: "backoff", onFail: "engage" } },
          { label: "I don't want trouble. I'm leaving.", next: null, action: "backoff" },
          { label: "Then let's settle it.", next: null, action: "engage" },
        ],
      },
    },
  },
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
          { label: "You used to work here, right?", next: "quit" },
          { label: "Nobody stops you?", next: "pablo" },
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
    title: "{desk} · RECEPTION",
    portrait: "Reception",
    nodes: {
      start: {
        mood: "professional",
        text: [
          "Welcome to Shadow Tower. The lobby is open, and so is the Mezzanine. How can I help you?",
          "Good to see you again. The visitors' log says you are still with us. What can I do for you?",
          "Mind the wet floor, the cleaning crew just went by. How can I help?",
          "You look like you walked here. Most people do, the first time. What do you need?",
        ],
        replies: [
          { label: "So what is this place?", next: "tower" },
          { label: "Any chance of a bed tonight?", next: "bed" },
          { label: "I'm a bit lost, honestly.", next: "where2" },
          { label: "How do the elevators work here?", next: "elevators" },
          { label: "Who runs things around here?", next: "who" },
          { label: "Never mind.", next: null },
        ],
      },
      bed: {
        mood: "happy",
        text: "Of course. Every new arrival gets a hostel voucher: seven free nights. Bunk 69, the hostel, is right here in the lobby. Sleep well; your hearts come back faster in a bed.",
        replies: [{ label: "Mind pointing me there?", next: null, action: "waypoint", target: "Hostel" }, { label: "Thank you.", next: null }, { label: "What else is around?", next: "start" }],
      },
      where2: {
        mood: "happy",
        text: "It is a big lobby. Tell me where you are going and I will mark it on your map. Or read the directory boards by the doors.",
        replies: [
          { label: "The hostel.", next: null, action: "waypoint", target: "Hostel" },
          { label: "The clinic.", next: null, action: "waypoint", target: "Lumen Care Clinic" },
          { label: "Something to eat.", next: null, action: "waypoint", target: "Common Table 67" },
          { label: "The bank.", next: null, action: "waypoint", target: "Banco Ombra" },
          { label: "Real estate.", next: null, action: "waypoint", target: "Shadow Space" },
          { label: "Back.", next: "start" },
        ],
      },
      elevators: {
        mood: "professional",
        text: "The elevators reach every floor that is open. The clinic is here in the lobby, if you ever run out of strength.",
        replies: [{ label: "Is the clinic expensive?", next: "clinic" }, { label: "Understood.", next: "start" }],
      },
      clinic: {
        mood: "nervous",
        text: "They will patch you up, but they will bill you. If you cannot pay, it becomes a debt at Banco Ombra, with interest. I would rather you slept at the hostel.",
        replies: [{ label: "Could you point me to the clinic?", next: null, action: "waypoint", target: "Lumen Care Clinic" }, { label: "Noted.", next: "start" }, { label: "Goodbye.", next: null }],
      },
      tower: {
        mood: "professional",
        text: ["Sixty-nine floors, most of them dark. Pablo Corp lights a floor when the one below it is full. Shops below, offices above, the penthouse on top. Nobody I know has been up there.", "A company that became a building. Everything here is for rent or for sale, including, some days, the people."],
        replies: [{ label: "Nice floor. Lots of families?", next: "lives" }],
      },
      lives: { mood: "nervous", text: "The poor in the hostels, the middle in the hotel, the paid in the apartments. Rent stays under forty percent of pay, that is the rule. Not everyone keeps it.", replies: [{ label: "And you?", next: "mara" }] },
      mara: { mood: "happy", text: "{deskHome}", replies: [{ label: "Sounds nice.", next: "start" }] },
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
        text: [
          "Keep the entrance clear and follow the lobby signs. Anything I can help you with?",
          "Twelve hours on these doors and you are the first one to say hello. What do you need?",
          "Rain's coming in sideways {tonight}. Wipe your feet. Something I can do for you?",
          "Pablo Corp pays me to watch faces. Yours is new. Who are you here to see?",
        ],
        replies: [
          { label: "I think someone just took my wallet.", next: "report", action: "report" },
          { label: "Long shift?", next: "shift" },
          { label: "Pretty quiet {tonight}?", next: "safe" },
          { label: "Which way's the clinic?", next: "clinic" },
          { label: "I could cover the east door.", next: "cover", need: { stat: "defense", min: 3 } },
          { label: "Just having a look around.", next: null },
        ],
      },
      safe: {
        mood: "mad",
        text: "In the lobby, yes. Try anything funny and a debt agent will find you before I do.",
        replies: [{ label: "Relax, I am only a worker.", next: "calm" }, { label: "Understood.", next: null }],
      },
      cover: { mood: "surprised", text: "You? Ha. Come back when you can take a hit. Then we talk.", replies: [{ label: "Fair.", next: null }] },
      report: { mood: "professional", text: "{report}", replies: [{ label: "Thanks.", next: null }] },
      accused: {
        mood: "mad",
        text: "{witness} says you had your hand in {victim}'s pocket. ƒ{amount}. Turn them out.",
        replies: [
          { label: "That's a misunderstanding. Let me explain.", next: "verdict", action: "talkout" },
          { label: "Fine. What do I owe?", next: "verdict", action: "payfine" },
        ],
      },
      verdict: { mood: "professional", text: "{verdict}", replies: [{ label: "Understood.", next: null }] },
      shift: {
        mood: "nervous",
        text: [
          "Couriers at dawn, the bank crowd at nine, the lunch rush through Common Table. After midnight it is just the elevator crew and whoever cannot afford the hostel.",
          "Last week a man tried to sleep in elevator four. Rode it up and down for six hours. The collectors found him before I did.",
          "The neon outside flickers when maintenance falls behind. When it goes dark on a floor, I send someone up. Usually it is just a bulb. Usually.",
        ],
        replies: [{ label: "Anyone giving you trouble lately?", next: "trouble" }],
      },
      trouble: { mood: "mad", text: ["The ones who owe Banco Ombra and think nobody noticed. Everybody noticed.", "Replicants, people say. I say the ones in suits. Replicants at least say what they want."], replies: [{ label: "Noted.", next: "start" }] },
      calm: { mood: "happy", text: "Good. Keep it that way. Rest if you get tired; the hostel is cheaper than the clinic.", replies: [{ label: "Thanks.", next: null }] },
      clinic: { mood: "professional", text: "Lumen Care Clinic, up on the Mezzanine. Take the elevators.", replies: [{ label: "Thanks.", next: null }, { label: "Anything else?", next: "start" }] },
    },
  },
  // the yakuza (user, Dec 17): Pablo's half brother's family; extortion, collections, blackmail, muscle. They come for
  // the criminal and the connected. Pay, work for them, or turn them down and take the consequences.
  yakuza: {
    title: "THE FAMILY",
    portrait: "Yakuza",
    nodes: {
      start: {
        mood: "professional",
        text: [
          "Easy. Nobody is in trouble yet. The family hears things, and we heard about you: {why}. People like you need friends in this building.",
          "My employer is Pablo's brother. Half brother. He looks after the people Pablo forgets. {why}. Looking after costs ƒ{fee}.",
          "Walk with me a second. {why}. Security cannot watch everyone. We can. ƒ{fee} and nobody bothers you.",
        ],
        replies: [
          { label: "Fine. ƒ{fee}.", next: null, action: "protect" },
          { label: "What if I worked for you instead?", next: "work" },
          { label: "Get lost.", next: null, action: "refuse" },
        ],
      },
      blackmail: {
        mood: "nervous",
        text: "Blackmail, then. A manager upstairs keeps a second set of books. You carry the envelope and tell him what is in it. ƒ{blackpay}. Citizens will hate you if it gets out. It usually gets out.",
        replies: [
          { label: "Give me the envelope.", next: null, action: "yakjob", term: 2 },
          { label: "Collections is enough.", next: null, action: "yakjob" },
          { label: "No.", next: null, action: "refuse" },
        ],
      },
      work: {
        mood: "happy",
        text: "Collections. Someone owes the family; you go and stand close to them until they remember. ƒ{jobpay} a run. The suits will not like you for it. The family will.",
        replies: [
          { label: "I'm in.", next: null, action: "yakjob" },
          { label: "Something with more money in it.", next: "blackmail" },
          { label: "Then I'll pay instead. ƒ{fee}.", next: null, action: "protect" },
          { label: "No. Get lost.", next: null, action: "refuse" },
        ],
      },
    },
  },
  // the lieutenant at the family's table on floor 09 (data/family.ts): back-room deals
  family: {
    title: "JIRO'S FAMILY · THE LIEUTENANT",
    portrait: "Yakuza",
    nodes: {
      start: {
        mood: "professional",
        text: "{greet}",
        replies: [
          { label: "I could use some cash. Quietly.", next: "loan" },
          { label: "Any room for me in the business?", next: "buyin" },
          { label: "{musclelabel}", next: "muscle" },
          { label: "{doorlabel}", next: "doorguard" },
          { label: "Someone owes me and won't pay.", next: null, action: "famcollect" },
          { label: "I hear you can get a special terminal.", next: "blackterm" },
          { label: "{payline}", next: null, action: "fampay" },
          { label: "Just passing through.", next: null },
        ],
      },
      blackterm: {
        mood: "professional",
        text: "LOW CITY EDITION. Red screen, no serial, never on anyone's books. Jobs pay better at it and nobody asks where the money came from. ƒ75,000, cash, and it goes to your warehouse on B1 tonight.",
        replies: [{ label: "Cash it is.", next: null, action: "blackterm" }, { label: "Not today.", next: "start" }],
      },
      loan: {
        mood: "happy",
        text: "No bank, no score, no forms. ƒ{loan} in your hand now, ƒ{owe} back to this table in {days} days. Late, and you are not a customer any more. You are a problem.",
        replies: [{ label: "Deal.", next: null, action: "famloan" }, { label: "Not today.", next: "start" }],
      },
      muscle: {
        mood: "professional",
        text: "{muscletext}",
        replies: [
          { label: "{muscleyes}", next: null, action: "muscle" },
          { label: "Never mind.", next: "start" },
        ],
      },
      doorguard: {
        mood: "professional",
        text: "{doortext}",
        replies: [
          { label: "{dooryes}", next: null, action: "doorguard" },
          { label: "Never mind.", next: "start" },
        ],
      },
      buyin: {
        mood: "surprised",
        text: "A piece of protection and collections. You put money in, the family pays you out of what comes in, every hour. And we remember who invested.",
        replies: [
          { label: "ƒ2,000.", next: null, action: "stake", term: 2000 },
          { label: "ƒ10,000.", next: null, action: "stake", term: 10000 },
          { label: "Not yet.", next: "start" },
        ],
      },
    },
  },
  collector: {
    title: "BANCO OMBRA · COLLECTIONS",
    portrait: "Collector",
    nodes: {
      start: {
        mood: "professional",
        text: [
          "There you are. Banco Ombra. You owe the bank, and the interest does not sleep. Let us put you on a plan before this gets unpleasant.",
          "Ƒ{debt}. That is the number. I have walked four floors to say it to your face.",
          "Relax. I am not security. I am the person who decides how hard your next month is. Talk to me.",
        ],
        replies: [
          { label: "What've you got for me?", next: "offer" },
          { label: "What are my options?", next: null, action: "plan" },
          { label: "I'll work it off.", next: "labor", action: "labor" },
          { label: "I can talk my way out of this.", next: "talk", need: { stat: "brains", min: 4 } },
          { label: "Not now.", next: "later" },
        ],
      },
      offer: {
        mood: "nervous",
        text: [
          "Off the ATM, I can beat the bank's rate. Collections gets a bonus when a debt gets organized, not when it rots. Pick one.",
          "The machine charges full rate. Me, I can shave it. You pay hourly, same as the bank, and nobody comes looking. Choose.",
        ],
        replies: [
          { label: "{d4}", next: null, action: "deal", term: 4 },
          { label: "{d8}", next: null, action: "deal", term: 8 },
          { label: "{d12}", next: null, action: "deal", term: 12 },
          { label: "Can you do better than that?", next: "haggle", need: { stat: "brains", min: 3 } },
        ],
      },
      haggle: {
        mood: "mad",
        text: ["...Half the bank's rate. Do not tell my manager, and do not miss a payment, or I am the one who pays for it.", "You are good at this. Fine. Half rate. One miss and it goes back to full, with fees."],
        replies: [
          { label: "{h4}", next: null, action: "deal", term: 4 },
          { label: "{h8}", next: null, action: "deal", term: 8 },
          { label: "{h12}", next: null, action: "deal", term: 12 },
        ],
      },
      afterhit: {
        mood: "mad",
        text: ["That was a reminder, not a punishment. The punishment is the interest. Now: are we organizing this debt or not?", "Paper cuts heal. Credit scores do not. Let's talk numbers.", "Next time I bring the ledger. It is heavier. What can you pay?"],
        replies: [
          { label: "Okay, okay. What've you got?", next: "offer" },
          { label: "I'll work it off.", next: "labor", action: "labor" },
          { label: "What are my options?", next: null, action: "plan" },
          { label: "Not now.", next: "later" },
        ],
      },
      labor: { mood: "professional", text: "The Shadow Tower crews, then. Cleaning detail: every piece of trash you bin takes ƒ{rate} off what you owe. Bins are by the lounges. Stop working for an hour and I come back.", replies: [{ label: "Understood.", next: null, action: "dismiss" }] },
      talk: { mood: "nervous", text: "...Fine. A week's grace. After that it is collections, then the Shadow Tower crews.", replies: [{ label: "Deal.", next: null, action: "dismiss" }] },
      later: { mood: "mad", text: ["Every hour costs you points on your credit. I will find you again.", "Your credit score drops while you stand there. I can wait. Can you?"], replies: [{ label: "Understood.", next: null, action: "dismiss" }, { label: "Hang on. What've you got for me?", next: "offer" }] },
    },
  },
  // the first time you carry ten hearts, the replicant mechanic (a woman, an important character) finds you with a free red heart
  mechanic: {
    title: "RUNNERS · REPLICANT MECHANIC",
    portrait: "Mechanic",
    nodes: {
      start: { mood: "professional", text: "Ten hearts. I heard it from across the hall, your chest sounds like a drum line. I'm with Runners. I can pack all ten into one. Red, steady, built to last.", replies: [{ label: "What does it cost?", next: "cost" }, { label: "Not interested.", next: null }] },
      cost: { mood: "happy", text: "The first one is a gift. Tell people where you got it. After this they list at ƒ80,000, but I take care of my people. Fifty, and less once I know you.", replies: [{ label: "Do it.", next: "done", action: "freeheart" }, { label: "Maybe later.", next: null }] },
      done: { mood: "happy", text: "Done. Ten hearts, one beat. When you are ready for the next, I will find you.", replies: [{ label: "Thanks.", next: null }] },
    },
  },
  beggar: {
    title: "{who} · OUT OF WORK",
    portrait: "Visitor",
    nodes: {
      start: {
        mood: "sad",
        text: "{line}",
        replies: [{ label: "Here. (ƒ20)", next: "tipped", action: "tip" }, { label: "What happened?", next: "story" }, { label: "Not today.", next: null }],
      },
      story: { mood: "sad", text: "{story}", replies: [{ label: "Here. (ƒ20)", next: "tipped", action: "tip" }, { label: "Good luck.", next: null }] },
      tipped: { mood: "happy", text: "Thank you. Really. I will remember your face.", replies: [{ label: "Take care.", next: null }] },
      nocash: { mood: "nervous", text: "You are as broke as me. Keep it.", replies: [{ label: "Sorry.", next: null }] },
    },
  },
  // refugees at the camps (data/decay.ts): help with ƒ20, or put them to work on the building
  refugee: {
    title: "{who} · REFUGEE · {from}",
    portrait: "Visitor",
    nodes: {
      start: {
        mood: "sad",
        text: "{line}",
        replies: [{ label: "Here. (ƒ20)", next: "tipped", action: "tip" }, { label: "Want work?", next: "work" }, { label: "Stay warm.", next: null }],
      },
      work: {
        mood: "surprised",
        text: "{workline}",
        replies: [{ label: "{workreply}", next: null, action: "refwork" }, { label: "Never mind.", next: null }],
      },
      tipped: { mood: "happy", text: "Bless you. The camp will hear you were kind.", replies: [{ label: "Take care.", next: null }] },
      nocash: { mood: "nervous", text: "You are as broke as we are. Keep it.", replies: [{ label: "Sorry.", next: null }] },
    },
  },
  outsider: {
    title: "{who} · {role} · FROM {from}",
    portrait: "Visitor",
    nodes: {
      start: {
        mood: "professional",
        text: "{greet}",
        replies: [{ label: "How's it out there?", next: "tale" }, { label: "Any idea why we're locked in?", next: "rumor" }, { label: "{tailq}", next: "tail" }, { label: "Safe travels.", next: null }],
      },
      tale: { mood: "nervous", text: "{tale}", replies: [{ label: "Any idea why we're locked in?", next: "rumor" }, { label: "Thanks for telling me.", next: null }] },
      rumor: { mood: "nervous", text: "{rumor}", replies: [{ label: "How's it out there?", next: "tale" }, { label: "Keep your voice down.", next: null }] },
      tail: { mood: "happy", text: "{tailline}", replies: [{ label: "Fair enough.", next: null }] },
    },
  },
  towerlife: {
    title: "{who} · {job}",
    portrait: "Visitor",
    nodes: {
      start: {
        mood: "professional",
        text: "{line}",
        replies: [{ label: "Anything going on today?", next: "gossip" }, { label: "Looking for work? I could use someone.", next: "offer", action: "hire" }, { label: "Carry on.", next: null }],
      },
      gossip: { mood: "nervous", text: "{gossip}", replies: [{ label: "Thanks.", next: null }] },
      offer: { mood: "happy", text: "{offerText}", replies: [{ label: "{dealline}", next: null, action: "hire-yes" }, { label: "Too rich for me.", next: null }] },
      declined: { mood: "professional", text: "{offerText}", replies: [{ label: "Fair enough.", next: null }] },
    },
  },
  tunnels: {
    title: "{who}",
    portrait: "Visitor",
    nodes: {
      start: { mood: "nervous", text: "{line}", replies: [{ label: "What's down here?", next: "gossip" }, { label: "I was never here.", next: null }] },
      gossip: { mood: "nervous", text: "{gossip}", replies: [{ label: "Understood.", next: null }] },
    },
  },
  frontdesk: {
    title: "{who} · FRONT DESK",
    portrait: "Visitor",
    nodes: {
      start: {
        mood: "professional",
        text: "{line}",
        replies: [
          { label: "Any messages?", next: "messages" },
          { label: "What's on the calendar?", next: "agenda" },
          { label: "I need something handled.", next: null, action: "desk" },
          { label: "{trainask}", next: null, action: "train" },
          { label: "{seclabel}", next: null, action: "security" },
          { label: "Thanks. That's all.", next: null },
          { label: "We're done here. You're let go.", next: "fired", action: "fire" },
        ],
      },
      messages: { mood: "professional", text: "{messages}", replies: [{ label: "What's on the calendar?", next: "agenda" }, { label: "Thanks.", next: null }] },
      agenda: { mood: "professional", text: "{agenda}", replies: [{ label: "Any messages?", next: "messages" }, { label: "Thanks.", next: null }] },
      fired: { mood: "sad", text: "Understood. I'll clear my desk.", replies: [{ label: "Goodbye.", next: null }] },
    },
  },
  staff: {
    title: "{who} · YOUR {role}",
    portrait: "Visitor",
    nodes: {
      start: { mood: "professional", text: "{line}", replies: [{ label: "Keep it up.", next: null }, { label: "{trainask}", next: null, action: "train" }, { label: "We're done here. You're let go.", next: "fired", action: "fire" }] },
      fired: { mood: "sad", text: "Understood. I'll clear my desk.", replies: [{ label: "Goodbye.", next: null }] },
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
          { label: "Upper floors coming along?", next: "when" },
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
          { label: "What are you working on?", next: "build" },
          { label: "Does that actually pay?", next: "pay" },
          { label: "What's on the terminal?", next: "hack", need: { stat: "tech", min: 3 } },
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
        // each trade has its own welcome and its own ask (data/trades.ts)
        text: [
          "{manner} {who}, {shop}. {hello}",
          "{manner} {hello} I am {who}.",
          "{manner} {who} here. {hello}",
        ],
        replies: [{ label: "{ask}", next: null, action: "shop" }, { label: "Any chance of a better price?", next: "__check", once: "haggled-today", check: { kind: "persuade", base: 0.25, pass: "They glance at the back office, then lean in. \"For you. Ten percent off, today only.\"", fail: "\"The price is the price. Rent doesn't pay itself.\"", onPass: "haggle", passDisp: 2, failDisp: -2 } }, { label: "Anything going on today?", next: "gossip" }, { label: "Ever think about taking on a partner?", next: "invest" }, { label: "Just browsing.", next: null }],
      },
      // stakes in NPC businesses (data/stakes.ts): a share of the takings every hour
      invest: {
        mood: "surprised",
        text: "Invest? In us? {stakeline} A stake pays you a share of what we take, every hour, for as long as the doors are open.",
        replies: [
          { label: "A ƒ2,000 stake.", next: null, action: "stake", term: 2000 },
          { label: "A ƒ10,000 stake.", next: null, action: "stake", term: 10000 },
          { label: "Let me think about it.", next: "start" },
        ],
      },
      gossip: { mood: "nervous", text: "{gossip}", replies: [{ label: "Thanks.", next: null }, { label: "Back.", next: "start" }] },
      stock: { mood: "nervous", text: "The shelves are still being stocked. Come back soon, I promise it will be worth it.", replies: [{ label: "I will.", next: null }, { label: "Back.", next: "start" }] },
    },
  },
};

/** Lines with several takes: the same person says it differently depending on the hour, so you cannot recite them. */
function pickLine(text: string | string[], seed: string): string {
  if (typeof text === "string") return text;
  let h = Math.floor(Date.now() / 3600e3);
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) | 0;
  return text[Math.abs(h) % text.length];
}

const BYE = /goodbye|bye\.|never mind|carry on|just (looking|browsing)|nothing, thanks|not now|understood\.$/i;
/** Where someone is going, asked of anyone. */
const WHERE: DialogueNode = { mood: "professional", text: "{where}", replies: [] };
/** A shop that has done work for you remembers you, like an old customer. */
const ERRAND: DialogueNode = { mood: "happy", text: "{errand}", replies: [] };

/**
 * A conversation never dead-ends: answers lead back to the other questions ("Ask something else") until you say goodbye,
 * and anyone can be asked where they are headed. People stop walking while you talk to them.
 */
/** A closing answer ("I will.") gets a goodbye, not the welcome again. */
const FAREWELL: DialogueNode = {
  mood: "happy",
  text: ["Good. Take care of yourself out there.", "See you around, then.", "Good. Off you go.", "Mind the elevators. Take care.", "Until next time."],
  replies: [{ label: "Leave.", next: null }, { label: "Actually, one more thing.", next: "__again" }],
};
/** Coming back to the top of a conversation: no second introduction. */
const AGAIN = ["Anything else?", "What else can I do for you?", "Something else on your mind?", "Go on."];

export type TalkCtx = { rapport: Rapport; stats?: Partial<Stats> };
export function dialogueNode(key: string, node: string, vars: Record<string, string> = {}, ctx?: TalkCtx) {
  const dialogue = DIALOGUES[key] ?? DIALOGUES.visitor;
  if (node === "__bye") {
    const fillBye = (t: string) => t.replace(/\{(\w+)\}/g, (_, k: string) => vars[k] ?? clockWord(k));
    return { title: fillBye(dialogue.title), portrait: vars.portrait || dialogue.portrait, script: pickLine(FAREWELL.text, `${key}:bye:${vars.who ?? ""}`), mood: FAREWELL.mood, replies: FAREWELL.replies };
  }
  const again = node === "__again";
  const n = node === "__about" && vars.bio ? ABOUT : node === "__check" ? { text: vars.checkText ?? "...", mood: (vars.checkMood as DialogueNode["mood"]) ?? "professional", replies: [] } : node === "__errand" && vars.errand ? ERRAND : node === "__where" && vars.where ? WHERE : again ? dialogue.nodes.start : dialogue.nodes[node] ?? dialogue.nodes.start;
  const fill = (t: string) => t.replace(/\{(\w+)\}/g, (_, k: string) => vars[k] ?? clockWord(k));
  const isStart = n === dialogue.nodes.start;
  // a closing answer on a later node says goodbye; "Back." style links to the top skip the introduction
  let replies: DialogueReply[] = n.replies.map((r) => (!isStart && r.next === null && !r.action && !BYE.test(r.label) ? { ...r, next: "__bye" } : r.next === "start" ? { ...r, next: "__again" } : r));
  // depth: replies their memory of you does not allow are hidden, once-only answers vanish after use, checks show odds
  if (ctx) {
    replies = replies.filter((r) => allowed(r.when, ctx.rapport) && !(r.once && ctx.rapport.flags.includes(r.once)))
      .map((r) => (r.check ? { ...r, tag: `${CHECK_LABEL[r.check.kind]} ${Math.round(checkOdds(r.check.kind, ctx.stats, ctx.rapport.disp, r.check.base) * 100)}%` } : r));
  }
  if (isStart && vars.bio && !replies.some((r) => r.next === "__about")) replies = [{ label: ctx && ctx.rapport.flags.includes("about") ? "Good to see you again." : "How's your day going?", next: "__about" }, ...replies];
  if (isStart) {
    if (vars.errand) replies = [{ label: "About the job you did for me.", next: "__errand" }, ...replies];
    if (vars.where) replies = [...replies.filter((r) => !BYE.test(r.label) && r.next !== null || r.action), { label: "Off somewhere?", next: "__where" }, ...replies.filter((r) => r.next === null && !r.action)];
  } else if (!replies.some((r) => r.next === "__again")) {
    replies = [{ label: "Ask something else.", next: "__again" }, ...replies];
  }
  // there is always a plain way out of a conversation
  if (!replies.some((r) => r.next === null && !r.action)) replies = [...replies, { label: "Goodbye.", next: null }];
  replies = replies.map((r) => (r.label.includes("{") ? { ...r, label: fill(r.label) } : r));
  return {
    title: fill(dialogue.title),
    portrait: vars.portrait || dialogue.portrait,
    script: again ? pickLine(AGAIN, `${key}:again:${vars.who ?? ""}:${Date.now() >> 14}`) : (isStart && ctx ? (memoLine(ctx.rapport) ? memoLine(ctx.rapport) + " " : "") : "") + fill(pickLine(n.text, `${key}:${node}:${vars.who ?? ""}:${vars.shop ?? ""}`)),
    mood: ctx && tierOf(ctx.rapport.disp) === "hostile" ? "mad" : ctx && tierOf(ctx.rapport.disp) === "close" && n.mood === "professional" ? "happy" : n.mood,
    replies,
  };
}

/** Getting to know someone: their own story, and how you take it moves how they feel about you. */
const ABOUT: DialogueNode = {
  mood: "professional",
  text: "{bio}",
  replies: [
    { label: "That sounds hard. You deserve better than this place.", next: "__again", disp: 6, once: "kind" },
    { label: "Thanks for telling me.", next: "__again", disp: 2, once: "thanks" },
    { label: "Everybody here has a sob story.", next: "__again", disp: -7, once: "cold" },
  ],
};

/** Words that follow the real clock (user, Dec 18: "it's daytime in the city right now, keep note of that"):
 * {tonight} reads "today" from 6 AM to 6 PM, {tonight} otherwise; {timeofday} morning, afternoon, evening or night. */
export function clockWord(k: string, now = new Date()): string {
  const h = now.getHours();
  if (k === "tonight") return h >= 6 && h < 18 ? "today" : "tonight";
  if (k === "timeofday") return h >= 5 && h < 12 ? "morning" : h < 17 ? "afternoon" : h < 21 ? "evening" : "night";
  return "";
}

import type { Dialogue } from "./dialogues";

/**
 * New-player onboarding is a registration at Reception, with Mara Chen. It is data like every other conversation.
 * The copy is a first pass for the user to rewrite; the kit (water bottle, 7-day hostel voucher) is from the design notes.
 */
export const ONBOARDING_INTRO: Dialogue = {
  title: "MARA CHEN · RECEPTION",
  portrait: "Reception",
  nodes: {
    start: {
      mood: "professional",
      text: "Good evening. You are standing in the lobby of Shadow Tower, and by the look of you, you have nowhere else to be.",
      replies: [{ label: "I need work.", next: "work" }, { label: "I need a bed.", next: "bed" }],
    },
    work: {
      mood: "happy",
      text: "Everyone does. The tower hires slowly and bills quickly, so I would eat and sleep first. Work will still be here.",
      replies: [{ label: "How do I start?", next: "register" }],
    },
    bed: {
      mood: "happy",
      text: "That I can do. Every new arrival gets a hostel voucher, seven free nights. First, I need to register you.",
      replies: [{ label: "Register me.", next: "register" }],
    },
    register: {
      mood: "professional",
      text: "One form, one photograph. Step up to the desk and tell me who you are.",
      replies: [{ label: "Step up to the desk.", next: null }],
    },
  },
};

export const ONBOARDING_KIT: Dialogue = {
  title: "MARA CHEN · RECEPTION",
  portrait: "Reception",
  nodes: {
    start: {
      mood: "happy",
      text: "You are registered. Here is a bottle of water and your hostel voucher, good for seven nights. Sleep there to win your strength back.",
      replies: [{ label: "Thank you.", next: "last" }],
    },
    last: {
      mood: "professional",
      text: "The lifts are along the north wall. Mind the clinic bill if you collapse. Welcome to the tower.",
      replies: [{ label: "Enter the tower.", next: null }],
    },
  },
};

/** The intro plays every time until the building is complete; flip this to false at release to make it a one-time intro. */
export const INTRO_LOOPS_UNTIL_BUILDING_COMPLETE = true;
export const SEEN_INTRO_KEY = "salaryman.sim.seenIntro";
export const hasSeenIntro = (s: Pick<Storage, "getItem"> | undefined = globalThis.localStorage): boolean => {
  try { return s?.getItem(SEEN_INTRO_KEY) === "1"; } catch { return false; }
};
export const markIntroSeen = (s: Pick<Storage, "setItem"> | undefined = globalThis.localStorage): void => {
  try { s?.setItem(SEEN_INTRO_KEY, "1"); } catch { /* private mode */ }
};

/** Whether the intro plays now: always while it loops, otherwise only for a player who has never seen it. */
export const shouldPlayIntro = (s: Pick<Storage, "getItem"> | undefined = globalThis.localStorage): boolean =>
  INTRO_LOOPS_UNTIL_BUILDING_COMPLETE || !hasSeenIntro(s);

/** The story before the building: how the player ends up at the lobby doors. */
export const ONBOARDING_PROLOGUE: readonly string[] = [
  "The server took you in at the bottom of the night.",
  "No home, no desk, a name on a list somewhere in Pablo Corp.",
  "Ahead of you, Shadow Tower. The lights are on. The doors are not locked.",
];

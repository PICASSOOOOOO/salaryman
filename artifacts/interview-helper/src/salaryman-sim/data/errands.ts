import { brandOf } from "./brands";
/**
 * Errands (user, Dec 16): the features in salaryman's widgets are run by the same people who run the tower's shops.
 * When something happens through a widget (a call, a campaign, a ticket, a job, an org change), the shop that does
 * that kind of work did it, and the sim shows it: a bell, a short story to read, and a waypoint to the shop.
 * Catch it live and the camera goes to watch them work; any key, tap or mouse move brings it back to you.
 */
export type AppNotice = { id: number; type: string; title: string; body: string; createdAt: string };
export type Errand = { id: number; shop: string; title: string; story: string[]; at: number; live: boolean; read: boolean };

/** Which shop does which kind of work. Shop names are the lobby's businesses. */
const WHO: Array<[RegExp, string, string]> = [
  [/^suite_/, "Meeting Room", "took the message at your door"],
  [/missed_call|voicemail|^dm$/, "Phone", "took the call"],
  [/campaign/, "Radio", "ran the campaign"],
  [/ticket|dev_task/, "Terminal Repair", "worked the ticket"],
  [/^job_/, "Public Workspace", "handled the hiring"],
  [/^org_/, "Meeting Room", "sat the meeting"],
  [/referral|fiat|bank|payment/, "Banco Ombra", "settled the account"],
  [/alpha|school|course/, "School", "reviewed the file"],
  [/media|data_deletion/, "Public Lockers", "filed the papers"],
];

/**
 * Only the player's own business becomes an errand. Site plumbing (automatic error reports, system and admin
 * alerts, debug notices) never shows up in the sim (user, Dec 16).
 */
export function isPlayerNotice(n: AppNotice): boolean {
  return !/error|auto|system|admin|debug|alert|crash|health|deploy|security_scan/i.test(n.type) && !/^auto-?error|unhandled|exception|stack trace/i.test(n.title ?? "");
}

export function errandFor(n: AppNotice, sessionStart: number, now = Date.now()): Errand {
  const hit = WHO.find(([re]) => re.test(n.type));
  const shop = hit?.[1] ?? "Public Workspace";
  const verb = hit?.[2] ?? "took care of it";
  const at = Date.parse(n.createdAt) || now;
  const title = n.title || "A job for you";
  const story = [
    `You hired ${brandOf(shop).name} for this. The crew ${verb}.`,
    n.body ? `"${n.body}"` : "",
    at >= sessionStart ? "They are on it now. Go and watch them work, or set a waypoint and walk over." : "It was done while you were away. They remember you; stop by any time.",
  ].filter(Boolean);
  return { id: n.id, shop, title, story, at, live: at >= sessionStart, read: false };
}

export const ERRANDS_SEEN_KEY = "salaryman.errands.seen";

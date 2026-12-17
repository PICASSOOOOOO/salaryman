// The sim's save follows the player between devices (user, Dec 17: "locked and vacant on mobile" after buying the suite
// on desktop). Every salaryman.* key kept on the device travels as one bundle to the account; the newest bundle wins.
// On open: if the account holds a bundle newer than the last one this device synced, it is written into the device
// before the world loads. While playing, the device sends its bundle every 30 seconds and when the page is hidden.
export const SYNC_AT_KEY = "salaryman.sync.at"; // when this device last pulled or pushed (not itself synced)
const SKIP = new Set([SYNC_AT_KEY, "salaryman.liveView"]);

export function collect(storage: Storage = localStorage): Record<string, string> {
  const out: Record<string, string> = {};
  for (let i = 0; i < storage.length; i++) {
    const k = storage.key(i);
    if (k && k.startsWith("salaryman.") && !SKIP.has(k)) out[k] = storage.getItem(k) ?? "";
  }
  return out;
}
/** How far a save has come: a suite outweighs everything, then XP and money. */
export function progress(keys: Record<string, string>): number {
  try {
    const g = JSON.parse(keys["salaryman.sim.save"] ?? "null") as { lease?: unknown; xp?: number; cash?: number; bank?: number } | null;
    if (!g) return 0;
    return (g.lease ? 1e9 : 0) + (Number(g.xp) || 0) * 10 + (Number(g.cash) || 0) + (Number(g.bank) || 0);
  } catch { return 0; }
}
/** Take the account's bundle when it is newer than what this device last synced. A device syncing for the first time
 * keeps its own save if it has come further (so a fresh phone never wipes a desktop's progress, or the reverse). */
export function shouldPull(serverAt: number | undefined, localSyncAt: number, serverProgress = 1, localProgress = 0): boolean {
  if (typeof serverAt !== "number" || serverAt <= localSyncAt) return false;
  if (localSyncAt === 0 && localProgress > serverProgress) return false;
  return true;
}
export function apply(keys: Record<string, string>, storage: Storage = localStorage): void {
  for (const [k, v] of Object.entries(keys)) if (k.startsWith("salaryman.") && !SKIP.has(k)) storage.setItem(k, v);
}
const base = () => (import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? "/";
const localAt = () => Number(localStorage.getItem(SYNC_AT_KEY) ?? 0) || 0;

/** Before the world loads: bring in a newer save from the account. Never throws; offline just plays the device save. */
export async function pullSave(): Promise<"pulled" | "kept"> {
  try {
    const r = await fetch(`${base()}api/account/sim-save`, { credentials: "include" });
    if (!r.ok) return "kept";
    const j = (await r.json()) as { save?: { at: number; keys: Record<string, string> } | null };
    if (j.save && shouldPull(j.save.at, localAt(), progress(j.save.keys), progress(collect()))) {
      apply(j.save.keys);
      localStorage.setItem(SYNC_AT_KEY, String(j.save.at));
      return "pulled";
    }
  } catch { /* offline */ }
  return "kept";
}
/** Send this device's save to the account. */
export async function pushSave(): Promise<void> {
  try {
    const at = Date.now();
    const r = await fetch(`${base()}api/account/sim-save`, { method: "PUT", credentials: "include", keepalive: true, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ at, keys: collect() }) });
    if (r.ok) localStorage.setItem(SYNC_AT_KEY, String(at));
  } catch { /* offline: try again next time */ }
}

// Other players on the same floor of the same city (user, Dec 17: one world). Each client sends where it stands once a
// second and gets back everyone else on that floor; their bodies glide between the reported spots.
export type RemotePlayer = { id: string; name: string; x: number; y: number; look: "boy" | "girl"; ride?: string; role?: string; warp?: boolean };
const base = () => (import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? "/";
export async function sendPresence(floor: string, x: number, y: number, look: string, leave = false, ride?: string, role?: string, warp?: boolean): Promise<RemotePlayer[] | null> {
  try {
    const r = await fetch(`${base()}api/sim/world/${floor.replace(/^floor-/, "")}/presence`, { method: "POST", credentials: "include", keepalive: leave, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ x, y, look, leave, ride, role, warp: warp || undefined }) });
    if (!r.ok) return null;
    return ((await r.json()) as { players: RemotePlayer[] }).players;
  } catch { return null; }
}

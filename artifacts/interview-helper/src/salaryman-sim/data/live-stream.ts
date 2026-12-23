// The city's live stream (user, Dec 17: changes must show "instantly", Star Citizen in mind): one server-sent event
// connection per player. Purchases, items on the floor and suites taken arrive the moment they happen.
export type LiveEvent =
  | { type: "hello"; city: string }
  | { type: "shelf"; shop: string; item: string; count: number }
  | { type: "restock"; shop: string }
  | { type: "items"; floor: string }
  | { type: "suites" }
  | { type: "deals" }
  | { type: "party" }
  | { type: "market" }
  | { type: "elevators" }
  | { type: "say"; floor: string; from: string; name: string; text: string; x: number; y: number }
  | { type: "signal"; floor: string; from: string; name: string; data: unknown }
  | { type: "ring"; slot: string; door: string; from: string; name: string }
  | { type: "letin"; slot: string; door: string; ok: boolean; name: string };
const base = () => (import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? "/";
/** Opens the stream; reconnects by itself (EventSource does). Returns a closer. */
export function openLiveStream(on: (e: LiveEvent) => void): () => void {
  if (typeof EventSource === "undefined") return () => undefined;
  const es = new EventSource(`${base()}api/sim/world/stream?tz=${-new Date().getTimezoneOffset()}`, { withCredentials: true });
  es.onmessage = (m) => { try { on(JSON.parse(m.data) as LiveEvent); } catch { /* bad line */ } };
  return () => es.close();
}

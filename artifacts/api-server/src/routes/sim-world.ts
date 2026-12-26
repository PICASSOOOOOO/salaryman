import { Router, type IRouter } from "express";
import { and, desc, eq, gt, gte, inArray, isNull, lt, sql } from "drizzle-orm";
import { appointmentsTable, db, fiatTopupsTable, notificationsTable, organizationsTable, orgMembersTable, simDealsTable, simEnterprisesTable, simFloorItemsTable, simPayoutsTable, simShelvesTable, simSuitesTable, simOrgRanksTable, simOrgAccountsTable, simOrgLedgerTable, simListingsTable, usersTable } from "@workspace/db";
import { getSpendableFiat, spendFiat } from "../lib/fiat-wallet";
import { isPicassoOrgOwner, isPlatformAdminEmail } from "../lib/plan";
import { getMarketIndex } from "./real-estate";
import { act as partyAct, answer as partyAnswer, invite as partyInvite, invitesFor, leave as partyLeave, partyOf, startQuest, touch as partyTouch, type Act, type Party } from "../lib/sim-party";
import { callCar, cancelCall, carsView, CARS as LIFT_CARS, type Car as LiftCar } from "../lib/sim-elevators";

/**
 * SALARYMAN's shared floors (user, Dec 17): everything lying on a floor is one world for everyone on this server.
 *   GET  /sim/world/:floor/items?since=<ms>  items changed since then (removed ones too), and the server's clock
 *   POST /sim/world/:floor/items             { put: [...], remove: [ids] }: what this player changed
 *   POST /sim/world/:floor/claim             { id }: pick up dropped cash; only the first claim gets it
 */
const router: IRouter = Router();

/**
 * The player's city (user, Dec 17: "be careful with VPNs ... it's persistent per city"): set once, the first time they
 * open the sim, from the UTC offset their device reports, then kept on the account. A VPN or a changed device clock
 * never moves anyone; going to another city will be an in-game journey (not built yet).
 */
const CITY_CACHE = new Map<string, string>();
async function cityOf(userId: string, offsetHint: unknown): Promise<string> {
  const hit = CITY_CACHE.get(userId);
  if (hit) return hit;
  const city0 = await cityFromDb(userId, offsetHint);
  CITY_CACHE.set(userId, city0);
  return city0;
}
async function cityFromDb(userId: string, offsetHint: unknown): Promise<string> {
  const [row] = await db.select({ gameSettings: usersTable.gameSettings }).from(usersTable).where(eq(usersTable.id, userId));
  const gs = (row?.gameSettings ?? {}) as Record<string, unknown>;
  if (typeof gs.simCity === "string" && gs.simCity) return gs.simCity;
  const off = Number(offsetHint);
  const city = `utc${Number.isFinite(off) && Math.abs(off) <= 14 * 60 ? Math.round(off / 60) : 0}`;
  await db.update(usersTable).set({ gameSettings: { ...gs, simCity: city } }).where(eq(usersTable.id, userId));
  return city;
}
const FLOOR = /^(0[1-9]|[1-6][0-9]|B[1-6])$/;
const ITEM = /^(litter-|lamp-|cash-|park-|leak-|tag-|liftpanel-|air-|fuse-|missing-)[\w%.:-]{1,90}$/;
const SPRITES = new Set(["litter", "lamp-dead", "lamp-lit", "cash-drop", "pipe-leak", "pipe-fixed", "wall-tag-e", "wall-tag-w", "wall-clean", "liftpanel-dead", "liftpanel-ok", "airfilter-clogged", "airfilter-ok", "fusebox-blown", "fusebox-ok", "missing-free"]);
const INTERACTIONS = new Set(["pickup", "repair", "ride"]);
// a parked scooter: paint, engine, add-ons (the same look the presence ping carries)
const SCOOTER_SPRITE = /^scooter-[a-z]{2,10}_(electric|gas)_[a-z,]{0,40}$/;
const LIVE_CAP = 400;
const CASH_CAP = 10_000;

type Put = { id: string; sprite: string; x: number; y: number; interaction?: string | null; fiat?: number | null };
const okPut = (p: unknown): p is Put => {
  const o = p as Put;
  return !!o && typeof o.id === "string" && ITEM.test(o.id) && (SPRITES.has(o.sprite) || (o.id.startsWith("park-") && SCOOTER_SPRITE.test(o.sprite))) && Number.isInteger(o.x) && Number.isInteger(o.y)
    && o.x >= 0 && o.x < 400 && o.y >= 0 && o.y < 400
    && (o.interaction == null || INTERACTIONS.has(o.interaction))
    && (o.fiat == null || (Number.isInteger(o.fiat) && o.fiat > 0 && o.fiat <= CASH_CAP));
};

// ── Live changes, pushed ────────────────────────────────────────────────────
// One open stream per player (server-sent events). The moment something changes in a city (a purchase, an item
// dropped or picked up, a suite taken), every player in that city hears it at once (user, Dec 17: "it should
// disappear instantly"). Kept in this server's memory: one instance for now (see the load note in docs/sim).
type Stream = { write: (s: string) => void; userId?: string };
const STREAMS = new Map<string, Set<Stream>>();
const STATS = { started: Date.now(), events: 0, requests: 0 };
function broadcast(city: string, event: Record<string, unknown>): void {
  const set = STREAMS.get(city);
  STATS.events++;
  if (!set) return;
  const line = `data: ${JSON.stringify(event)}\n\n`;
  for (const s of set) { try { s.write(line); } catch { set.delete(s); } }
}
/** Sends an event only to the given players' streams in a city (talking nearby, voice signals). */
function sendTo(city: string, userIds: Set<string>, event: Record<string, unknown>): void {
  const set = STREAMS.get(city);
  STATS.events++;
  if (!set || !userIds.size) return;
  const line = `data: ${JSON.stringify(event)}\n\n`;
  for (const s of set) if (s.userId && userIds.has(s.userId)) { try { s.write(line); } catch { set.delete(s); } }
}
router.use("/sim/world", (_req, _res, next) => { STATS.requests++; next(); });
router.get("/sim/world/stream", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Login required" }); return; }
  const city = await cityOf(req.user.id, req.query.tz);
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  res.flushHeaders?.();
  const me: Stream = { write: (s) => { res.write(s); }, userId: req.user.id };
  let set = STREAMS.get(city);
  if (!set) { set = new Set(); STREAMS.set(city, set); }
  set.add(me);
  res.write(`data: ${JSON.stringify({ type: "hello", city })}\n\n`);
  // a comment every 25 s keeps proxies from closing a quiet stream
  const ping = setInterval(() => { try { res.write(": ping\n\n"); } catch { /* closed */ } }, 25_000);
  req.on("close", () => { clearInterval(ping); set?.delete(me); });
});
// what the server is carrying (user, Dec 17: "monitor hosting workloads with so many guests")
// the live market for the tower (user, Dec 17: "make sure our economy follows bitcoin, and our own economy"): the same
// cached index the app's real estate and gold economy use, so one bitcoin price moves the whole site
router.get("/sim/world/macro", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Login required" }); return; }
  const m = await getMarketIndex();
  res.json({ btcUsd: m.status === "unavailable" || !m.btcUsd ? null : m.btcUsd, status: m.status, asOf: m.asOf, appMultiplier: m.multiplier });
});
router.get("/sim/world/load", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Login required" }); return; }
  const cities: Record<string, { streams: number; onFloors: number }> = {};
  for (const [c, set] of STREAMS) cities[c] = { streams: set.size, onFloors: 0 };
  let onFloors = 0;
  for (const [k, room] of PRESENCE) { const c = k.split(":")[0]; onFloors += room.size; (cities[c] ??= { streams: 0, onFloors: 0 }).onFloors += room.size; }
  const m = process.memoryUsage();
  const up = (Date.now() - STATS.started) / 1000;
  res.json({ players: onFloors, streams: [...STREAMS.values()].reduce((a, s) => a + s.size, 0), cities, memoryMB: Math.round(m.rss / 1048576), heapMB: Math.round(m.heapUsed / 1048576), uptimeMin: Math.round(up / 60), requestsPerSec: Math.round((STATS.requests / Math.max(1, up)) * 10) / 10, eventsSent: STATS.events });
});

// ── Dev tokens: real money into the tower ───────────────────────────────────
// (user, Dec 17) ƒ bought with real money in the app's fiat menu (Stripe top-ups, sold as dev tokens) can be brought
// into SALARYMAN. Only real-money ƒ can cross, never the app's starter or earned ƒ, so the sim's ledger can always
// tell real money from house money. What has crossed is kept on the account (simDevTokensMoved).
async function devTokensAvailable(userId: string, tx: typeof db = db): Promise<{ bought: number; moved: number; available: number }> {
  const [sum] = await tx.select({ n: sql<number>`coalesce(sum(${fiatTopupsTable.fiatAmount}), 0)::int` }).from(fiatTopupsTable).where(and(eq(fiatTopupsTable.userId, userId), eq(fiatTopupsTable.status, "completed")));
  const [row] = await tx.select({ gameSettings: usersTable.gameSettings }).from(usersTable).where(eq(usersTable.id, userId));
  const moved = Number(((row?.gameSettings ?? {}) as Record<string, unknown>).simDevTokensMoved ?? 0) || 0;
  const bought = Number(sum?.n ?? 0);
  const wallet = await getSpendableFiat(userId);
  return { bought, moved, available: Math.max(0, Math.min(bought - moved, wallet.spendable)) };
}
// ── Plan bonus (user, Dec 19: "money spent on salaryman paid features should transfer in monthly as fiat to be spent
// as a bonus in game but can't be pulled out"): every paid plan invoice (recorded by the Stripe webhook as
// simPlanPaidCents) becomes ƒ in the tower at the dev-token rate (ƒ1,000 = $1, so ƒ10 a cent). Bonus ƒ is in-game only:
// it never counts as earned, so it can never be cashed out. What has been credited is kept (simPlanBonusFiat).
const PLAN_FIAT_PER_CENT = 10;
router.post("/sim/world/plan-bonus/claim", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Login required" }); return; }
  try {
    const out = await db.transaction(async (tx) => {
      const [u] = await tx.select({ gameSettings: usersTable.gameSettings }).from(usersTable).where(eq(usersTable.id, req.user.id)).for("update");
      const gs = (u?.gameSettings ?? {}) as Record<string, unknown>;
      const paidCents = Number(gs.simPlanPaidCents ?? 0) || 0;
      const credited = Number(gs.simPlanBonusFiat ?? 0) || 0;
      const due = Math.max(0, paidCents * PLAN_FIAT_PER_CENT - credited);
      if (due > 0) await tx.update(usersTable).set({ gameSettings: { ...gs, simPlanBonusFiat: credited + due } }).where(eq(usersTable.id, req.user.id));
      return { credited: due, total: credited + due, paidUsd: paidCents / 100 };
    });
    res.json(out);
  } catch (err) { console.error("[sim-world] plan bonus", err); res.status(500).json({ error: "Could not claim plan bonus" }); }
});
router.get("/sim/world/dev-tokens", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Login required" }); return; }
  try { const d = await devTokensAvailable(req.user.id); res.json({ available: d.available, bought: d.bought, moved: d.moved }); }
  catch (err) { console.error("[sim-world] dev tokens", err); res.status(500).json({ error: "Could not read dev tokens" }); }
});
router.post("/sim/world/dev-tokens/bring", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Login required" }); return; }
  const amount = Number(req.body?.amount);
  const requestId = String(req.body?.requestId ?? "").slice(0, 80);
  if (!Number.isInteger(amount) || amount <= 0 || amount > 10_000_000 || !requestId) { res.status(400).json({ ok: false, error: "Bad amount" }); return; }
  try {
    const out = await db.transaction(async (tx) => {
      const [u] = await tx.select({ gameSettings: usersTable.gameSettings }).from(usersTable).where(eq(usersTable.id, req.user.id)).for("update");
      const gs = (u?.gameSettings ?? {}) as Record<string, unknown>;
      const d = await devTokensAvailable(req.user.id, tx as unknown as typeof db);
      if (amount > d.available) return { ok: false as const, error: "NOT ENOUGH DEV TOKENS", available: d.available };
      const spent = await spendFiat(tx, { userId: req.user.id, amountFiat: amount, description: "Dev tokens into SALARYMAN", kind: "sim_transfer", idempotencyKey: `sim-dev-tokens:${req.user.id}:${requestId}` });
      if (!spent.ok) return { ok: false as const, error: spent.error, available: d.available };
      if (!spent.duplicate) await tx.update(usersTable).set({ gameSettings: { ...gs, simDevTokensMoved: d.moved + amount } }).where(eq(usersTable.id, req.user.id));
      return { ok: true as const, moved: amount, available: d.available - amount, duplicate: !!spent.duplicate };
    });
    res.json(out);
  } catch (err) { console.error("[sim-world] bring dev tokens", err); res.status(500).json({ ok: false, error: "Could not move dev tokens" }); }
});

// The owner's money report (user, Dec 17: "keep track of which fiat is ours and which is real money"): real money
// that came in as dev tokens, what of it crossed into the tower, and the ƒ players took in by source (earned, house,
// dev tokens) from their synced saves. Picasso admins and the Picasso org owner only.
router.get("/sim/world/money-report", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Login required" }); return; }
  const ok = isPlatformAdminEmail(req.user?.email) || (await isPicassoOrgOwner(req.user.id));
  if (!ok) { res.status(403).json({ error: "Owner only" }); return; }
  try {
    const [bought] = await db.select({ fiat: sql<number>`coalesce(sum(${fiatTopupsTable.fiatAmount}), 0)::bigint`, cents: sql<number>`coalesce(sum(${fiatTopupsTable.amountCents}), 0)::bigint`, buyers: sql<number>`count(distinct ${fiatTopupsTable.userId})::int` }).from(fiatTopupsTable).where(eq(fiatTopupsTable.status, "completed"));
    const rows = await db.select({ gs: usersTable.gameSettings }).from(usersTable).where(sql`${usersTable.gameSettings} is not null`).limit(20000);
    let moved = 0, players = 0;
    const took = { earned: 0, house: 0, devTokens: 0 };
    for (const r of rows) {
      const gs = (r.gs ?? {}) as Record<string, unknown>;
      moved += Number(gs.simDevTokensMoved ?? 0) || 0;
      const keys = ((gs.simSave as { keys?: Record<string, string> } | undefined)?.keys) ?? {};
      const raw = keys["salaryman.sim.fiatLedger"];
      if (!raw) continue;
      try { const l = JSON.parse(raw) as Partial<typeof took>; players++; took.earned += Number(l.earned) || 0; took.house += Number(l.house) || 0; took.devTokens += Number(l.devTokens) || 0; } catch { /* skip a bad save */ }
    }
    res.json({ realMoney: { fiat: Number(bought?.fiat ?? 0), usd: Number(bought?.cents ?? 0) / 100, buyers: Number(bought?.buyers ?? 0) }, devTokensInTower: moved, players, took });
  } catch (err) { console.error("[sim-world] money report", err); res.status(500).json({ error: "Could not build the report" }); }
});

router.get("/sim/world/:floor/items", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Login required" }); return; }
  const floor = String(req.params.floor).replace(/^floor-/, ""); // the world's own ids read floor-01
  if (!FLOOR.test(floor)) { res.status(400).json({ error: "bad floor" }); return; }
  const since = Number(req.query.since ?? 0);
  try {
    const now = Date.now();
    const city = await cityOf(req.user.id, req.query.tz);
    const rows = await db.select().from(simFloorItemsTable).where(since > 0
      ? and(eq(simFloorItemsTable.city, city), eq(simFloorItemsTable.floorId, floor), gt(simFloorItemsTable.updatedAt, new Date(since - 2000)))
      : and(eq(simFloorItemsTable.city, city), eq(simFloorItemsTable.floorId, floor), eq(simFloorItemsTable.removed, false)));
    res.json({
      now,
      city,
      items: rows.map((r) => ({ id: r.itemId, sprite: r.sprite, x: r.x, y: r.y, interaction: r.interaction, fiat: r.fiat, removed: r.removed })),
    });
  } catch (err) {
    console.error("[sim-world] get", err);
    res.status(500).json({ error: "Failed to load the floor" });
  }
});

router.post("/sim/world/:floor/items", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Login required" }); return; }
  const floor = String(req.params.floor).replace(/^floor-/, ""); // the world's own ids read floor-01
  if (!FLOOR.test(floor)) { res.status(400).json({ error: "bad floor" }); return; }
  const body = req.body as { put?: unknown[]; remove?: unknown[] };
  const put = (Array.isArray(body.put) ? body.put : []).filter(okPut).slice(0, 60);
  const remove = (Array.isArray(body.remove) ? body.remove : []).filter((x): x is string => typeof x === "string" && ITEM.test(x) && !x.startsWith("cash-")).slice(0, 60);
  try {
    const city = await cityOf(req.user.id, null);
    if (put.length) {
      const [{ live }] = await db.select({ live: sql<number>`count(*)::int` }).from(simFloorItemsTable).where(and(eq(simFloorItemsTable.city, city), eq(simFloorItemsTable.floorId, floor), eq(simFloorItemsTable.removed, false)));
      const room = Math.max(0, LIVE_CAP - live);
      for (const p of put.slice(0, Math.max(room, put.filter((q) => /^(lamp-|leak-|tag-|liftpanel-|air-|fuse-)/.test(q.id)).length))) {
        await db.insert(simFloorItemsTable)
          .values({ city, floorId: floor, itemId: p.id, sprite: p.sprite, x: p.x, y: p.y, interaction: p.interaction ?? null, fiat: p.fiat ?? null, removed: false, updatedAt: new Date() })
          .onConflictDoUpdate({ target: [simFloorItemsTable.city, simFloorItemsTable.floorId, simFloorItemsTable.itemId], set: { sprite: p.sprite, x: p.x, y: p.y, interaction: p.interaction ?? null, removed: false, updatedAt: new Date() } });
      }
    }
    for (const id of remove) {
      await db.update(simFloorItemsTable).set({ removed: true, updatedAt: new Date() }).where(and(eq(simFloorItemsTable.city, city), eq(simFloorItemsTable.floorId, floor), eq(simFloorItemsTable.itemId, id)));
    }
    if (put.length || remove.length) broadcast(city, { type: "items", floor });
    res.json({ ok: true });
  } catch (err) {
    console.error("[sim-world] post", err);
    res.status(500).json({ error: "Failed to save the floor" });
  }
});

router.post("/sim/world/:floor/claim", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Login required" }); return; }
  const floor = String(req.params.floor).replace(/^floor-/, ""); // the world's own ids read floor-01
  const id = String((req.body as { id?: unknown }).id ?? "");
  if (!FLOOR.test(floor) || !ITEM.test(id)) { res.status(400).json({ error: "bad item" }); return; }
  try {
    const city = await cityOf(req.user.id, null);
    // only one claim flips removed from false to true; everyone else is told it is gone
    const rows = await db.update(simFloorItemsTable).set({ removed: true, updatedAt: new Date() })
      .where(and(eq(simFloorItemsTable.city, city), eq(simFloorItemsTable.floorId, floor), eq(simFloorItemsTable.itemId, id), eq(simFloorItemsTable.removed, false)))
      .returning({ fiat: simFloorItemsTable.fiat });
    if (rows.length) broadcast(city, { type: "items", floor });
    res.json({ ok: rows.length > 0, fiat: rows[0]?.fiat ?? 0 });
  } catch (err) {
    console.error("[sim-world] claim", err);
    res.status(500).json({ error: "Failed to claim" });
  }
});

// ── Who else is on the floor ────────────────────────────────────────────────
// Players in the same city and on the same floor see each other (user, Dec 17: one world). Positions live in memory
// only (they are gone a few seconds after someone stops sending), keyed by city and floor; the name shown is the
// player's username, never their real name.
type Presence = { id: string; name: string; x: number; y: number; look: string; ride?: string; role?: string; warp?: boolean; at: number };
const PRESENCE = new Map<string, Map<string, Presence>>();
const NAME_CACHE = new Map<string, { name: string; city: string; at: number }>();
const STALE_MS = 6000;
async function whoAmI(userId: string): Promise<{ name: string; city: string }> {
  const hit = NAME_CACHE.get(userId);
  if (hit && Date.now() - hit.at < 5 * 60_000) return hit;
  const [row] = await db.select({ username: usersTable.username }).from(usersTable).where(eq(usersTable.id, userId));
  const city = await cityOf(userId, null);
  const v = { name: (row?.username ?? "").toUpperCase().slice(0, 20) || "PLAYER", city, at: Date.now() };
  NAME_CACHE.set(userId, v);
  return v;
}
router.post("/sim/world/:floor/presence", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Login required" }); return; }
  const floor = String(req.params.floor).replace(/^floor-/, ""); // the world's own ids read floor-01
  const b = req.body as { x?: unknown; y?: unknown; look?: unknown; leave?: unknown; ride?: unknown; role?: unknown; warp?: unknown };
  if (!FLOOR.test(floor)) { res.status(400).json({ error: "bad floor" }); return; }
  try {
    const me = await whoAmI(req.user.id);
    const now = Date.now();
    // a player is on one floor at a time
    for (const [k, m] of PRESENCE) if (!k.endsWith(`:${floor}`) || !k.startsWith(`${me.city}:`)) m.delete(req.user.id);
    const key = `${me.city}:${floor}`;
    let room = PRESENCE.get(key);
    if (!room) { room = new Map(); PRESENCE.set(key, room); }
    const x = Number(b.x), y = Number(b.y);
    if (b.leave === true) room.delete(req.user.id);
    else if (Number.isFinite(x) && Number.isFinite(y) && x >= 0 && y >= 0 && x < 400 && y < 400) {
      room.set(req.user.id, { id: req.user.id, name: me.name, x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10, look: b.look === "girl" ? "girl" : "boy", ride: typeof b.ride === "string" && /^[a-z]{2,10}\|(electric|gas)\|[a-z,]{0,90}$/.test(b.ride) ? b.ride : undefined, role: b.role === "owner" || b.role === "staff" ? b.role : "guest", warp: b.warp === true || undefined, at: now });
    }
    const players: Array<Omit<Presence, "at">> = [];
    for (const [id, p] of room) {
      if (now - p.at > STALE_MS) { room.delete(id); continue; }
      if (id !== req.user.id) players.push({ id: `p${hashId(id)}`, name: p.name, x: p.x, y: p.y, look: p.look, ride: p.ride, role: p.role, warp: p.warp });
    }
    res.json({ players: players.slice(0, 60) });
  } catch (err) {
    console.error("[sim-world] presence", err);
    res.status(500).json({ error: "Failed" });
  }
});
// ── Talking nearby ──────────────────────────────────────────────────────────
// (user, Dec 18: proximity chat, with what is said shown over the speaker's head.) A line goes out on the city's
// stream with where the speaker stands; each client shows it only if the speaker is on its floor and within range.
const SAID = new Map<string, number>();
const SAY_RANGE = 14;
const VOICE_RANGE = 20;
router.post("/sim/world/:floor/say", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Login required" }); return; }
  const floor = String(req.params.floor).replace(/^floor-/, "");
  if (!FLOOR.test(floor)) { res.status(400).json({ error: "bad floor" }); return; }
  const text = String((req.body as { text?: unknown })?.text ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, 140);
  if (!text) { res.status(400).json({ error: "empty" }); return; }
  const last = SAID.get(req.user.id) ?? 0;
  if (Date.now() - last < 800) { res.status(429).json({ error: "slow down" }); return; }
  SAID.set(req.user.id, Date.now());
  try {
    const me = await whoAmI(req.user.id);
    const here = PRESENCE.get(`${me.city}:${floor}`)?.get(req.user.id);
    if (!here) { res.status(409).json({ error: "not on this floor" }); return; }
    // only players on this floor within earshot hear it (and the speaker's own other tabs)
    const ears = new Set<string>();
    for (const [id, p] of PRESENCE.get(`${me.city}:${floor}`) ?? []) {
      if (id !== req.user.id && Date.now() - p.at <= STALE_MS && Math.hypot(p.x - here.x, p.y - here.y) <= SAY_RANGE) ears.add(id);
    }
    sendTo(me.city, ears, { type: "say", floor, from: `p${hashId(req.user.id)}`, name: me.name, text, x: here.x, y: here.y });
    res.json({ ok: true });
  } catch (err) {
    console.error("[sim-world] say", err);
    res.status(500).json({ error: "Failed" });
  }
});
// ── Voice nearby ────────────────────────────────────────────────────────────
// (user, Dec 18: proximity voice chat.) Players' browsers talk to each other directly (WebRTC); the server only passes
// the handshake along, and only between two players standing on the same floor within range.
const SIGNALS = new Map<string, { n: number; at: number }>();
router.post("/sim/world/:floor/signal", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Login required" }); return; }
  const floor = String(req.params.floor).replace(/^floor-/, "");
  const b = req.body as { to?: unknown; data?: unknown };
  if (!FLOOR.test(floor) || typeof b.to !== "string" || !/^p[0-9a-z]{1,12}$/.test(b.to)) { res.status(400).json({ error: "bad request" }); return; }
  const data = JSON.stringify(b.data ?? null);
  if (data.length > 12_000) { res.status(413).json({ error: "too big" }); return; }
  const rate = SIGNALS.get(req.user.id);
  const now = Date.now();
  if (rate && now - rate.at < 10_000 && rate.n >= 60) { res.status(429).json({ error: "slow down" }); return; }
  SIGNALS.set(req.user.id, rate && now - rate.at < 10_000 ? { n: rate.n + 1, at: rate.at } : { n: 1, at: now });
  try {
    const me = await whoAmI(req.user.id);
    const room = PRESENCE.get(`${me.city}:${floor}`);
    const here = room?.get(req.user.id);
    const target = playerByOpaque(me.city, b.to);
    const there = target ? room?.get(target.id) : undefined;
    if (!here || !there || Math.hypot(here.x - there.x, here.y - there.y) > VOICE_RANGE) { res.status(409).json({ error: "not in range" }); return; }
    sendTo(me.city, new Set([there.id]), { type: "signal", floor, from: `p${hashId(req.user.id)}`, name: me.name, data: b.data ?? null });
    res.json({ ok: true });
  } catch (err) {
    console.error("[sim-world] signal", err);
    res.status(500).json({ error: "Failed" });
  }
});
// ── Deals between players ───────────────────────────────────────────────────
// (user, Dec 17) Lend to or invest in another player standing on the same floor. The client takes or gives the cash on
// its side once the server says yes; every money step here is a guarded status change, so it can only happen once.
function playerByOpaque(city: string, opaque: string): { id: string; name: string } | null {
  for (const [k, room] of PRESENCE) {
    if (!k.startsWith(`${city}:`)) continue;
    for (const [id, p] of room) if (`p${hashId(id)}` === opaque) return { id, name: p.name };
  }
  return null;
}
const dealView = (d: typeof simDealsTable.$inferSelect, me: string) => ({
  id: d.id, kind: d.kind, mine: d.fromUserId === me, from: d.fromName, to: d.toName, amount: d.amount, owe: d.owe,
  due: d.due.getTime(), status: d.status, repaid: d.repaid,
  claimable: d.fromUserId === me ? (d.status.startsWith("family") ? 0 : Math.max(0, d.repaid - d.lenderClaimed)) + (["declined", "cancelled"].includes(d.status) && !d.refunded ? d.amount : 0) : 0,
});
router.get("/sim/world/deals", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Login required" }); return; }
  try {
    const me = req.user.id;
    const rows = await db.select().from(simDealsTable).where(sql`(${simDealsTable.fromUserId} = ${me} or ${simDealsTable.toUserId} = ${me}) and ${simDealsTable.createdAt} > now() - interval '60 days'`).limit(100);
    res.json({ deals: rows.map((d) => dealView(d, me)) });
  } catch (err) { console.error("[sim-world] deals", err); res.status(500).json({ error: "Failed" }); }
});
router.post("/sim/world/deals", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Login required" }); return; }
  const b = req.body as { to?: unknown; kind?: unknown; amount?: unknown; returnPct?: unknown; days?: unknown };
  const kind = b.kind === "invest" ? "invest" : "loan";
  const amount = Number(b.amount), pct = Number(b.returnPct), days = Number(b.days);
  if (!Number.isInteger(amount) || amount < 100 || amount > 1_000_000 || !Number.isFinite(pct) || pct < 0 || pct > 100 || !Number.isInteger(days) || days < 1 || days > 30) { res.status(400).json({ error: "Bad terms" }); return; }
  try {
    const me = await whoAmI(req.user.id);
    const other = playerByOpaque(me.city, String(b.to ?? ""));
    if (!other || other.id === req.user.id) { res.status(404).json({ error: "THEY ARE NOT HERE" }); return; }
    const open = await db.select({ n: sql<number>`count(*)::int` }).from(simDealsTable).where(and(eq(simDealsTable.fromUserId, req.user.id), eq(simDealsTable.status, "offered")));
    if ((open[0]?.n ?? 0) >= 5) { res.status(429).json({ error: "TOO MANY OPEN OFFERS" }); return; }
    const [d] = await db.insert(simDealsTable).values({ city: me.city, kind, fromUserId: req.user.id, fromName: me.name, toUserId: other.id, toName: other.name, amount, owe: Math.round(amount * (1 + pct / 100)), due: new Date(Date.now() + days * 864e5) }).returning();
    broadcast(me.city, { type: "deals" });
    res.json({ ok: true, deal: dealView(d, req.user.id) });
  } catch (err) { console.error("[sim-world] offer", err); res.status(500).json({ error: "Failed" }); }
});
// accept (the borrower receives the amount), decline, cancel (the lender's offer, before it is accepted)
router.post("/sim/world/deals/:id/:step", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Login required" }); return; }
  const id = Number(req.params.id), step = String(req.params.step), me = req.user.id;
  if (!Number.isInteger(id)) { res.status(400).json({ error: "Bad deal" }); return; }
  try {
    let row: typeof simDealsTable.$inferSelect | undefined;
    let pay = 0;
    if (step === "accept") {
      [row] = await db.update(simDealsTable).set({ status: "accepted" }).where(and(eq(simDealsTable.id, id), eq(simDealsTable.toUserId, me), eq(simDealsTable.status, "offered"))).returning();
      pay = row?.amount ?? 0;
    } else if (step === "decline") {
      [row] = await db.update(simDealsTable).set({ status: "declined" }).where(and(eq(simDealsTable.id, id), eq(simDealsTable.toUserId, me), eq(simDealsTable.status, "offered"))).returning();
    } else if (step === "cancel") {
      [row] = await db.update(simDealsTable).set({ status: "cancelled" }).where(and(eq(simDealsTable.id, id), eq(simDealsTable.fromUserId, me), eq(simDealsTable.status, "offered"))).returning();
    } else if (step === "repay") {
      const amount = Number((req.body as { amount?: unknown })?.amount);
      if (!Number.isInteger(amount) || amount <= 0) { res.status(400).json({ error: "Bad amount" }); return; }
      // a debt the family bought is paid to the family (status "family" -> "family-paid"); the lender gets nothing more
      [row] = await db.update(simDealsTable).set({ repaid: sql`least(${simDealsTable.owe}, ${simDealsTable.repaid} + ${amount})`, status: sql`case when ${simDealsTable.repaid} + ${amount} >= ${simDealsTable.owe} then (case when ${simDealsTable.status} = 'family' then 'family-paid' else 'repaid' end) else ${simDealsTable.status} end` }).where(and(eq(simDealsTable.id, id), eq(simDealsTable.toUserId, me), sql`${simDealsTable.status} in ('accepted', 'family')`, sql`${simDealsTable.repaid} + ${amount} <= ${simDealsTable.owe}`)).returning();
      pay = row ? -amount : 0;
    } else if (step === "claim") {
      // the lender collects repayments not yet collected, and the stake back from an offer that went nowhere
      const [d] = await db.select().from(simDealsTable).where(and(eq(simDealsTable.id, id), eq(simDealsTable.fromUserId, me)));
      if (!d) { res.status(404).json({ error: "No such deal" }); return; }
      const owed = d.status.startsWith("family") ? 0 : d.repaid - d.lenderClaimed;
      const refund = ["declined", "cancelled"].includes(d.status) && !d.refunded ? d.amount : 0;
      [row] = await db.update(simDealsTable).set({ lenderClaimed: d.repaid, refunded: refund ? 1 : d.refunded }).where(and(eq(simDealsTable.id, id), eq(simDealsTable.lenderClaimed, d.lenderClaimed), eq(simDealsTable.refunded, d.refunded))).returning();
      pay = row ? owed + refund : 0;
    } else if (step === "family") {
      // (user, Dec 18: the family works for you) the lender hands a late debt to the yakuza family: the family pays the
      // lender what was already repaid and not yet claimed plus 80% of what is still owed (it keeps 20% for its trouble),
      // and from then on the borrower owes the family. Guarded on the row as read, so it can only happen once.
      const [d] = await db.select().from(simDealsTable).where(and(eq(simDealsTable.id, id), eq(simDealsTable.fromUserId, me)));
      if (!d || d.status !== "accepted" || d.due.getTime() > Date.now() || d.repaid >= d.owe) { res.status(409).json({ ok: false, error: "NOT A LATE DEAL" }); return; }
      [row] = await db.update(simDealsTable).set({ status: "family", lenderClaimed: d.repaid }).where(and(eq(simDealsTable.id, id), eq(simDealsTable.status, "accepted"), eq(simDealsTable.repaid, d.repaid), eq(simDealsTable.lenderClaimed, d.lenderClaimed))).returning();
      pay = row ? (d.repaid - d.lenderClaimed) + Math.floor((d.owe - d.repaid) * 0.8) : 0;
    } else { res.status(400).json({ error: "Bad step" }); return; }
    if (!row) { res.status(409).json({ ok: false, error: "THAT DEAL HAS MOVED ON" }); return; }
    broadcast(row.city, { type: "deals" });
    res.json({ ok: true, pay, deal: dealView(row, me) });
  } catch (err) { console.error("[sim-world] deal step", err); res.status(500).json({ error: "Failed" }); }
});

// ── Who holds which suite ───────────────────────────────────────────────────
// One holder per suite per city. The game charges the player on their own side; this table is who the city sees
// behind each door (the sign, the directory) and stops two players taking the same suite.
const SLOT = /^\d{2}-\d{2}$/;
const okLogo = (l: unknown) => typeof l === "string" && l.length <= 120;
const okImage = (u: unknown) => typeof u === "string" && /^data:image\/(png|jpeg|webp);base64,/.test(u) && u.length <= 24_000;
router.get("/sim/world/suites", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Login required" }); return; }
  try {
    const city = await cityOf(req.user.id, req.query.tz);
    const rows = await db.select().from(simSuitesTable).where(eq(simSuitesTable.city, city));
    // company suites (user, Dec 21): MANAGER and up in the company can work from them
    const ranks = new Map<number, number | null>();
    for (const r of rows) if (r.companyHeld && r.orgId && !ranks.has(r.orgId)) ranks.set(r.orgId, await rankIn(r.orgId, req.user.id));
    res.json({ suites: rows.map((r) => {
      const rk = r.companyHeld && r.orgId ? ranks.get(r.orgId) ?? null : null;
      const company = r.companyHeld ? { orgId: r.orgId, canRun: rk !== null && rk <= MANAGES, canGive: rk !== null && rk <= ACCOUNT_SPENDS } : null;
      let pieces: Array<Record<string, unknown>> = [];
      try { pieces = JSON.parse(r.layout ?? "[]"); } catch { pieces = []; }
      const myOffices = pieces.filter((p) => p.occ === req.user.id).map((p) => p.id as string);
      const layout = JSON.stringify(pieces.map(({ occ: _o, ...rest }) => rest));
      return { slotId: r.slotId, name: r.name, logo: r.logo, image: r.image, layout, card: parseCard(r.card), mine: r.ownerUserId === req.user.id && !r.companyHeld, myOffices, company };
    }) });
  } catch (err) { console.error("[sim-world] suites", err); res.status(500).json({ error: "Failed" }); }
});
// ── The suite's public card, messages and bookings ─────────────────────────
// (user, Dec 18: "a message system... so to get a hold of us they have to come to our door... with a phone number";
// "even a calendly clone"). The holder writes the card from inside the suite (SUITE SETTINGS); visitors at the door
// read it, leave a message or book a free half hour. Messages and bookings land in the holder's own notifications and
// calendar: no second inbox. Same city means the same UTC offset, so slots are counted in the visitor's offset.
type Card = { about: string; phone: string; access: "open" | "appointment" | "invite" };
function cleanCard(raw: unknown): string | null {
  if (!raw || typeof raw !== "object") return null;
  const c = raw as Record<string, unknown>;
  const access = c.access === "invite" || c.access === "appointment" ? c.access : "open";
  const card: Card = { about: typeof c.about === "string" ? c.about.slice(0, 240) : "", phone: typeof c.phone === "string" ? c.phone.replace(/[^\d+ ()-]/g, "").slice(0, 24) : "", access };
  return JSON.stringify(card);
}
function parseCard(raw: string | null): Card | null { try { return raw ? (JSON.parse(raw) as Card) : null; } catch { return null; } }
const VISIT_LIMIT = new Map<string, number[]>();
const tooMany = (userId: string) => { const now = Date.now(); const list = (VISIT_LIMIT.get(userId) ?? []).filter((t) => now - t < 3_600_000); if (list.length >= 6) return true; list.push(now); VISIT_LIMIT.set(userId, list); return false; };
const SLOT_MIN = 30, OPEN_H = 9, CLOSE_H = 17;
async function holderOf(req: { user: { id: string } }, slotId: string) {
  const city = await cityOf(req.user.id, null);
  const [row] = await db.select().from(simSuitesTable).where(and(eq(simSuitesTable.city, city), eq(simSuitesTable.slotId, slotId)));
  return row ?? null;
}
router.get("/sim/world/suites/:slot/slots", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Login required" }); return; }
  const slotId = String(req.params.slot);
  const off = Number(req.query.tz); // minutes east of UTC, the visitor's (and the city's) offset
  if (!SLOT.test(slotId) || !Number.isFinite(off) || Math.abs(off) > 14 * 60) { res.status(400).json({ error: "bad suite" }); return; }
  try {
    const row = await holderOf(req, slotId);
    if (!row) { res.json({ slots: [] }); return; }
    const now = Date.now(), horizon = now + 5 * 86_400_000;
    const busy = await db.select({ s: appointmentsTable.startAt, e: appointmentsTable.endAt }).from(appointmentsTable)
      .where(and(eq(appointmentsTable.userId, row.ownerUserId), lt(appointmentsTable.startAt, new Date(horizon)), gte(appointmentsTable.endAt, new Date(now))));
    const slots: string[] = [];
    // walk half hours in local time from the next free one, weekdays 9 to 5
    let t = Math.ceil((now + 3_600_000) / (SLOT_MIN * 60_000)) * SLOT_MIN * 60_000;
    while (t < horizon && slots.length < 8) {
      const local = new Date(t + off * 60_000);
      const h = local.getUTCHours(), d = local.getUTCDay();
      if (d > 0 && d < 6 && h >= OPEN_H && h < CLOSE_H && !busy.some((b) => b.s.getTime() < t + SLOT_MIN * 60_000 && b.e.getTime() > t)) slots.push(new Date(t).toISOString());
      t += SLOT_MIN * 60_000;
    }
    res.json({ slots });
  } catch (err) { console.error("[sim-world] slots", err); res.status(500).json({ error: "Failed" }); }
});
router.post("/sim/world/suites/:slot/visit", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Login required" }); return; }
  const slotId = String(req.params.slot);
  const b = req.body as { kind?: unknown; text?: unknown; at?: unknown };
  const kind = b.kind === "appointment" ? "appointment" : "message";
  const text = typeof b.text === "string" ? b.text.trim().slice(0, 500) : "";
  if (!SLOT.test(slotId) || (kind === "message" && !text)) { res.status(400).json({ error: "bad visit" }); return; }
  try {
    const row = await holderOf(req, slotId);
    if (!row) { res.status(404).json({ error: "Nobody holds this suite" }); return; }
    if (row.ownerUserId === req.user.id) { res.status(400).json({ error: "This is your own suite" }); return; }
    if (tooMany(req.user.id)) { res.status(429).json({ error: "The front desk has your notes. Try again later." }); return; }
    const card = parseCard(row.card);
    const me = await whoAmI(req.user.id);
    const where = `${row.name ?? "your suite"} · SUITE ${slotId}`;
    if (kind === "appointment") {
      if (card?.access === "invite") { res.status(403).json({ error: "By invitation only. Leave a message." }); return; }
      const at = Date.parse(String(b.at ?? ""));
      if (!Number.isFinite(at) || at < Date.now() || at > Date.now() + 6 * 86_400_000) { res.status(400).json({ error: "Pick a time" }); return; }
      const end = at + SLOT_MIN * 60_000;
      const clash = await db.select({ id: appointmentsTable.id }).from(appointmentsTable).where(and(eq(appointmentsTable.userId, row.ownerUserId), lt(appointmentsTable.startAt, new Date(end)), gt(appointmentsTable.endAt, new Date(at)))).limit(1);
      if (clash.length) { res.status(409).json({ error: "That time was just taken" }); return; }
      await db.insert(appointmentsTable).values({ userId: row.ownerUserId, title: `Visit from ${me.name}`, description: text ? `Booked at your door in SALARYMAN: ${text}` : "Booked at your door in SALARYMAN.", location: where, startAt: new Date(at), endAt: new Date(end) });
      await db.insert(notificationsTable).values({ userId: row.ownerUserId, type: "suite_appointment", title: `${me.name} booked a visit`, body: `${new Date(at).toUTCString().slice(0, 22)} UTC at ${where}${text ? `: ${text}` : ""}`, link: "/calendar" });
    } else {
      await db.insert(notificationsTable).values({ userId: row.ownerUserId, type: "suite_message", title: `Message from ${me.name}`, body: `${text} (left at ${where})`, link: "/workspace" });
    }
    res.json({ ok: true });
  } catch (err) { console.error("[sim-world] visit", err); res.status(500).json({ error: "Failed" }); }
});
// ── Waiting at a suite's front door; the front desk handles it (user, Dec 22: "if they are authorized they come in;
// if not they can call, leave a message, chat or wait; the secretary will handle it") ────
const WAITED = new Map<string, number>();
router.post("/sim/world/suites/:slot/wait", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Login required" }); return; }
  const slotId = String(req.params.slot);
  if (!SLOT.test(slotId)) { res.status(400).json({ error: "bad suite" }); return; }
  if (Date.now() - (WAITED.get(req.user.id) ?? 0) < 15_000) { res.status(429).json({ error: "The front desk is still on it" }); return; }
  WAITED.set(req.user.id, Date.now());
  try {
    const row = await holderOf(req, slotId);
    if (!row) { res.status(404).json({ error: "Nobody holds this suite" }); return; }
    const me = await whoAmI(req.user.id);
    let layout: Array<{ type: string; occ?: string }> = [];
    try { layout = JSON.parse(row.layout ?? "[]"); } catch { layout = []; }
    // authorized: the holder, anyone in the suite's company, anyone given an office in it
    const team = row.ownerUserId === req.user.id || (row.orgId !== null && (await rankIn(row.orgId, req.user.id)) !== null) || layout.some((p) => p.occ === req.user.id);
    if (team) { res.json({ in: true, by: "team" }); return; }
    const card = parseCard(row.card);
    const desk = layout.some((p) => /^desk/.test(p.type));
    // a visit booked at this door, starting within the half hour, is let in by the desk
    const now = Date.now();
    const booked = await db.select({ id: appointmentsTable.id }).from(appointmentsTable).where(and(eq(appointmentsTable.userId, row.ownerUserId), eq(appointmentsTable.title, `Visit from ${me.name}`), lt(appointmentsTable.startAt, new Date(now + 15 * 60_000)), gt(appointmentsTable.endAt, new Date(now - 30 * 60_000)))).limit(1);
    if (desk && booked.length) { res.json({ in: true, by: "appointment" }); return; }
    if (desk && (card?.access ?? "open") === "open") { res.json({ in: true, by: "desk" }); return; }
    // otherwise the desk tells the holder if they are on the floor, and takes a message if not
    const floor = slotId.slice(0, 2);
    const holder = PRESENCE.get(`${me.city}:${floor}`)?.get(row.ownerUserId);
    if (holder && Date.now() - holder.at <= STALE_MS) {
      sendTo(me.city, new Set([row.ownerUserId]), { type: "ring", slot: slotId, door: "front", from: `p${hashId(req.user.id)}`, name: me.name });
      res.json({ in: false, ringing: true, desk });
      return;
    }
    await db.insert(notificationsTable).values({ userId: row.ownerUserId, type: "suite_message", title: `${me.name} waited at your door`, body: `${desk ? "Your front desk told them you were out" : "Nobody answered"} (${row.name ?? "your suite"} · SUITE ${slotId})`, link: "/workspace" });
    res.json({ in: false, ringing: false, desk });
  } catch (err) { console.error("[sim-world] wait", err); res.status(500).json({ error: "Failed" }); }
});
// ── Private offices: the bell, letting someone in, and the fog from inside ────
// (user, Dec 21: "each private office is like the front door of the plot; if you're not authorized you ring the bell;
// even a guest in the office can toggle the privacy; same rank or not, they follow that office's rules")
const RANG = new Map<string, number>();
async function officeDoor(req: { user: { id: string }; params: Record<string, string>; body: unknown }) {
  const slotId = String(req.params.slot);
  const doorId = String((req.body as { door?: unknown })?.door ?? "");
  if (!SLOT.test(slotId) || !/^[\w-]{1,64}$/.test(doorId)) return null;
  const me = await whoAmI(req.user.id);
  const [row] = await db.select().from(simSuitesTable).where(and(eq(simSuitesTable.city, me.city), eq(simSuitesTable.slotId, slotId)));
  if (!row) return null;
  let layout: Array<{ id: string; type: string; x: number; y: number; priv?: boolean; occ?: string; occName?: string; plate?: string }> = [];
  try { layout = JSON.parse(row.layout ?? "[]"); } catch { layout = []; }
  const door = doorId === "front" ? { id: "front", type: "door", x: -9999, y: -9999 } as (typeof layout)[number] : layout.find((p) => p.id === doorId && (p.type === "door" || p.type === "doorv"));
  if (!door) return null;
  const floor = slotId.slice(0, 2);
  const here = PRESENCE.get(`${me.city}:${floor}`)?.get(req.user.id);
  const near = (p?: Presence) => !!p && Date.now() - p.at <= STALE_MS && Math.hypot(p.x - door.x, p.y - door.y) <= 12;
  const inCharge = door.occ === req.user.id || (await canManage(row, req.user.id));
  return { me, row, layout, door, floor, here, near, slotId, doorId, inCharge };
}
router.post("/sim/world/suites/:slot/ring", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Login required" }); return; }
  const last = RANG.get(req.user.id) ?? 0;
  if (Date.now() - last < 8000) { res.status(429).json({ error: "You just rang" }); return; }
  RANG.set(req.user.id, Date.now());
  try {
    const o = await officeDoor(req as never);
    if (!o || !o.near(o.here)) { res.status(404).json({ error: "No such door" }); return; }
    // the bell reaches the suite's holder and anyone near the door (the people inside)
    const ears = new Set<string>([o.row.ownerUserId, ...(o.door.occ ? [o.door.occ] : [])]);
    for (const [id, p] of PRESENCE.get(`${o.me.city}:${o.floor}`) ?? []) if (id !== req.user.id && o.near(p)) ears.add(id);
    ears.delete(req.user.id);
    sendTo(o.me.city, ears, { type: "ring", slot: o.slotId, door: o.doorId, from: `p${hashId(req.user.id)}`, name: o.me.name });
    res.json({ ok: true, heard: ears.size });
  } catch (err) { console.error("[sim-world] ring", err); res.status(500).json({ error: "Failed" }); }
});
router.post("/sim/world/suites/:slot/letin", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Login required" }); return; }
  try {
    const o = await officeDoor(req as never);
    if (!o || (!o.inCharge && !o.near(o.here))) { res.status(403).json({ error: "Only someone inside can answer" }); return; }
    const to = playerByOpaque(o.me.city, String((req.body as { to?: unknown })?.to ?? ""));
    if (!to) { res.status(404).json({ error: "They left" }); return; }
    const ok = (req.body as { ok?: unknown })?.ok === true;
    sendTo(o.me.city, new Set([to.id]), { type: "letin", slot: o.slotId, door: o.doorId, ok, name: o.me.name });
    res.json({ ok: true });
  } catch (err) { console.error("[sim-world] letin", err); res.status(500).json({ error: "Failed" }); }
});
router.post("/sim/world/suites/:slot/fog", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Login required" }); return; }
  try {
    const o = await officeDoor(req as never);
    // the holder, or anyone standing in the office (a guest too), sets that room's fog
    if (!o || (!o.inCharge && !o.near(o.here))) { res.status(403).json({ error: "Only from inside" }); return; }
    const on = (req.body as { on?: unknown })?.on === true;
    const layout = o.layout.map((p) => (p.id === o.doorId ? (on ? { ...p, priv: true } : (({ priv: _p, ...rest }) => rest)(p)) : p));
    await db.update(simSuitesTable).set({ layout: JSON.stringify(layout), updatedAt: new Date() }).where(eq(simSuitesTable.id, o.row.id));
    broadcast(o.me.city, { type: "suites" });
    res.json({ ok: true, on });
  } catch (err) { console.error("[sim-world] fog", err); res.status(500).json({ error: "Failed" }); }
});
// (user, Dec 21: offices belong to the company and are handed to people in it) the holder's team: everyone in an org
// the holder owns or belongs to. Each gets an opaque pick, never the account id.
// ── The company's chain of command (user, Dec 21) ────────────────────────────
const RANKS = ["CEO", "DIGITAL MANAGER", "DIRECTOR", "MANAGER", "SUPERVISOR", "EMPLOYEE"] as const;
const MANAGES = 3; // MANAGER and up hand out the company's offices
async function rankIn(orgId: number, userId: string): Promise<number | null> {
  const [org] = await db.select({ owner: organizationsTable.ownerUserId }).from(organizationsTable).where(eq(organizationsTable.id, orgId));
  if (!org) return null;
  if (org.owner === userId) return 0;
  const [r] = await db.select({ rank: simOrgRanksTable.rank }).from(simOrgRanksTable).where(and(eq(simOrgRanksTable.orgId, orgId), eq(simOrgRanksTable.userId, userId)));
  const [m] = await db.select({ status: orgMembersTable.status }).from(orgMembersTable).where(and(eq(orgMembersTable.orgId, orgId), eq(orgMembersTable.userId, userId)));
  if (!m || (m.status && !/active|accepted|joined/i.test(m.status))) return null;
  return r ? r.rank : 5;
}
async function orgPeople(orgId: number): Promise<Array<{ id: string; name: string; rank: number }>> {
  const [org] = await db.select({ owner: organizationsTable.ownerUserId }).from(organizationsTable).where(eq(organizationsTable.id, orgId));
  if (!org) return [];
  const members = await db.select({ userId: orgMembersTable.userId, status: orgMembersTable.status }).from(orgMembersTable).where(eq(orgMembersTable.orgId, orgId));
  const ranks = new Map((await db.select().from(simOrgRanksTable).where(eq(simOrgRanksTable.orgId, orgId))).map((r) => [r.userId, r.rank]));
  const ids = [...new Set([org.owner, ...members.filter((m) => !m.status || /active|accepted|joined/i.test(m.status)).map((m) => m.userId)])].filter(Boolean).slice(0, 80);
  return Promise.all(ids.map(async (id) => ({ id, name: (await whoAmI(id)).name, rank: id === org.owner ? 0 : ranks.get(id) ?? 5 })));
}
/** Who runs a suite: its holder, or MANAGER and up in the company it belongs to. */
async function canManage(row: { ownerUserId: string; orgId: number | null }, userId: string): Promise<boolean> {
  if (row.ownerUserId === userId) return true;
  if (!row.orgId) return false;
  const r = await rankIn(row.orgId, userId);
  return r !== null && r <= MANAGES;
}
router.get("/sim/world/org/:orgId/ranks", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Login required" }); return; }
  const orgId = Number(req.params.orgId);
  try {
    const mine = Number.isInteger(orgId) ? await rankIn(orgId, req.user.id) : null;
    if (mine === null) { res.status(403).json({ error: "Not your company" }); return; }
    const people = await orgPeople(orgId);
    res.json({ names: RANKS, myRank: mine, people: people.sort((a, b) => a.rank - b.rank).map((p) => ({ pick: `m${hashId(p.id)}`, name: p.name, rank: p.rank, me: p.id === req.user.id })) });
  } catch (err) { console.error("[sim-world] ranks", err); res.status(500).json({ error: "Failed" }); }
});
// The owner's office app on a phone (user, Dec 21: "an easy live and connected way to monitor workers via phone"):
// any member sees which of the company's people are in the tower; MANAGER and up also see the floor (never where on it).
router.get("/sim/world/org/:orgId/live", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Login required" }); return; }
  const orgId = Number(req.params.orgId);
  try {
    const mine = Number.isInteger(orgId) ? await rankIn(orgId, req.user.id) : null;
    if (mine === null) { res.status(403).json({ error: "Not your company" }); return; }
    // every member sees who is in the tower; only MANAGER and up see which floor (user, Dec 21: employees can use it too)
    // owners and supervisors watch their people (user, Dec 22: "a simple monitor of each of their employees")
    const seesFloor = mine <= MANAGES + 1;
    const me = await whoAmI(req.user.id);
    const now = Date.now();
    const where = new Map<string, string>();
    for (const [k, room] of PRESENCE) {
      const [city, floor] = k.split(":");
      if (city !== me.city) continue;
      for (const [id, p] of room) if (now - p.at < STALE_MS) where.set(id, floor);
    }
    const people = await orgPeople(orgId);
    res.json({ names: RANKS, monitor: seesFloor, people: people.sort((a, b) => a.rank - b.rank).map((p) => ({ name: p.name, rank: p.rank, me: p.id === req.user.id, online: where.has(p.id), floor: seesFloor ? where.get(p.id) ?? null : null })) });
  } catch (err) { console.error("[sim-world] live", err); res.status(500).json({ error: "Failed" }); }
});
router.post("/sim/world/org/:orgId/rank", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Login required" }); return; }
  const orgId = Number(req.params.orgId);
  const b = req.body as { pick?: unknown; rank?: unknown };
  const rank = Number(b.rank);
  if (!Number.isInteger(orgId) || !Number.isInteger(rank) || rank < 1 || rank > 5) { res.status(400).json({ error: "Bad rank" }); return; }
  try {
    const mine = await rankIn(orgId, req.user.id);
    const target = (await orgPeople(orgId)).find((p) => `m${hashId(p.id)}` === b.pick);
    if (mine === null || !target) { res.status(404).json({ error: "Not in this company" }); return; }
    // each rank sets only the people below it, and only to ranks below its own
    if (!(mine < target.rank && mine < rank)) { res.status(403).json({ error: "Only someone above them can change that" }); return; }
    await db.insert(simOrgRanksTable).values({ orgId, userId: target.id, rank }).onConflictDoUpdate({ target: [simOrgRanksTable.orgId, simOrgRanksTable.userId], set: { rank, updatedAt: new Date() } });
    const me = await whoAmI(req.user.id);
    await db.insert(notificationsTable).values({ userId: target.id, type: "sim_rank", title: `You are ${RANKS[rank]} now`, body: `${me.name} set your rank in the company in SALARYMAN.`, link: "/workspace" });
    res.json({ ok: true });
  } catch (err) { console.error("[sim-world] rank", err); res.status(500).json({ error: "Failed" }); }
});
// ── The company account (user, Dec 21) ──────────────────────────────────────
// One Banco Ombra business account per company. Anyone in it can pay in; the CEO and the DIGITAL MANAGER take out
// and spend. Every movement is guarded on the balance, so money moves once.
const ACCOUNT_SPENDS = 1;
async function accountView(orgId: number) {
  const [a] = await db.select().from(simOrgAccountsTable).where(eq(simOrgAccountsTable.orgId, orgId));
  const ledger = await db.select().from(simOrgLedgerTable).where(eq(simOrgLedgerTable.orgId, orgId)).orderBy(desc(simOrgLedgerTable.createdAt)).limit(12);
  return { balance: a?.balance ?? 0, ledger: ledger.map((l) => ({ name: l.userName, amount: l.amount, note: l.note, at: l.createdAt })) };
}
router.get("/sim/world/org/:orgId/account", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Login required" }); return; }
  const orgId = Number(req.params.orgId);
  try {
    const mine = Number.isInteger(orgId) ? await rankIn(orgId, req.user.id) : null;
    if (mine === null) { res.status(403).json({ error: "Not your company" }); return; }
    res.json({ ...(await accountView(orgId)), canSpend: mine <= ACCOUNT_SPENDS });
  } catch (err) { console.error("[sim-world] account", err); res.status(500).json({ error: "Failed" }); }
});
router.post("/sim/world/org/:orgId/account/:step", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Login required" }); return; }
  const orgId = Number(req.params.orgId), step = String(req.params.step);
  const amount = Math.floor(Number((req.body as { amount?: unknown })?.amount));
  const note = String((req.body as { note?: unknown })?.note ?? "").replace(/[\u0000-\u001f]/g, " ").slice(0, 60);
  if (!Number.isInteger(orgId) || !(amount >= 1 && amount <= 10_000_000) || !["deposit", "withdraw", "spend"].includes(step)) { res.status(400).json({ error: "Bad amount" }); return; }
  try {
    const mine = await rankIn(orgId, req.user.id);
    if (mine === null) { res.status(403).json({ error: "Not your company" }); return; }
    if (step !== "deposit" && mine > ACCOUNT_SPENDS) { res.status(403).json({ error: "Only the CEO or the digital manager can take money out" }); return; }
    const me = await whoAmI(req.user.id);
    await db.insert(simOrgAccountsTable).values({ orgId, balance: 0 }).onConflictDoNothing();
    let ok: boolean;
    if (step === "deposit") ok = (await db.update(simOrgAccountsTable).set({ balance: sql`${simOrgAccountsTable.balance} + ${amount}`, updatedAt: new Date() }).where(eq(simOrgAccountsTable.orgId, orgId)).returning()).length > 0;
    else ok = (await db.update(simOrgAccountsTable).set({ balance: sql`${simOrgAccountsTable.balance} - ${amount}`, updatedAt: new Date() }).where(and(eq(simOrgAccountsTable.orgId, orgId), sql`${simOrgAccountsTable.balance} >= ${amount}`)).returning()).length > 0;
    if (!ok) { res.status(409).json({ error: "Not enough in the company account" }); return; }
    await db.insert(simOrgLedgerTable).values({ orgId, userName: me.name, amount: step === "deposit" ? amount : -amount, note: note || (step === "deposit" ? "PAID IN" : step === "withdraw" ? "TAKEN OUT" : "SPENT") });
    res.json({ ok: true, ...(await accountView(orgId)) });
  } catch (err) { console.error("[sim-world] account step", err); res.status(500).json({ error: "Failed" }); }
});
async function teamOf(userId: string): Promise<Array<{ id: string; name: string }>> {
  const owned = await db.select({ id: organizationsTable.id, owner: organizationsTable.ownerUserId }).from(organizationsTable).where(eq(organizationsTable.ownerUserId, userId));
  const joined = await db.select({ orgId: orgMembersTable.orgId }).from(orgMembersTable).where(eq(orgMembersTable.userId, userId));
  const orgIds = [...new Set([...owned.map((o) => o.id), ...joined.map((j) => j.orgId)])];
  if (!orgIds.length) return [{ id: userId, name: (await whoAmI(userId)).name }];
  const owners = await db.select({ owner: organizationsTable.ownerUserId }).from(organizationsTable).where(inArray(organizationsTable.id, orgIds));
  const members = await db.select({ userId: orgMembersTable.userId, status: orgMembersTable.status }).from(orgMembersTable).where(inArray(orgMembersTable.orgId, orgIds));
  const ids = [...new Set([userId, ...owners.map((o) => o.owner), ...members.filter((m) => !m.status || /active|accepted|joined/i.test(m.status)).map((m) => m.userId)])].filter(Boolean).slice(0, 60);
  return Promise.all(ids.map(async (id) => ({ id, name: (await whoAmI(id)).name })));
}
router.get("/sim/world/suites/:slot/team", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Login required" }); return; }
  try {
    const me = await whoAmI(req.user.id);
    const [row] = await db.select().from(simSuitesTable).where(and(eq(simSuitesTable.city, me.city), eq(simSuitesTable.slotId, String(req.params.slot))));
    if (!row || !(await canManage(row, req.user.id))) { res.status(403).json({ error: "Not your suite" }); return; }
    const team = row.orgId ? await orgPeople(row.orgId) : await teamOf(req.user.id);
    res.json({ team: team.map((t) => ({ pick: `m${hashId(t.id)}`, name: t.name })) });
  } catch (err) { console.error("[sim-world] team", err); res.status(500).json({ error: "Failed" }); }
});
router.post("/sim/world/suites/:slot/assign", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Login required" }); return; }
  try {
    const o = await officeDoor(req as never);
    if (!o || !(await canManage(o.row, req.user.id))) { res.status(403).json({ error: "Only the holder or a manager assigns offices" }); return; }
    const pick = (req.body as { pick?: unknown })?.pick;
    let who: { id: string; name: string } | null = null;
    if (typeof pick === "string") { who = (o.row.orgId ? await orgPeople(o.row.orgId) : await teamOf(req.user.id)).find((t) => `m${hashId(t.id)}` === pick) ?? null; if (!who) { res.status(404).json({ error: "Not on your team" }); return; } }
    const layout = o.layout.map((p) => (p.id !== o.doorId ? p : who ? { ...p, occ: who.id, occName: who.name.slice(0, 16) } : (({ occ: _a, occName: _b, ...rest }) => rest)(p)));
    await db.update(simSuitesTable).set({ layout: JSON.stringify(layout), updatedAt: new Date() }).where(eq(simSuitesTable.id, o.row.id));
    broadcast(o.me.city, { type: "suites" });
    if (who && who.id !== req.user.id) await db.insert(notificationsTable).values({ userId: who.id, type: "sim_office", title: `${o.me.name} gave you an office`, body: `Your office is at suite ${o.slotId} in SALARYMAN. Its door opens for you, and you set its privacy fog from inside.`, link: "/workspace" });
    res.json({ ok: true, name: who?.name ?? null });
  } catch (err) { console.error("[sim-world] assign", err); res.status(500).json({ error: "Failed" }); }
});
router.post("/sim/world/suites/hold", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Login required" }); return; }
  const b = req.body as { slotId?: unknown; name?: unknown; logo?: unknown; image?: unknown; layout?: unknown; card?: unknown; orgId?: unknown };
  const slotId = String(b.slotId ?? "");
  const card = cleanCard(b.card);
  if (!SLOT.test(slotId)) { res.status(400).json({ error: "bad suite" }); return; }
  const name = typeof b.name === "string" ? b.name.toUpperCase().slice(0, 24) : null;
  const logo = okLogo(b.logo) ? (b.logo as string) : null;
  const image = okImage(b.image) ? (b.image as string) : null;
  // the pieces built inside: up to 200, each { id, type, x, y } with a known type
  // every piece the sim's catalog has (data/build.ts), with a door's plate and privacy and a machine's facing
  const TYPES = new Set(["wall", "door", "desk", "chair", "plant", "sofa", "lamp", "cooler", "table", "radio", "rug", "rugsm", "wallv", "doorv", "deskterm", "terminal", "atm", "vending", "tv", "safe", "safesm", "safebig", "locker", "closet", "stereo", "bar", "stool", "pooltable", "chess", "arcade", "payphone", "copier", "console", "fax", "termamber", "termcyan", "deskamber", "deskcyan", "termatomic", "deskatomic", "termblack", "deskblack", "workbench", "conveyor", "drillpress", "lathe", "packer"]);
  const FACES = new Set(["n", "s", "e", "w"]);
  const pieces = Array.isArray(b.layout) ? (b.layout as Array<{ id?: unknown; type?: unknown; x?: unknown; y?: unknown; face?: unknown; plate?: unknown; priv?: unknown; gate?: unknown }>).filter((p) => typeof p?.id === "string" && (p.id as string).length <= 64 && TYPES.has(p.type as string) && Number.isInteger(p.x) && Number.isInteger(p.y)).slice(0, 400).map((p) => ({ id: p.id, type: p.type, x: p.x, y: p.y, ...(FACES.has(p.face as string) ? { face: p.face } : {}), ...(typeof p.plate === "string" ? { plate: (p.plate as string).slice(0, 24) } : {}), ...(p.priv === true ? { priv: true } : {}), ...(typeof p.gate === "string" && /^garage:\d{2}-\d{2}:[0-9a-z]{1,10}$/.test(p.gate) ? { gate: p.gate } : {}) })) : [];
  try {
    const city = await cityOf(req.user.id, null);
    const [held] = await db.select().from(simSuitesTable).where(and(eq(simSuitesTable.city, city), eq(simSuitesTable.slotId, slotId)));
    // a company suite is run by MANAGER and up in its company, whoever took it
    const companyRun = held?.companyHeld ? await canManage(held, req.user.id) : false;
    if (held && held.ownerUserId !== req.user.id && !companyRun) { res.status(409).json({ error: "held by someone else" }); return; }
    if (held?.companyHeld && !companyRun) { res.status(409).json({ error: "held by someone else" }); return; }
    // whose office each door is (set with /assign) stays with the door when the holder sends the layout again
    const occ = new Map<string, { occ: string; occName: string }>();
    try { for (const p of JSON.parse(held?.layout ?? "[]") as Array<{ id: string; occ?: string; occName?: string }>) if (p.occ && p.occName) occ.set(p.id, { occ: p.occ, occName: p.occName }); } catch { /* none */ }
    const layout = JSON.stringify(pieces.map((p) => ({ ...p, ...(occ.get(p.id as string) ?? {}) })));
    // the company the suite belongs to: only one the holder is in
    const wantOrg = Number(b.orgId);
    const orgId = held?.companyHeld ? held.orgId : Number.isInteger(wantOrg) && (await rankIn(wantOrg, req.user.id)) !== null ? wantOrg : null;
    // one suite of their own per player: holding a new one lets go of the old one (company suites are the company's)
    if (!held?.companyHeld) await db.delete(simSuitesTable).where(and(eq(simSuitesTable.city, city), eq(simSuitesTable.ownerUserId, req.user.id), isNull(simSuitesTable.companyHeld), sql`${simSuitesTable.slotId} <> ${slotId}`));
    if (held) await db.update(simSuitesTable).set({ name, logo, image, layout, card, orgId, updatedAt: new Date() }).where(eq(simSuitesTable.id, held.id));
    else await db.insert(simSuitesTable).values({ city, slotId, ownerUserId: req.user.id, name, logo, image, layout, card, orgId });
    broadcast(city, { type: "suites" });
    res.json({ ok: true });
  } catch (err) { console.error("[sim-world] hold", err); res.status(409).json({ error: "held by someone else" }); }
});
router.post("/sim/world/suites/release", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Login required" }); return; }
  try {
    const city = await cityOf(req.user.id, null);
    await db.delete(simSuitesTable).where(and(eq(simSuitesTable.city, city), eq(simSuitesTable.ownerUserId, req.user.id), isNull(simSuitesTable.companyHeld)));
    broadcast(city, { type: "suites" });
    res.json({ ok: true });
  } catch (err) { console.error("[sim-world] release", err); res.status(500).json({ error: "Failed" }); }
});
// ── Suites the company takes itself (user, Dec 21: offices belong to the company; a proxy buys them, no limit) ──
// The CEO or the DIGITAL MANAGER takes a free suite for the company, paid from the company account (the price the
// game quotes, at least ƒ5,000). The row belongs to the company: MANAGER and up work from it; CEO or DIGITAL MANAGER
// gives it up (nothing is refunded).
router.post("/sim/world/org/:orgId/suites/:step", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Login required" }); return; }
  const orgId = Number(req.params.orgId), step = String(req.params.step);
  const b = req.body as { slotId?: unknown; price?: unknown; name?: unknown };
  const slotId = String(b.slotId ?? "");
  const price = Math.floor(Number(b.price));
  if (!Number.isInteger(orgId) || !SLOT.test(slotId) || !["take", "give"].includes(step)) { res.status(400).json({ error: "Bad suite" }); return; }
  try {
    const mine = await rankIn(orgId, req.user.id);
    if (mine === null || mine > ACCOUNT_SPENDS) { res.status(403).json({ error: "Only the CEO or the digital manager can do that" }); return; }
    const city = await cityOf(req.user.id, null);
    const me = await whoAmI(req.user.id);
    if (step === "give") {
      const gone = await db.delete(simSuitesTable).where(and(eq(simSuitesTable.city, city), eq(simSuitesTable.slotId, slotId), eq(simSuitesTable.orgId, orgId), eq(simSuitesTable.companyHeld, 1))).returning();
      if (!gone.length) { res.status(404).json({ error: "Not the company's suite" }); return; }
      await db.insert(simOrgLedgerTable).values({ orgId, userName: me.name, amount: 0, note: `GAVE UP SUITE ${slotId}` });
      broadcast(city, { type: "suites" });
      res.json({ ok: true }); return;
    }
    if (!(price >= 5_000 && price <= 50_000_000)) { res.status(400).json({ error: "Bad price" }); return; }
    const [held] = await db.select().from(simSuitesTable).where(and(eq(simSuitesTable.city, city), eq(simSuitesTable.slotId, slotId)));
    if (held) { res.status(409).json({ error: "Someone already holds that suite" }); return; }
    const [org] = await db.select({ name: organizationsTable.name }).from(organizationsTable).where(eq(organizationsTable.id, orgId));
    await db.insert(simOrgAccountsTable).values({ orgId, balance: 0 }).onConflictDoNothing();
    const paid = (await db.update(simOrgAccountsTable).set({ balance: sql`${simOrgAccountsTable.balance} - ${price}`, updatedAt: new Date() }).where(and(eq(simOrgAccountsTable.orgId, orgId), sql`${simOrgAccountsTable.balance} >= ${price}`)).returning()).length > 0;
    if (!paid) { res.status(409).json({ error: "Not enough in the company account" }); return; }
    try {
      await db.insert(simSuitesTable).values({ city, slotId, ownerUserId: req.user.id, name: (org?.name ?? "COMPANY").toUpperCase().slice(0, 24), layout: "[]", orgId, companyHeld: 1 });
    } catch {
      // someone took it in the same moment: the money goes back
      await db.update(simOrgAccountsTable).set({ balance: sql`${simOrgAccountsTable.balance} + ${price}` }).where(eq(simOrgAccountsTable.orgId, orgId));
      res.status(409).json({ error: "Someone already holds that suite" }); return;
    }
    await db.insert(simOrgLedgerTable).values({ orgId, userName: me.name, amount: -price, note: `BOUGHT SUITE ${slotId}` });
    broadcast(city, { type: "suites" });
    res.json({ ok: true, ...(await accountView(orgId)) });
  } catch (err) { console.error("[sim-world] company suite", err); res.status(500).json({ error: "Failed" }); }
});

// ── Shop shelves ────────────────────────────────────────────────────────────
// One stock per shop per city: what one player buys, nobody else can (user, Dec 17: "every purchase is unique").
// A row appears the first time an item is bought; until then the shelf is full. Stock comes back from the B1 dock
// by the hour (+6 an item, to the cap), counted from when it was last stocked.
const RESTOCK_MS = 3_600_000, RESTOCK_PER = 6;
const NAME = /^[\w &'.-]{1,48}$/;
// food and drink come in big cases (user, Dec 17: consumables rarely run out): a delivery refills half the cap
const perDelivery = (cap: number) => Math.max(RESTOCK_PER, Math.ceil(cap / 2));
// vehicles are finite (user, Dec 19): a city gets its few of each model and no more; the rest trade second-hand
const FINITE = /^(\d{2,3} |GOLF CART|CARGO TRUCK|ACE |VM |VBA |GS )/;
const stocked = (r: { count: number; cap: number; stockedAt: Date; item?: string }, now: number) => {
  if (r.item && FINITE.test(r.item)) return { count: r.count, stockedAt: r.stockedAt };
  const runs = Math.floor((now - r.stockedAt.getTime()) / RESTOCK_MS);
  return runs > 0 ? { count: Math.min(r.cap, r.count + runs * perDelivery(r.cap)), stockedAt: new Date(r.stockedAt.getTime() + runs * RESTOCK_MS) } : { count: r.count, stockedAt: r.stockedAt };
};
router.get("/sim/world/shelves", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Login required" }); return; }
  try {
    const city = await cityOf(req.user.id, req.query.tz);
    const now = Date.now();
    const rows = await db.select().from(simShelvesTable).where(eq(simShelvesTable.city, city));
    res.json({ now, shelves: rows.map((r) => { const s2 = stocked(r, now); return { shop: r.shop, item: r.item, count: s2.count, next: s2.stockedAt.getTime() + RESTOCK_MS }; }) });
  } catch (err) { console.error("[sim-world] shelves", err); res.status(500).json({ error: "Failed" }); }
});
router.post("/sim/world/shelves/buy", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Login required" }); return; }
  const b = req.body as { shop?: unknown; item?: unknown; cap?: unknown };
  const shop = String(b.shop ?? ""), item = String(b.item ?? ""), cap = Number(b.cap);
  if (!NAME.test(shop) || !NAME.test(item) || !Number.isInteger(cap) || cap < 1 || cap > 120) { res.status(400).json({ error: "bad item" }); return; }
  try {
    const city = await cityOf(req.user.id, null);
    const now = Date.now();
    const result = await db.transaction(async (tx) => {
      const [row] = await tx.select().from(simShelvesTable).where(and(eq(simShelvesTable.city, city), eq(simShelvesTable.shop, shop), eq(simShelvesTable.item, item))).for("update");
      if (!row) { await tx.insert(simShelvesTable).values({ city, shop, item, count: cap - 1, cap, stockedAt: new Date(now) }); return { ok: true, left: cap - 1 }; }
      if (cap > row.cap) { row.cap = cap; await tx.update(simShelvesTable).set({ cap }).where(eq(simShelvesTable.id, row.id)); }
      const s2 = stocked(row, now);
      if (s2.count <= 0) return { ok: false, left: 0, next: s2.stockedAt.getTime() + RESTOCK_MS };
      await tx.update(simShelvesTable).set({ count: s2.count - 1, stockedAt: s2.stockedAt }).where(eq(simShelvesTable.id, row.id));
      return { ok: true, left: s2.count - 1 };
    });
    if (result.ok) broadcast(city, { type: "shelf", shop, item, count: result.left });
    res.json(result);
  } catch (err) { console.error("[sim-world] buy", err); res.status(500).json({ error: "Failed" }); }
});
// a B1 courier reached the counter: one delivery for that shop, at most once every 30 minutes per shop
router.post("/sim/world/shelves/restock", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Login required" }); return; }
  const shop = String((req.body as { shop?: unknown }).shop ?? "");
  if (!NAME.test(shop)) { res.status(400).json({ error: "bad shop" }); return; }
  try {
    const city = await cityOf(req.user.id, null);
    const now = Date.now();
    const rows = await db.select().from(simShelvesTable).where(and(eq(simShelvesTable.city, city), eq(simShelvesTable.shop, shop)));
    let done = 0;
    for (const r of rows) {
      const s2 = stocked(r, now);
      if (FINITE.test(r.item)) continue; // vehicles never come back on a courier
      if (now - s2.stockedAt.getTime() < 30 * 60_000) continue; // stocked within the half hour already
      await db.update(simShelvesTable).set({ count: Math.min(r.cap, s2.count + perDelivery(r.cap)), stockedAt: new Date(now) }).where(eq(simShelvesTable.id, r.id));
      done++;
    }
    if (done) broadcast(city, { type: "restock", shop });
    res.json({ ok: true, restocked: done });
  } catch (err) { console.error("[sim-world] restock", err); res.status(500).json({ error: "Failed" }); }
});

// ── Elevators, dispatched live per city ───────────────────────────────────────
// (user, Dec 19) a car goes where it is called and everyone in the city rides the same cars (lib/sim-elevators.ts).
router.get("/sim/world/elevators", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Login required" }); return; }
  try {
    const me = await whoAmI(req.user.id);
    res.json({ now: Date.now(), me: `p${hashId(req.user.id)}`, cars: carsView(me.city) });
  } catch (err) { console.error("[sim-world] elevators", err); res.status(500).json({ error: "Failed" }); }
});
const LIFT_CALLS = new Map<string, number[]>();
// ── Parties and quests (user, Dec 23) ───────────────────────────────────────
// GET /sim/world/party: your party, its quest and who is asking you to join one. POST .../party/invite|answer|leave|quest|act.
const pid = (userId: string) => `p${hashId(userId)}`;
function whereIs(city: string, userId: string, now: number): string | null {
  for (const [k, room] of PRESENCE) if (k.startsWith(`${city}:`)) { const p = room.get(userId); if (p && now - p.at <= STALE_MS) return k.slice(city.length + 1); }
  return null;
}
function partyView(p: Party | null, userId: string, now: number) {
  if (!p) return null;
  return { id: p.id, lead: p.leader === userId, leader: p.members.find((m) => m.userId === p.leader)?.name ?? "", members: p.members.map((m) => ({ id: pid(m.userId), name: m.name, me: m.userId === userId, floor: whereIs(p.city, m.userId, now) })), asked: [...p.invites.values()].map((i) => i.name), run: p.run ? { ...p.run, roster: undefined, mine: p.run.roster.includes(userId), names: p.members.filter((m) => p.run!.roster.includes(m.userId)).map((m) => m.name) } : null };
}
const tellParty = (p: Party | null | undefined, also: string[] = []) => { if (p) sendTo(p.city, new Set([...p.members.map((m) => m.userId), ...also]), { type: "party" }); };
router.get("/sim/world/party", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Login required" }); return; }
  const now = Date.now(), me = req.user.id;
  res.json({ now, party: partyView(partyTouch(me, now), me, now), invites: invitesFor(me, now).map((p) => ({ party: p.id, from: p.members.find((m) => m.userId === p.leader)?.name ?? "SOMEONE" })) });
});
router.post("/sim/world/party/:step", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Login required" }); return; }
  const now = Date.now(), uid = req.user.id, b = (req.body ?? {}) as Record<string, unknown>;
  try {
    const me = await whoAmI(uid);
    const out = (r: { party?: Party; error?: string }) => { if (r.error) { res.status(409).json({ error: r.error }); return; } res.json({ ok: true, now, party: partyView(partyOf(uid), uid, now) }); };
    switch (req.params.step) {
      case "invite": {
        // someone in your city right now, by their id on your floor or by username
        const want = String(b.name ?? "").trim().toUpperCase(); let to: { id: string; name: string } | null = null;
        for (const [k, room] of PRESENCE) if (k.startsWith(`${me.city}:`)) for (const [id, p] of room) if (now - p.at <= STALE_MS && (b.to ? pid(id) === b.to : !!want && p.name.toUpperCase() === want)) to = { id, name: p.name };
        if (!to) { res.status(404).json({ error: "NOBODY BY THAT NAME IS IN THE TOWER" }); return; }
        const r = partyInvite(me.city, { id: uid, name: me.name }, to, now); if (!r.error) tellParty(r.party, [to.id]); out(r); return;
      }
      case "answer": { const r = partyAnswer(String(b.party ?? ""), { id: uid, name: me.name }, b.ok === true, now); if (!r.error) tellParty(r.party); out(r); return; }
      case "leave": { const p = partyLeave(uid); tellParty(p); out({}); return; }
      case "quest": {
        const quest = String(b.quest ?? ""), stages = Number(b.stages);
        if (!/^[a-z-]{2,24}$/.test(quest) || !Number.isInteger(stages) || stages < 1 || stages > 10) { res.status(400).json({ error: "bad quest" }); return; }
        const r = startQuest(uid, quest, stages, now); if (!r.error) tellParty(r.party); out(r); return;
      }
      case "act": {
        const kind = String(b.kind ?? "");
        if (!["use", "beat", "next", "fail", "penalty"].includes(kind) || !Number.isInteger(b.stage)) { res.status(400).json({ error: "bad act" }); return; }
        const r = partyAct(uid, { kind: kind as Act["kind"], stage: b.stage as number, key: typeof b.key === "string" ? b.key.slice(0, 8) : undefined, why: typeof b.why === "string" ? b.why.slice(0, 60) : undefined, secs: Number(b.secs) || 0 }, now);
        if (r.changed && kind !== "beat") tellParty(r.party); out({}); return;
      }
      default: res.status(404).json({ error: "no such step" });
    }
  } catch (err) { console.error("[sim-world] party", err); res.status(500).json({ error: "Failed" }); }
});
router.post("/sim/world/elevators/call", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Login required" }); return; }
  const b = req.body as { from?: unknown; to?: unknown; look?: unknown };
  const from = String(b.from ?? ""), to = String(b.to ?? "");
  if (!/^\d{2}$/.test(from) || !/^\d{2}$/.test(to) || from === to) { res.status(400).json({ error: "Bad floors" }); return; }
  const now = Date.now();
  const recent = (LIFT_CALLS.get(req.user.id) ?? []).filter((t) => now - t < 60_000);
  if (recent.length >= 12) { res.status(429).json({ error: "SLOW DOWN" }); return; }
  LIFT_CALLS.set(req.user.id, [...recent, now]);
  try {
    const me = await whoAmI(req.user.id);
    const r = callCar(me.city, from, to, { id: `p${hashId(req.user.id)}`, name: me.name, look: b.look === "girl" ? "girl" : "boy" }, now);
    broadcast(me.city, { type: "elevators" });
    res.json({ ok: true, now, ...r, cars: carsView(me.city, now) });
  } catch (err) { console.error("[sim-world] call", err); res.status(500).json({ error: "Failed" }); }
});
router.post("/sim/world/elevators/cancel", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Login required" }); return; }
  const car = String((req.body as { car?: unknown }).car ?? "") as LiftCar;
  if (!(LIFT_CARS as readonly string[]).includes(car)) { res.status(400).json({ error: "Bad car" }); return; }
  try {
    const me = await whoAmI(req.user.id);
    cancelCall(me.city, car, `p${hashId(req.user.id)}`);
    broadcast(me.city, { type: "elevators" });
    res.json({ ok: true });
  } catch (err) { console.error("[sim-world] cancel", err); res.status(500).json({ error: "Failed" }); }
});

// ── Second-hand marketplace ───────────────────────────────────────────────────
// (user, Dec 19) players list anything they carry, rides included; a buyer in the same city takes it once; the seller
// collects the price less a 5% market fee (Pablo Corp owns the board). Up to 12 open listings a player.
const MARKET_FEE = 0.05;
const listingView = (r: typeof simListingsTable.$inferSelect, me: string) => ({
  id: r.id, item: r.item, kind: r.kind, data: r.data, note: r.note, price: r.price, status: r.status, seller: r.sellerName,
  mine: r.sellerUserId === me, bought: r.buyerUserId === me, buyer: r.sellerUserId === me ? r.buyerName : null, at: r.createdAt.getTime(),
  collect: r.sellerUserId === me && r.status === "sold" ? Math.floor(r.price * (1 - MARKET_FEE)) : 0,
});
router.get("/sim/world/market", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Login required" }); return; }
  try {
    const me = await whoAmI(req.user.id);
    const open = await db.select().from(simListingsTable).where(and(eq(simListingsTable.city, me.city), eq(simListingsTable.status, "listed"))).orderBy(desc(simListingsTable.createdAt)).limit(200);
    const sold = await db.select().from(simListingsTable).where(and(eq(simListingsTable.sellerUserId, req.user.id), eq(simListingsTable.status, "sold")));
    res.json({ listings: [...open, ...sold].map((r) => listingView(r, req.user.id)), fee: MARKET_FEE });
  } catch (err) { console.error("[sim-world] market", err); res.status(500).json({ error: "Failed" }); }
});
router.post("/sim/world/market", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Login required" }); return; }
  const b = req.body as { item?: unknown; kind?: unknown; data?: unknown; note?: unknown; price?: unknown };
  const item = String(b.item ?? ""), kind = b.kind === "ride" ? "ride" : "item", price = Number(b.price);
  const note = typeof b.note === "string" ? b.note.replace(/[^\w .,!?'&#ƒ$%-]/g, "").slice(0, 120) : null;
  const data = kind === "ride" && typeof b.data === "string" && b.data.length <= 1500 ? b.data : null;
  if (!NAME.test(item.replace(/#/g, "")) || !Number.isInteger(price) || price < 1 || price > 10_000_000) { res.status(400).json({ error: "Bad listing" }); return; }
  try {
    const me = await whoAmI(req.user.id);
    const open = await db.select({ n: sql<number>`count(*)::int` }).from(simListingsTable).where(and(eq(simListingsTable.sellerUserId, req.user.id), eq(simListingsTable.status, "listed")));
    if ((open[0]?.n ?? 0) >= 12) { res.status(429).json({ error: "TWELVE LISTINGS AT A TIME" }); return; }
    const [r] = await db.insert(simListingsTable).values({ city: me.city, sellerUserId: req.user.id, sellerName: me.name, item, kind, data, note: note || null, price }).returning();
    broadcast(me.city, { type: "market" });
    res.json({ ok: true, listing: listingView(r, req.user.id) });
  } catch (err) { console.error("[sim-world] list", err); res.status(500).json({ error: "Failed" }); }
});
// buy (anyone but the seller, once), withdraw (the seller, while listed), collect (the seller, once sold)
router.post("/sim/world/market/:id/:step", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Login required" }); return; }
  const id = Number(req.params.id), step = String(req.params.step), uid = req.user.id;
  if (!Number.isInteger(id)) { res.status(400).json({ error: "Bad listing" }); return; }
  try {
    let row: typeof simListingsTable.$inferSelect | undefined;
    if (step === "buy") {
      const me = await whoAmI(uid);
      [row] = await db.update(simListingsTable).set({ status: "sold", buyerUserId: uid, buyerName: me.name, soldAt: new Date() })
        .where(and(eq(simListingsTable.id, id), eq(simListingsTable.city, me.city), eq(simListingsTable.status, "listed"), sql`${simListingsTable.sellerUserId} <> ${uid}`)).returning();
      if (row) {
        await db.insert(notificationsTable).values({ userId: row.sellerUserId, type: "sim_market_sold", title: `Sold: ${row.item}`, body: `${me.name} bought it for ƒ${row.price.toLocaleString()}. Collect it in SALARYMAN.`, link: "/workspace" });
        broadcast(row.city, { type: "market" });
      }
    } else if (step === "withdraw") {
      [row] = await db.update(simListingsTable).set({ status: "withdrawn" }).where(and(eq(simListingsTable.id, id), eq(simListingsTable.sellerUserId, uid), eq(simListingsTable.status, "listed"))).returning();
      if (row) broadcast(row.city, { type: "market" });
    } else if (step === "collect") {
      [row] = await db.update(simListingsTable).set({ status: "paid" }).where(and(eq(simListingsTable.id, id), eq(simListingsTable.sellerUserId, uid), eq(simListingsTable.status, "sold"))).returning();
    } else { res.status(400).json({ error: "Bad step" }); return; }
    if (!row) { res.status(409).json({ error: step === "buy" ? "ALREADY SOLD" : "NOT YOURS OR ALREADY DONE" }); return; }
    res.json({ ok: true, listing: listingView(row, uid), pay: step === "collect" ? Math.floor(row.price * (1 - MARKET_FEE)) : 0 });
  } catch (err) { console.error("[sim-world] market step", err); res.status(500).json({ error: "Failed" }); }
});

/** Other players get an opaque id, never the account id. */
function hashId(s: string): string { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0; return h.toString(36); }

// ---- payout requests (records only) ----
// The player asks the org they worked for to pay out ƒ they EARNED with it (never grants or Pablo Corp money); the org's
// owner exports the requests for their own payroll (which issues the 1099 or the local forms) and marks each paid or
// declined. salaryman moves no real money. ƒ1,000 = $1, the dev-token rate.
const FIAT_PER_USD = 1000;
const payoutView = (p: typeof simPayoutsTable.$inferSelect) => ({ id: p.id, userName: p.userName, orgId: p.orgId, orgName: p.orgName, amount: p.amount, usd: p.amount / FIAT_PER_USD, status: p.status, createdAt: p.createdAt, decidedAt: p.decidedAt });
async function ownedOrgIds(userId: string): Promise<number[]> {
  const rows = await db.select({ id: organizationsTable.id }).from(organizationsTable).where(eq(organizationsTable.ownerUserId, userId));
  return rows.map((r) => r.id);
}
// ── Real enterprises in the tower ───────────────────────────────────────────
// (user, Dec 18: ORIGINAL PAINT is the owner's own real company) The owner claims it in game; NPCs keep running it.
// Players at its counter can send a real-sale inquiry, which reaches the claimant as a notification (the only messages
// the owner answers). The real store's link shows in the shop only once the claimant turns it on.
const ENTERPRISE_BRANDS = new Set(["ORIGINAL PAINT"]);
// the real store each enterprise links to (user, Dec 18: "original paint vespa.com"); hidden until the owner shows it
const ENTERPRISE_SITES: Record<string, string> = { "ORIGINAL PAINT": "https://originalpaintvespa.com" };
const INQUIRIES = new Map<string, number[]>();
router.get("/sim/world/enterprises", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Login required" }); return; }
  try {
    const rows = await db.select().from(simEnterprisesTable);
    const canClaim = isPlatformAdminEmail(req.user?.email) || (await isPicassoOrgOwner(req.user.id));
    res.json({ canClaim, claimable: [...ENTERPRISE_BRANDS], enterprises: rows.map((r) => ({ brand: r.brand, ownerName: r.ownerName, mine: r.ownerUserId === req.user.id, siteUrl: r.siteOn || r.ownerUserId === req.user.id ? r.siteUrl : null, siteOn: r.siteOn })) });
  } catch (err) { console.error("[sim-world] enterprises", err); res.status(500).json({ error: "Failed" }); }
});
router.post("/sim/world/enterprises/:brand/claim", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Login required" }); return; }
  const brand = String(req.params.brand).toUpperCase();
  if (!ENTERPRISE_BRANDS.has(brand)) { res.status(404).json({ error: "Not an enterprise" }); return; }
  if (!(isPlatformAdminEmail(req.user?.email) || (await isPicassoOrgOwner(req.user.id)))) { res.status(403).json({ error: "Owner only" }); return; }
  try {
    const me = await whoAmI(req.user.id);
    const [row] = await db.select().from(simEnterprisesTable).where(eq(simEnterprisesTable.brand, brand));
    if (row && row.ownerUserId !== req.user.id) { res.status(409).json({ error: `Already claimed by ${row.ownerName}` }); return; }
    if (!row) await db.insert(simEnterprisesTable).values({ brand, ownerUserId: req.user.id, ownerName: me.name, siteUrl: ENTERPRISE_SITES[brand] ?? null, siteOn: false });
    res.json({ ok: true });
  } catch (err) { console.error("[sim-world] claim", err); res.status(500).json({ error: "Failed" }); }
});
router.post("/sim/world/enterprises/:brand/site", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Login required" }); return; }
  const brand = String(req.params.brand).toUpperCase();
  const b = req.body as { url?: unknown; on?: unknown };
  const url = typeof b.url === "string" ? b.url.trim().slice(0, 300) : "";
  if (url && !/^https:\/\/[a-z0-9.-]+\.[a-z]{2,}(\/[^\s]*)?$/i.test(url)) { res.status(400).json({ error: "Use a full https:// address" }); return; }
  try {
    const [row] = await db.select().from(simEnterprisesTable).where(eq(simEnterprisesTable.brand, brand));
    if (!row || row.ownerUserId !== req.user.id) { res.status(403).json({ error: "Claimant only" }); return; }
    await db.update(simEnterprisesTable).set({ siteUrl: url || null, siteOn: !!url && b.on === true }).where(eq(simEnterprisesTable.brand, brand));
    res.json({ ok: true });
  } catch (err) { console.error("[sim-world] site", err); res.status(500).json({ error: "Failed" }); }
});
router.post("/sim/world/enterprises/:brand/inquiry", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Login required" }); return; }
  const brand = String(req.params.brand).toUpperCase();
  const model = typeof (req.body as { model?: unknown }).model === "string" ? String((req.body as { model: string }).model).replace(/[^A-Z0-9 .,'&-]/gi, "").slice(0, 60) : "";
  const note = typeof (req.body as { note?: unknown }).note === "string" ? String((req.body as { note: string }).note).slice(0, 280) : "";
  if (!model) { res.status(400).json({ error: "Which model?" }); return; }
  const now = Date.now();
  const recent = (INQUIRIES.get(req.user.id) ?? []).filter((t) => now - t < 3600_000);
  if (recent.length >= 3) { res.status(429).json({ error: "Three inquiries an hour" }); return; }
  try {
    const [row] = await db.select().from(simEnterprisesTable).where(eq(simEnterprisesTable.brand, brand));
    if (!row) { res.status(404).json({ error: "Not open for real sales yet" }); return; }
    const me = await whoAmI(req.user.id);
    recent.push(now); INQUIRIES.set(req.user.id, recent);
    await db.insert(notificationsTable).values({ userId: row.ownerUserId, type: "sim_real_sale", title: `${brand}: real-sale inquiry from ${me.name}`, body: `${me.name} wants the real ${model}.${note ? ` "${note}"` : ""} Reply to them by direct message.`, link: "/workspace" });
    res.json({ ok: true });
  } catch (err) { console.error("[sim-world] inquiry", err); res.status(500).json({ error: "Failed" }); }
});
router.get("/sim/world/payout-requests", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Login required" }); return; }
  try {
    const mine = await db.select().from(simPayoutsTable).where(eq(simPayoutsTable.userId, req.user.id)).orderBy(desc(simPayoutsTable.createdAt)).limit(100);
    const orgs = await ownedOrgIds(req.user.id);
    const toPay = orgs.length ? await db.select().from(simPayoutsTable).where(inArray(simPayoutsTable.orgId, orgs)).orderBy(desc(simPayoutsTable.createdAt)).limit(200) : [];
    res.json({ mine: mine.map(payoutView), toPay: toPay.map(payoutView) });
  } catch { res.status(500).json({ error: "Could not load payout requests" }); }
});
router.post("/sim/world/payout-requests", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Login required" }); return; }
  const b = req.body as { orgId?: unknown; amount?: unknown; earned?: unknown };
  const orgId = Number(b.orgId), amount = Math.floor(Number(b.amount)), earned = Math.floor(Number(b.earned));
  if (!Number.isInteger(orgId) || !(amount >= 1000) || !(earned >= amount)) { res.status(400).json({ error: "At least ƒ1,000 of what you earned there" }); return; }
  try {
    const [org] = await db.select({ id: organizationsTable.id, name: organizationsTable.name, ownerUserId: organizationsTable.ownerUserId }).from(organizationsTable).where(eq(organizationsTable.id, orgId));
    if (!org) { res.status(404).json({ error: "No such org" }); return; }
    const [member] = await db.select({ status: orgMembersTable.status }).from(orgMembersTable).where(and(eq(orgMembersTable.orgId, orgId), eq(orgMembersTable.userId, req.user.id)));
    if (!member && org.ownerUserId !== req.user.id) { res.status(403).json({ error: "You don't work there" }); return; }
    // what was already asked for (open or paid) comes off what the sim says you earned there
    const [asked] = await db.select({ n: sql<number>`coalesce(sum(${simPayoutsTable.amount}), 0)::int` }).from(simPayoutsTable).where(and(eq(simPayoutsTable.userId, req.user.id), eq(simPayoutsTable.orgId, orgId), inArray(simPayoutsTable.status, ["requested", "paid"])));
    if (amount > earned - Number(asked?.n ?? 0)) { res.status(400).json({ error: "More than you have left to ask for" }); return; }
    const me = await whoAmI(req.user.id);
    const [row] = await db.insert(simPayoutsTable).values({ userId: req.user.id, userName: me.name, orgId, orgName: org.name.slice(0, 120), amount }).returning();
    await db.insert(notificationsTable).values({ userId: org.ownerUserId, type: "sim_payout_request", title: `${me.name} asked for a payout`, body: `ƒ${amount.toLocaleString()} ($${(amount / FIAT_PER_USD).toFixed(2)}) earned at ${org.name}. Pay it through your own payroll, then mark it paid in SALARYMAN (TERMINAL LINK > MONEY).`, link: "/workspace" });
    res.json({ ok: true, request: payoutView(row) });
  } catch { res.status(500).json({ error: "Could not file the request" }); }
});
router.post("/sim/world/payout-requests/:id/:step", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Login required" }); return; }
  const id = Number(req.params.id), step = req.params.step;
  if (!Number.isInteger(id) || (step !== "paid" && step !== "declined")) { res.status(400).json({ error: "Bad step" }); return; }
  try {
    const orgs = await ownedOrgIds(req.user.id);
    if (!orgs.length) { res.status(403).json({ error: "Owners only" }); return; }
    const [row] = await db.update(simPayoutsTable).set({ status: step, decidedAt: new Date() }).where(and(eq(simPayoutsTable.id, id), eq(simPayoutsTable.status, "requested"), inArray(simPayoutsTable.orgId, orgs))).returning();
    if (!row) { res.status(409).json({ error: "Already decided, or not yours" }); return; }
    await db.insert(notificationsTable).values({ userId: row.userId, type: "sim_payout_" + step, title: step === "paid" ? `${row.orgName} paid you out` : `${row.orgName} declined your payout`, body: `ƒ${row.amount.toLocaleString()} ($${(row.amount / FIAT_PER_USD).toFixed(2)})${step === "paid" ? ". It leaves your Banco Ombra account the next time you open SALARYMAN." : "."}`, link: "/workspace" });
    res.json({ ok: true, request: payoutView(row) });
  } catch { res.status(500).json({ error: "Could not update" }); }
});
/** the owner's export for their payroll: one row per request */
router.get("/sim/world/payout-requests.csv", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Login required" }); return; }
  try {
    const orgs = await ownedOrgIds(req.user.id);
    const rows = orgs.length ? await db.select().from(simPayoutsTable).where(inArray(simPayoutsTable.orgId, orgs)).orderBy(desc(simPayoutsTable.createdAt)).limit(5000) : [];
    const [users] = [rows.length ? await db.select({ id: usersTable.id, email: usersTable.email, username: usersTable.username }).from(usersTable).where(inArray(usersTable.id, [...new Set(rows.map((r) => r.userId))])) : []];
    const who = new Map(users.map((u) => [u.id, u]));
    const q = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const lines = [["request_id", "org", "player", "email", "fiat", "usd", "status", "requested_at", "decided_at"].join(",")];
    for (const r of rows) lines.push([r.id, q(r.orgName), q(who.get(r.userId)?.username ?? r.userName), q(who.get(r.userId)?.email ?? ""), r.amount, (r.amount / FIAT_PER_USD).toFixed(2), r.status, r.createdAt.toISOString(), r.decidedAt ? r.decidedAt.toISOString() : ""].join(","));
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", 'attachment; filename="salaryman-payout-requests.csv"');
    res.send(lines.join("\n"));
  } catch { res.status(500).json({ error: "Could not export" }); }
});

export default router;

import { Router, type IRouter } from "express";
import { and, eq, gt, sql } from "drizzle-orm";
import { db, simFloorItemsTable, usersTable } from "@workspace/db";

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
async function cityOf(userId: string, offsetHint: unknown): Promise<string> {
  const [row] = await db.select({ gameSettings: usersTable.gameSettings }).from(usersTable).where(eq(usersTable.id, userId));
  const gs = (row?.gameSettings ?? {}) as Record<string, unknown>;
  if (typeof gs.simCity === "string" && gs.simCity) return gs.simCity;
  const off = Number(offsetHint);
  const city = `utc${Number.isFinite(off) && Math.abs(off) <= 14 * 60 ? Math.round(off / 60) : 0}`;
  await db.update(usersTable).set({ gameSettings: { ...gs, simCity: city } }).where(eq(usersTable.id, userId));
  return city;
}
const FLOOR = /^(0[1-9]|[1-6][0-9]|B[1-4])$/;
const ITEM = /^(litter-|lamp-|cash-)[\w%.:-]{1,90}$/;
const SPRITES = new Set(["litter", "lamp-dead", "lamp-lit", "cash-drop"]);
const INTERACTIONS = new Set(["pickup", "repair"]);
const LIVE_CAP = 400;
const CASH_CAP = 10_000;

type Put = { id: string; sprite: string; x: number; y: number; interaction?: string | null; fiat?: number | null };
const okPut = (p: unknown): p is Put => {
  const o = p as Put;
  return !!o && typeof o.id === "string" && ITEM.test(o.id) && SPRITES.has(o.sprite) && Number.isInteger(o.x) && Number.isInteger(o.y)
    && o.x >= 0 && o.x < 400 && o.y >= 0 && o.y < 400
    && (o.interaction == null || INTERACTIONS.has(o.interaction))
    && (o.fiat == null || (Number.isInteger(o.fiat) && o.fiat > 0 && o.fiat <= CASH_CAP));
};

router.get("/sim/world/:floor/items", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Login required" }); return; }
  const floor = String(req.params.floor);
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
  const floor = String(req.params.floor);
  if (!FLOOR.test(floor)) { res.status(400).json({ error: "bad floor" }); return; }
  const body = req.body as { put?: unknown[]; remove?: unknown[] };
  const put = (Array.isArray(body.put) ? body.put : []).filter(okPut).slice(0, 60);
  const remove = (Array.isArray(body.remove) ? body.remove : []).filter((x): x is string => typeof x === "string" && ITEM.test(x) && !x.startsWith("cash-")).slice(0, 60);
  try {
    const city = await cityOf(req.user.id, null);
    if (put.length) {
      const [{ live }] = await db.select({ live: sql<number>`count(*)::int` }).from(simFloorItemsTable).where(and(eq(simFloorItemsTable.city, city), eq(simFloorItemsTable.floorId, floor), eq(simFloorItemsTable.removed, false)));
      const room = Math.max(0, LIVE_CAP - live);
      for (const p of put.slice(0, Math.max(room, put.filter((q) => q.id.startsWith("lamp-")).length))) {
        await db.insert(simFloorItemsTable)
          .values({ city, floorId: floor, itemId: p.id, sprite: p.sprite, x: p.x, y: p.y, interaction: p.interaction ?? null, fiat: p.fiat ?? null, removed: false, updatedAt: new Date() })
          .onConflictDoUpdate({ target: [simFloorItemsTable.city, simFloorItemsTable.floorId, simFloorItemsTable.itemId], set: { sprite: p.sprite, x: p.x, y: p.y, interaction: p.interaction ?? null, removed: false, updatedAt: new Date() } });
      }
    }
    for (const id of remove) {
      await db.update(simFloorItemsTable).set({ removed: true, updatedAt: new Date() }).where(and(eq(simFloorItemsTable.city, city), eq(simFloorItemsTable.floorId, floor), eq(simFloorItemsTable.itemId, id)));
    }
    res.json({ ok: true });
  } catch (err) {
    console.error("[sim-world] post", err);
    res.status(500).json({ error: "Failed to save the floor" });
  }
});

router.post("/sim/world/:floor/claim", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Login required" }); return; }
  const floor = String(req.params.floor);
  const id = String((req.body as { id?: unknown }).id ?? "");
  if (!FLOOR.test(floor) || !ITEM.test(id)) { res.status(400).json({ error: "bad item" }); return; }
  try {
    const city = await cityOf(req.user.id, null);
    // only one claim flips removed from false to true; everyone else is told it is gone
    const rows = await db.update(simFloorItemsTable).set({ removed: true, updatedAt: new Date() })
      .where(and(eq(simFloorItemsTable.city, city), eq(simFloorItemsTable.floorId, floor), eq(simFloorItemsTable.itemId, id), eq(simFloorItemsTable.removed, false)))
      .returning({ fiat: simFloorItemsTable.fiat });
    res.json({ ok: rows.length > 0, fiat: rows[0]?.fiat ?? 0 });
  } catch (err) {
    console.error("[sim-world] claim", err);
    res.status(500).json({ error: "Failed to claim" });
  }
});

export default router;

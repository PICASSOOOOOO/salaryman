import { Router, type IRouter, type Request, type Response } from "express";
import { db, pabloMemoriesTable, usersTable, vaultAccessEventsTable } from "@workspace/db";
import { and, eq, sql } from "drizzle-orm";
import { decryptPabloMemory, encryptPabloMemory } from "../lib/user-data-text-crypto";
import { isSensitivePabloMemory } from "../lib/pablo-chat-memory";

const router: IRouter = Router();

function requireAuth(req: Request, res: Response): string | null {
  if (!req.isAuthenticated?.()) { res.status(401).json({ error: "Login required" }); return null; }
  return req.user?.id ?? null;
}

const KINDS = new Set(["lesson", "preference", "fact", "decision"]);

function setPrivateHeaders(res: Response) {
  res.setHeader("Cache-Control", "private, no-store, max-age=0");
  res.setHeader("Pragma", "no-cache");
}

async function auditMemoryAccess(
  ownerUserId: string,
  actorUserId: string,
  action: string,
  recordId: string | null = null,
) {
  await db.insert(vaultAccessEventsTable).values({
    ownerUserId,
    actorUserId,
    recordId,
    recordType: "pablo_memory",
    action,
  });
}

// Pablo's persistent memory — discrete, per-entry lessons/decisions that survive
// across sessions (the compound-engineering idea: every interaction can leave a
// durable lesson Pablo recalls later). Distinct from the generic user_memory blob.
router.get("/pablo/memory", async (req, res) => {
  setPrivateHeaders(res);
  const userId = requireAuth(req, res); if (!userId) return;
  try {
    const source = typeof req.query.source === "string" ? req.query.source.slice(0, 40) : null;
    if (source === "pablo-chat") {
      const [user] = await db.select({ pabloPrivacyMode: usersTable.pabloPrivacyMode })
        .from(usersTable).where(eq(usersTable.id, userId)).limit(1);
      if (!user || user.pabloPrivacyMode) {
        res.json({ memories: [] });
        return;
      }
    }
    await auditMemoryAccess(userId, userId, source === "pablo-chat" ? "owner_read" : "owner_list");
    const rows = await db.select().from(pabloMemoriesTable)
      .where(source
        ? and(eq(pabloMemoriesTable.userId, userId), eq(pabloMemoriesTable.source, source))
        : eq(pabloMemoriesTable.userId, userId))
      .orderBy(sql`${pabloMemoriesTable.weight} DESC`, sql`${pabloMemoriesTable.createdAt} DESC`)
      .limit(200);
    res.json({
      memories: rows.map((row) => ({
        ...row,
        content: decryptPabloMemory(row.userId, row.source, row.content),
      })),
    });
  } catch { res.status(500).json({ error: "Failed to fetch memory" }); }
});

router.post("/pablo/memory", async (req, res) => {
  setPrivateHeaders(res);
  const userId = requireAuth(req, res); if (!userId) return;
  const { content, kind, source, weight } = req.body ?? {};
  if (!content || typeof content !== "string" || !content.trim()) {
    res.status(400).json({ error: "content required" }); return;
  }
  if (isSensitivePabloMemory(content)) {
    res.status(400).json({ error: "Sensitive credentials cannot be saved as Pablo memory" });
    return;
  }
  try {
    if (source === "pablo-chat") {
      const [user] = await db.select({ pabloPrivacyMode: usersTable.pabloPrivacyMode })
        .from(usersTable).where(eq(usersTable.id, userId)).limit(1);
      if (!user || user.pabloPrivacyMode) {
        res.status(403).json({ error: "Direct-chat memory is disabled by Privacy Mode" });
        return;
      }
      res.status(400).json({ error: "Direct-chat memory is managed by Pablo" });
      return;
    }
    const memorySource = typeof source === "string" ? source.slice(0, 40) : "user";
    const memoryContent = content.trim().slice(0, 2000);
    const [row] = await db.transaction(async (tx) => {
      const [created] = await tx.insert(pabloMemoriesTable).values({
        userId,
        content: encryptPabloMemory(userId, memorySource, memoryContent),
        kind: typeof kind === "string" && KINDS.has(kind) ? kind : "lesson",
        source: memorySource,
        weight: Number.isFinite(Number(weight)) ? Math.max(1, Math.min(10, Math.round(Number(weight)))) : 1,
      }).returning();
      await tx.insert(vaultAccessEventsTable).values({
        ownerUserId: userId,
        actorUserId: userId,
        recordId: String(created.id),
        recordType: "pablo_memory",
        action: "owner_create",
      });
      return [created];
    });
    res.status(201).json({
      memory: { ...row, content: memoryContent },
    });
  } catch { res.status(500).json({ error: "Failed to save memory" }); }
});

router.delete("/pablo/memory/:id", async (req, res) => {
  setPrivateHeaders(res);
  const userId = requireAuth(req, res); if (!userId) return;
  const id = Number(req.params.id);
  if (!Number.isFinite(id)) { res.status(400).json({ error: "bad id" }); return; }
  try {
    const [row] = await db.select({ id: pabloMemoriesTable.id })
      .from(pabloMemoriesTable)
      .where(and(eq(pabloMemoriesTable.id, id), eq(pabloMemoriesTable.userId, userId)))
      .limit(1);
    if (!row) { res.status(404).json({ error: "Memory not found" }); return; }
    await db.transaction(async (tx) => {
      await tx.insert(vaultAccessEventsTable).values({
        ownerUserId: userId,
        actorUserId: userId,
        recordId: String(id),
        recordType: "pablo_memory",
        action: "owner_delete",
      });
      await tx.delete(pabloMemoriesTable)
        .where(and(eq(pabloMemoriesTable.id, id), eq(pabloMemoriesTable.userId, userId)));
    });
    res.json({ ok: true });
  } catch { res.status(500).json({ error: "Failed to delete memory" }); }
});

export default router;

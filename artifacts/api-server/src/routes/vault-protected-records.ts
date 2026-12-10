import { Router, type Request, type Response } from "express";
import { randomUUID } from "node:crypto";
import {
  db,
  orgMembersTable,
  organizationsTable,
  vaultAccessEventsTable,
  vaultProtectedRecordsTable,
} from "@workspace/db";
import { and, desc, eq, inArray } from "drizzle-orm";
import {
  decryptProtectedRecord,
  encryptProtectedRecord,
  protectedRecordSummary,
  type ProtectedRecordPayload,
  type ProtectedRecordType,
} from "../lib/vault-protected-record-crypto";

const router = Router();
const RECORD_TYPES = new Set<ProtectedRecordType>(["credential", "browser_session", "scraped_data"]);
const MAX_SCRAPE_CHARS = 250_000;
const MAX_SESSION_STATE_CHARS = 500_000;

function requireAuth(req: Request, res: Response): req is Request & { user: Express.User } {
  if (!req.isAuthenticated()) {
    res.status(401).json({ error: "Login required" });
    return false;
  }
  return true;
}

function setPrivateHeaders(res: Response) {
  res.setHeader("Cache-Control", "private, no-store, max-age=0");
  res.setHeader("Pragma", "no-cache");
  res.setHeader("X-Content-Type-Options", "nosniff");
}

function cleanText(value: unknown, maxLength: number): string | null {
  if (typeof value !== "string") return null;
  const text = value.trim();
  return text.length > 0 && text.length <= maxLength ? text : null;
}

function normalizeSourceUrl(value: unknown, requireHttps: boolean): string | null {
  if (typeof value !== "string" || value.length > 4096) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" && (requireHttps || url.protocol !== "http:")) return null;
    if (url.username || url.password) return null;
    for (const key of [...url.searchParams.keys()]) {
      if (/token|key|secret|auth|session|password|code|email/i.test(key)) url.searchParams.delete(key);
    }
    url.hash = "";
    return url.toString();
  } catch {
    return null;
  }
}

function parseRecord(
  body: unknown,
): { recordType: ProtectedRecordType; payload: ProtectedRecordPayload } | null {
  if (!body || typeof body !== "object" || Array.isArray(body)) return null;
  const input = body as Record<string, unknown>;
  if (typeof input.recordType !== "string" || !RECORD_TYPES.has(input.recordType as ProtectedRecordType)) return null;
  const recordType = input.recordType as ProtectedRecordType;
  const label = cleanText(input.label, 160);
  if (!label) return null;

  if (recordType === "credential") {
    const siteOrigin = normalizeSourceUrl(input.siteOrigin, true);
    const username = typeof input.username === "string" && input.username.length <= 320 ? input.username : null;
    const password = typeof input.password === "string" && input.password.length > 0 && input.password.length <= 4096
      ? input.password
      : null;
    if (!siteOrigin || !password) return null;
    return { recordType, payload: { label, siteOrigin: new URL(siteOrigin).origin, username: username ?? undefined, password } };
  }

  if (recordType === "browser_session") {
    const siteOrigin = normalizeSourceUrl(input.siteOrigin, true);
    if (!siteOrigin || !input.sessionState || typeof input.sessionState !== "object" || Array.isArray(input.sessionState)) return null;
    let serializedState: string;
    try {
      serializedState = JSON.stringify(input.sessionState);
    } catch {
      return null;
    }
    if (!serializedState || serializedState.length > MAX_SESSION_STATE_CHARS) return null;
    return { recordType, payload: { label, siteOrigin: new URL(siteOrigin).origin, sessionState: input.sessionState } };
  }

  const sourceUrl = normalizeSourceUrl(input.sourceUrl, false);
  const title = cleanText(input.title, 500) ?? label;
  const content = typeof input.content === "string" && input.content.length <= MAX_SCRAPE_CHARS ? input.content : null;
  if (!sourceUrl || content === null) return null;
  return {
    recordType,
    payload: {
      label,
      title,
      sourceUrl,
      content,
      author: cleanText(input.author, 160) ?? undefined,
      description: cleanText(input.description, 2000) ?? undefined,
      capturedAt: new Date().toISOString(),
    },
  };
}

async function audit(
  ownerUserId: string,
  actorUserId: string,
  recordId: string | null,
  recordType: string,
  action: string,
  orgId: number | null = null,
) {
  await db.insert(vaultAccessEventsTable).values({
    ownerUserId,
    actorUserId,
    recordId,
    recordType,
    action,
    orgId,
  });
}

function presentRecord(
  record: typeof vaultProtectedRecordsTable.$inferSelect,
  sharedOrgId?: number,
) {
  const recordType = record.recordType as ProtectedRecordType;
  const payload = decryptProtectedRecord(record.ownerUserId, record.id, recordType, record.ciphertext);
  return {
    id: record.id,
    recordType,
    ...protectedRecordSummary(recordType, payload),
    sharedOrgId: sharedOrgId ?? record.sharedOrgId,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  };
}

async function activeOrgIds(userId: string): Promise<number[]> {
  const rows = await db.select({ orgId: orgMembersTable.orgId })
    .from(orgMembersTable)
    .where(and(eq(orgMembersTable.userId, userId), eq(orgMembersTable.status, "active")));
  return rows.map((row) => row.orgId);
}

router.get("/vault/protected-records/organizations", async (req, res) => {
  setPrivateHeaders(res);
  if (!requireAuth(req, res)) return;
  try {
    const organizations = await db.select({ id: organizationsTable.id, name: organizationsTable.name })
      .from(orgMembersTable)
      .innerJoin(organizationsTable, eq(orgMembersTable.orgId, organizationsTable.id))
      .where(and(eq(orgMembersTable.userId, req.user!.id), eq(orgMembersTable.status, "active")));
    return res.json({ organizations });
  } catch {
    return res.status(500).json({ error: "Protected Data Vault is unavailable" });
  }
});

router.get("/vault/protected-records/audit", async (req, res) => {
  setPrivateHeaders(res);
  if (!requireAuth(req, res)) return;
  try {
    const events = await db.select({
      id: vaultAccessEventsTable.id,
      actorUserId: vaultAccessEventsTable.actorUserId,
      recordId: vaultAccessEventsTable.recordId,
      recordType: vaultAccessEventsTable.recordType,
      action: vaultAccessEventsTable.action,
      orgId: vaultAccessEventsTable.orgId,
      createdAt: vaultAccessEventsTable.createdAt,
    })
      .from(vaultAccessEventsTable)
      .where(eq(vaultAccessEventsTable.ownerUserId, req.user!.id))
      .orderBy(desc(vaultAccessEventsTable.createdAt))
      .limit(200);
    return res.json({ events });
  } catch {
    return res.status(500).json({ error: "Protected Data Vault is unavailable" });
  }
});

router.get("/vault/protected-records/shared", async (req, res) => {
  setPrivateHeaders(res);
  if (!requireAuth(req, res)) return;
  try {
    const orgIds = await activeOrgIds(req.user!.id);
    if (orgIds.length === 0) return res.json({ records: [] });
    const records = await db.select()
      .from(vaultProtectedRecordsTable)
      .where(inArray(vaultProtectedRecordsTable.sharedOrgId, orgIds))
      .orderBy(desc(vaultProtectedRecordsTable.updatedAt))
      .limit(200);
    const scraped = records.filter((record) => record.recordType === "scraped_data");
    const presented: ReturnType<typeof presentRecord>[] = [];
    for (const record of scraped) {
      const orgId = record.sharedOrgId;
      if (orgId === null) continue;
      await audit(record.ownerUserId, req.user!.id, record.id, record.recordType, "shared_read", orgId);
      presented.push(presentRecord(record, orgId));
    }
    return res.json({ records: presented });
  } catch {
    return res.status(500).json({ error: "Protected Data Vault is unavailable" });
  }
});

router.get("/vault/protected-records", async (req, res) => {
  setPrivateHeaders(res);
  if (!requireAuth(req, res)) return;
  try {
    const records = await db.select()
      .from(vaultProtectedRecordsTable)
      .where(eq(vaultProtectedRecordsTable.ownerUserId, req.user!.id))
      .orderBy(desc(vaultProtectedRecordsTable.updatedAt))
      .limit(200);
    for (const record of records) {
      await audit(req.user!.id, req.user!.id, record.id, record.recordType, "list_read", record.sharedOrgId);
    }
    return res.json({ records: records.map((record) => presentRecord(record)) });
  } catch {
    return res.status(500).json({ error: "Protected Data Vault is unavailable" });
  }
});

router.post("/vault/protected-records", async (req, res) => {
  setPrivateHeaders(res);
  if (!requireAuth(req, res)) return;
  const parsed = parseRecord(req.body);
  if (!parsed) return res.status(400).json({ error: "Invalid protected record" });
  const id = randomUUID();
  try {
    const ciphertext = encryptProtectedRecord(req.user!.id, id, parsed.recordType, parsed.payload);
    const [record] = await db.transaction(async (tx) => {
      const [created] = await tx.insert(vaultProtectedRecordsTable).values({
        id,
        ownerUserId: req.user!.id,
        recordType: parsed.recordType,
        ciphertext,
      }).returning();
      await tx.insert(vaultAccessEventsTable).values({
        ownerUserId: req.user!.id,
        actorUserId: req.user!.id,
        recordId: id,
        recordType: parsed.recordType,
        action: "create",
      });
      return [created];
    });
    return res.status(201).json({ record: presentRecord(record) });
  } catch {
    return res.status(500).json({ error: "Protected Data Vault is unavailable" });
  }
});

router.get("/vault/protected-records/:id", async (req, res) => {
  setPrivateHeaders(res);
  if (!requireAuth(req, res)) return;
  try {
    const [record] = await db.select()
      .from(vaultProtectedRecordsTable)
      .where(eq(vaultProtectedRecordsTable.id, req.params.id))
      .limit(1);
    if (!record) return res.status(404).json({ error: "Record not found" });

    let sharedOrgId: number | null = null;
    if (record.ownerUserId !== req.user!.id) {
      const memberships = await activeOrgIds(req.user!.id);
      if (
        record.recordType !== "scraped_data"
        || record.sharedOrgId === null
        || !memberships.includes(record.sharedOrgId)
      ) return res.status(404).json({ error: "Record not found" });
      sharedOrgId = record.sharedOrgId;
    }
    await audit(record.ownerUserId, req.user!.id, record.id, record.recordType, "read", sharedOrgId);
    const recordType = record.recordType as ProtectedRecordType;
    const payload = decryptProtectedRecord(record.ownerUserId, record.id, recordType, record.ciphertext);
    return res.json({ record: { id: record.id, recordType, ...payload, sharedOrgId, createdAt: record.createdAt, updatedAt: record.updatedAt } });
  } catch {
    return res.status(500).json({ error: "Protected Data Vault is unavailable" });
  }
});

router.patch("/vault/protected-records/:id/share", async (req, res) => {
  setPrivateHeaders(res);
  if (!requireAuth(req, res)) return;
  const value = req.body?.orgId;
  const orgId = value === null ? null : Number(value);
  if (orgId !== null && (!Number.isSafeInteger(orgId) || orgId <= 0)) {
    return res.status(400).json({ error: "Invalid organization" });
  }
  try {
    const [record] = await db.select()
      .from(vaultProtectedRecordsTable)
      .where(and(eq(vaultProtectedRecordsTable.id, req.params.id), eq(vaultProtectedRecordsTable.ownerUserId, req.user!.id)))
      .limit(1);
    if (!record) return res.status(404).json({ error: "Record not found" });
    if (record.recordType !== "scraped_data") {
      return res.status(403).json({ error: "Only scraped records can be shared" });
    }
    if (orgId !== null) {
      const [membership] = await db.select({ orgId: orgMembersTable.orgId })
        .from(orgMembersTable)
        .where(and(
          eq(orgMembersTable.orgId, orgId),
          eq(orgMembersTable.userId, req.user!.id),
          eq(orgMembersTable.status, "active"),
        ))
        .limit(1);
      if (!membership) return res.status(403).json({ error: "Active organization membership required" });
    }
    await db.transaction(async (tx) => {
      await tx.update(vaultProtectedRecordsTable)
        .set({ sharedOrgId: orgId, updatedAt: new Date() })
        .where(and(eq(vaultProtectedRecordsTable.id, record.id), eq(vaultProtectedRecordsTable.ownerUserId, req.user!.id)));
      await tx.insert(vaultAccessEventsTable).values({
        ownerUserId: req.user!.id,
        actorUserId: req.user!.id,
        recordId: record.id,
        recordType: record.recordType,
        action: orgId === null ? "share_revoked" : "shared",
        orgId,
      });
    });
    return res.json({ ok: true, sharedOrgId: orgId });
  } catch {
    return res.status(500).json({ error: "Protected Data Vault is unavailable" });
  }
});

router.delete("/vault/protected-records/:id", async (req, res) => {
  setPrivateHeaders(res);
  if (!requireAuth(req, res)) return;
  try {
    const [record] = await db.select()
      .from(vaultProtectedRecordsTable)
      .where(and(eq(vaultProtectedRecordsTable.id, req.params.id), eq(vaultProtectedRecordsTable.ownerUserId, req.user!.id)))
      .limit(1);
    if (!record) return res.status(404).json({ error: "Record not found" });
    await db.transaction(async (tx) => {
      await tx.insert(vaultAccessEventsTable).values({
        ownerUserId: req.user!.id,
        actorUserId: req.user!.id,
        recordId: record.id,
        recordType: record.recordType,
        action: "delete",
        orgId: record.sharedOrgId,
      });
      await tx.delete(vaultProtectedRecordsTable)
        .where(and(eq(vaultProtectedRecordsTable.id, record.id), eq(vaultProtectedRecordsTable.ownerUserId, req.user!.id)));
    });
    return res.json({ ok: true });
  } catch {
    return res.status(500).json({ error: "Protected Data Vault is unavailable" });
  }
});

export default router;

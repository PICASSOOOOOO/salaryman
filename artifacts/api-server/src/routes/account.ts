import { Router, type IRouter } from "express";
import {
  db,
  contactsTable,
  userMemoryTable,
  usersTable,
  chatChannelsTable,
  chatMessagesTable,
  pabloMemoriesTable,
  pabloAgentRunsTable,
} from "@workspace/db";
import { eq, and, count, inArray } from "drizzle-orm";
import { getAllUsage } from "../lib/usage-meter";
import { getOrInitUsername, changeUsername } from "../lib/username";
import {
  GetAccountWorkspaceLayoutResponse,
  UpdateAccountWorkspaceLayoutBody,
  UpdateAccountWorkspaceLayoutResponse,
} from "@workspace/api-zod";
import { isUserScopedObjectPath } from "../lib/object-access";
import { decryptUserMemory, encryptUserMemory } from "../lib/user-data-text-crypto";

const router: IRouter = Router();

// GET /account/username — current handle + when the next change unlocks.
// Lazily assigns an initial handle derived from the user's name.
router.get("/account/username", async (req, res) => {
  if (!req.isAuthenticated()) {
    res.status(401).json({ error: "Login required" });
    return;
  }
  try {
    const state = await getOrInitUsername(req.user.id);
    const [row] = await db
      .select({ profileImageUrl: usersTable.profileImageUrl })
      .from(usersTable)
      .where(eq(usersTable.id, req.user.id));
    res.json({ ...state, profileImageUrl: row?.profileImageUrl ?? null });
  } catch (err) {
    console.error("[account/username] get error", err);
    res.status(500).json({ error: "Failed to load username" });
  }
});

// POST /account/avatar  body: { objectPath } — set the profile photo from an
// object the client just uploaded via /storage/uploads/request-url. We store
// the raw objectPath ("/objects/...") and resolve it to a serving URL on the
// client; Replit-auth absolute URLs continue to pass through untouched.
router.post("/account/avatar", async (req, res) => {
  if (!req.isAuthenticated()) {
    res.status(401).json({ error: "Login required" });
    return;
  }
  const { objectPath } = req.body as { objectPath?: string };
  if (typeof objectPath !== "string" || !objectPath.startsWith("/objects/")) {
    res.status(400).json({ error: "A valid uploaded objectPath is required" });
    return;
  }
  try {
    if (!isUserScopedObjectPath(objectPath, req.user.id)) {
      res.status(403).json({ error: "Profile photos must be uploaded by this account" });
      return;
    }
    await db.update(usersTable).set({ profileImageUrl: objectPath }).where(eq(usersTable.id, req.user.id));
    res.json({ profileImageUrl: objectPath });
  } catch (err) {
    console.error("[account/avatar] set error", err);
    res.status(500).json({ error: "Failed to set profile photo" });
  }
});

// DELETE /account/avatar — clear the profile photo (falls back to initials).
router.delete("/account/avatar", async (req, res) => {
  if (!req.isAuthenticated()) {
    res.status(401).json({ error: "Login required" });
    return;
  }
  try {
    await db.update(usersTable).set({ profileImageUrl: null }).where(eq(usersTable.id, req.user.id));
    res.json({ profileImageUrl: null });
  } catch (err) {
    console.error("[account/avatar] clear error", err);
    res.status(500).json({ error: "Failed to clear profile photo" });
  }
});

// POST /account/username  body: { username } — set/change with 60-day cooldown.
router.post("/account/username", async (req, res) => {
  if (!req.isAuthenticated()) {
    res.status(401).json({ error: "Login required" });
    return;
  }
  const { username } = req.body as { username?: string };
  if (typeof username !== "string" || !username.trim()) {
    res.status(400).json({ error: "username is required" });
    return;
  }
  try {
    const result = await changeUsername(req.user.id, username);
    if (!result.ok) {
      res.status(result.status).json({ error: result.error, canChangeAt: result.canChangeAt ?? null });
      return;
    }
    res.json(result.state);
  } catch (err) {
    console.error("[account/username] set error", err);
    res.status(500).json({ error: "Failed to set username" });
  }
});

// GET /account/settings — the player's synced UI / display preferences so they
// follow across devices. Returns the stored blob ({ settings, lowGfx, pabloVoiceEnabled }) or
// nulls when the player has never synced (client then keeps its local-only blob).
router.get("/account/settings", async (req, res) => {
  if (!req.isAuthenticated()) {
    res.status(401).json({ error: "Login required" });
    return;
  }
  try {
    const [row] = await db
      .select({ gameSettings: usersTable.gameSettings })
      .from(usersTable)
      .where(eq(usersTable.id, req.user.id));
    const stored = (row?.gameSettings ?? null) as
      | { settings?: Record<string, unknown> | null; lowGfx?: boolean; pabloVoiceEnabled?: boolean }
      | null;
    res.json({
      settings: stored?.settings ?? null,
      lowGfx: typeof stored?.lowGfx === "boolean" ? stored.lowGfx : null,
      pabloVoiceEnabled: typeof stored?.pabloVoiceEnabled === "boolean" ? stored.pabloVoiceEnabled : null,
    });
  } catch (err) {
    console.error("[account/settings] get error", err);
    res.status(500).json({ error: "Failed to load settings" });
  }
});

// PUT /account/settings  body: { settings?: object, lowGfx?: boolean, pabloVoiceEnabled?: boolean } — persist
// the player's UI / display preferences. The client mirrors its local
// sm_game_settings_v1 + salaryman_low_gfx here so the choices follow them to
// another device. We store the blob verbatim (it's the player's own prefs) but
// cap its size to avoid abuse.
router.put("/account/settings", async (req, res) => {
  if (!req.isAuthenticated()) {
    res.status(401).json({ error: "Login required" });
    return;
  }
  const body = req.body as { settings?: unknown; lowGfx?: unknown; pabloVoiceEnabled?: unknown };
  const settings =
    body.settings && typeof body.settings === "object" && !Array.isArray(body.settings)
      ? (body.settings as Record<string, unknown>)
      : undefined;
  const lowGfx = typeof body.lowGfx === "boolean" ? body.lowGfx : undefined;
  const pabloVoiceEnabled = typeof body.pabloVoiceEnabled === "boolean" ? body.pabloVoiceEnabled : undefined;
  if (settings === undefined && lowGfx === undefined && pabloVoiceEnabled === undefined) {
    res.status(400).json({ error: "settings, lowGfx, or pabloVoiceEnabled is required" });
    return;
  }
  // Guard against an oversized blob — the legitimate settings object is tiny.
  if (settings !== undefined && JSON.stringify(settings).length > 8192) {
    res.status(413).json({ error: "settings blob too large" });
    return;
  }
  try {
    const [row] = await db
      .select({ gameSettings: usersTable.gameSettings })
      .from(usersTable)
      .where(eq(usersTable.id, req.user.id));
    const prev = (row?.gameSettings ?? {}) as {
      settings?: Record<string, unknown> | null;
      lowGfx?: boolean;
      pabloVoiceEnabled?: boolean;
    };
    const next = {
      ...(prev as Record<string, unknown>), // keep anything else stored here (the SALARYMAN sim save)
      settings: settings !== undefined ? settings : prev.settings ?? null,
      lowGfx: lowGfx !== undefined ? lowGfx : prev.lowGfx ?? false,
      pabloVoiceEnabled: pabloVoiceEnabled !== undefined
        ? pabloVoiceEnabled
        : prev.pabloVoiceEnabled ?? null,
    };
    await db.update(usersTable).set({ gameSettings: next }).where(eq(usersTable.id, req.user.id));
    res.json({ ok: true, settings: next.settings, lowGfx: next.lowGfx, pabloVoiceEnabled: next.pabloVoiceEnabled });
  } catch (err) {
    console.error("[account/settings] set error", err);
    res.status(500).json({ error: "Failed to save settings" });
  }
});

// GET/PUT /account/sim-save — the SALARYMAN sim's own save (user, Dec 17: a suite bought on desktop must be there on
// the phone). The client sends every salaryman.* key it keeps on the device as one bundle with the time it was
// written; the newest bundle wins. Kept inside users.gameSettings (no new table), capped at 256 KB.
const SIM_SAVE_MAX = 256 * 1024;
router.get("/account/sim-save", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Login required" }); return; }
  try {
    const [row] = await db.select({ gameSettings: usersTable.gameSettings }).from(usersTable).where(eq(usersTable.id, req.user.id));
    const sim = ((row?.gameSettings ?? {}) as { simSave?: { at: number; keys: Record<string, string> } }).simSave ?? null;
    res.json({ save: sim });
  } catch (err) {
    console.error("[account/sim-save] get error", err);
    res.status(500).json({ error: "Failed to load the save" });
  }
});
router.put("/account/sim-save", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Login required" }); return; }
  const body = req.body as { at?: unknown; keys?: unknown };
  const at = typeof body.at === "number" && Number.isFinite(body.at) ? body.at : NaN;
  const keys = body.keys && typeof body.keys === "object" && !Array.isArray(body.keys) ? (body.keys as Record<string, unknown>) : null;
  if (!keys || !Number.isFinite(at)) { res.status(400).json({ error: "at and keys are required" }); return; }
  const clean: Record<string, string> = {};
  for (const [k, v] of Object.entries(keys)) if (/^salaryman\.[\w.:-]{1,64}$/.test(k) && typeof v === "string") clean[k] = v;
  if (JSON.stringify(clean).length > SIM_SAVE_MAX) { res.status(413).json({ error: "save too large" }); return; }
  try {
    const [row] = await db.select({ gameSettings: usersTable.gameSettings }).from(usersTable).where(eq(usersTable.id, req.user.id));
    const prev = (row?.gameSettings ?? {}) as Record<string, unknown> & { simSave?: { at: number } };
    // an older bundle never overwrites a newer one
    if (prev.simSave && prev.simSave.at > at) { res.status(409).json({ error: "a newer save exists", at: prev.simSave.at }); return; }
    await db.update(usersTable).set({ gameSettings: { ...prev, simSave: { at, keys: clean } } }).where(eq(usersTable.id, req.user.id));
    res.json({ ok: true, at });
  } catch (err) {
    console.error("[account/sim-save] set error", err);
    res.status(500).json({ error: "Failed to save" });
  }
});

// GET /account/workspace — account-owned layout for the browser workspace.
router.get("/account/workspace", async (req, res): Promise<void> => {
  if (!req.isAuthenticated()) {
    res.status(401).json({ error: "Login required" });
    return;
  }
  try {
    const [row] = await db
      .select({ workspaceLayout: usersTable.workspaceLayout })
      .from(usersTable)
      .where(eq(usersTable.id, req.user.id));
    if (!row) {
      res.status(404).json({ error: "Account not found" });
      return;
    }
    const layout = row.workspaceLayout === null
      ? null
      : UpdateAccountWorkspaceLayoutBody.safeParse(row.workspaceLayout);
    if (layout !== null && !layout.success) {
      req.log.error({ errors: layout.error.message }, "Stored workspace layout is invalid");
      res.status(500).json({ error: "Stored workspace layout is invalid" });
      return;
    }
    res.json(GetAccountWorkspaceLayoutResponse.parse({ layout: layout?.data ?? null }));
  } catch (err) {
    req.log.error({ err }, "Failed to load account workspace layout");
    res.status(500).json({ error: "Failed to load workspace layout" });
  }
});

// PUT /account/workspace — save one validated account-owned layout.
router.put("/account/workspace", async (req, res): Promise<void> => {
  if (!req.isAuthenticated()) {
    res.status(401).json({ error: "Login required" });
    return;
  }
  const parsed = UpdateAccountWorkspaceLayoutBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  try {
    const [row] = await db
      .update(usersTable)
      .set({ workspaceLayout: parsed.data })
      .where(eq(usersTable.id, req.user.id))
      .returning({ workspaceLayout: usersTable.workspaceLayout });
    if (!row) {
      res.status(404).json({ error: "Account not found" });
      return;
    }
    res.json(UpdateAccountWorkspaceLayoutResponse.parse({ layout: row.workspaceLayout }));
  } catch (err) {
    req.log.error({ err }, "Failed to save account workspace layout");
    res.status(500).json({ error: "Failed to save workspace layout" });
  }
});

router.get("/account/usage", async (req, res) => {
  if (!req.isAuthenticated()) {
    res.status(401).json({ error: "Login required" });
    return;
  }
  try {
    const usage = await getAllUsage(req.user.id);
    res.json({ period: new Date().toISOString().slice(0, 7), usage });
  } catch (err) {
    console.error("[account/usage] error", err);
    res.status(500).json({ error: "Failed to load usage" });
  }
});

router.get("/account", async (req, res) => {
  if (!req.isAuthenticated()) {
    res.status(401).json({ error: "Login required" });
    return;
  }

  const [contactCountRow] = await db
    .select({ count: count() })
    .from(contactsTable)
    .where(eq(contactsTable.userId, req.user.id));

  const [memoryRow] = await db
    .select()
    .from(userMemoryTable)
    .where(eq(userMemoryTable.userId, req.user.id));

  const [userRow] = await db
    .select({ pabloPrivacyMode: usersTable.pabloPrivacyMode })
    .from(usersTable)
    .where(eq(usersTable.id, req.user.id));

  res.json({
    user: req.user,
    contactCount: contactCountRow?.count ?? 0,
    memory: userRow?.pabloPrivacyMode
      ? ""
      : decryptUserMemory(req.user.id, memoryRow?.memory ?? ""),
    memoryUpdatedAt: memoryRow?.updatedAt ?? null,
    pabloPrivacyMode: userRow?.pabloPrivacyMode ?? false,
  });
});

router.put("/account/privacy", async (req, res) => {
  if (!req.isAuthenticated()) {
    res.status(401).json({ error: "Login required" });
    return;
  }

  const { pabloPrivacyMode } = req.body as { pabloPrivacyMode?: boolean };
  if (typeof pabloPrivacyMode !== "boolean") {
    res.status(400).json({ error: "pabloPrivacyMode must be a boolean" });
    return;
  }

  const userId = req.user.id;

  await db.transaction(async (tx) => {
    await tx.update(usersTable).set({ pabloPrivacyMode }).where(eq(usersTable.id, userId));

    if (pabloPrivacyMode) {
      const pabloChannels = await tx
        .select({ id: chatChannelsTable.id })
        .from(chatChannelsTable)
        .where(and(eq(chatChannelsTable.type, "pablo"), eq(chatChannelsTable.user1Id, userId)));

      for (const ch of pabloChannels) {
        await tx.delete(chatMessagesTable).where(eq(chatMessagesTable.channelId, ch.id));
      }

      await tx.delete(userMemoryTable).where(eq(userMemoryTable.userId, userId));
      await tx.delete(pabloMemoriesTable)
        .where(and(
          eq(pabloMemoriesTable.userId, userId),
          inArray(pabloMemoriesTable.source, ["pablo-chat", "agent"]),
        ));
      await tx.delete(pabloAgentRunsTable)
        .where(eq(pabloAgentRunsTable.userId, userId));
    }
  });

  res.json({ ok: true, pabloPrivacyMode });
});

router.put("/account/memory", async (req, res) => {
  if (!req.isAuthenticated()) {
    res.status(401).json({ error: "Login required" });
    return;
  }

  const { memory } = req.body as { memory: string };

  const [u] = await db
    .select({ pabloPrivacyMode: usersTable.pabloPrivacyMode })
    .from(usersTable)
    .where(eq(usersTable.id, req.user.id));
  if (u?.pabloPrivacyMode) {
    res.status(403).json({ error: "Memory cannot be saved while Pablo privacy mode is on" });
    return;
  }

  await db
    .insert(userMemoryTable)
    .values({ userId: req.user.id, memory: encryptUserMemory(req.user.id, memory ?? "") })
    .onConflictDoUpdate({
      target: userMemoryTable.userId,
      set: { memory: encryptUserMemory(req.user.id, memory ?? "") },
    });

  res.json({ ok: true });
});

router.delete("/account/data", async (req, res) => {
  if (!req.isAuthenticated()) {
    res.status(401).json({ error: "Login required" });
    return;
  }

  const { scope } = req.query as { scope?: string };

  if (scope === "memory" || !scope) {
    await db
      .delete(userMemoryTable)
      .where(eq(userMemoryTable.userId, req.user.id));
  }

  if (scope === "contacts" || !scope) {
    await db
      .delete(contactsTable)
      .where(eq(contactsTable.userId, req.user.id));
  }

  res.json({ ok: true });
});

export default router;

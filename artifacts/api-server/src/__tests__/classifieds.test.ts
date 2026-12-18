import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import express, { type Express } from "express";
import request from "supertest";
import { randomUUID } from "node:crypto";
import {
  bankAccountsTable, bankTransactionsTable, classifiedApplicationsTable, db, notificationsTable, organizationsTable,
  orgMembersTable, playerLedgerTable, serviceListingsTable, serviceRatingsTable, usersTable,
} from "@workspace/db";
import { eq, inArray } from "drizzle-orm";

const plan = vi.hoisted(() => ({ admins: new Set<string>(), prime: new Set<string>() }));
vi.mock("../lib/plan", async (original) => ({
  ...(await original<typeof import("../lib/plan")>()),
  isPlatformAdminEmail: (email: string) => plan.admins.has(email),
  hasFeature: async (userId: string) => plan.prime.has(userId),
}));
const ai = vi.hoisted(() => ({ complete: vi.fn() }));
vi.mock("../lib/internal-ai", () => ({ completeInternalText: ai.complete }));
vi.mock("../lib/pablo-tax", async (original) => ({
  ...(await original<typeof import("../lib/pablo-tax")>()),
  canUseApiFeatures: async () => ({ allowed: true, owedCents: 0 }),
  chargePabloTax: vi.fn(async () => ({})),
}));

import classifiedsRouter from "../routes/classifieds";
import servicesRouter from "../routes/services";
import { rankCandidates } from "../lib/classifieds-rank";

type User = { id: string; email: string; firstName: string };
let app: Express;
const users: User[] = [];
const orgIds: number[] = [];

const as = (user: User | null) => {
  const send = (method: "get" | "post", path: string, body?: object) => {
    const call = request(app)[method](`/api${path}`).set("x-user", user ? JSON.stringify(user) : "");
    return body ? call.send(body) : call;
  };
  return { get: (path: string) => send("get", path), post: (path: string, body: object = {}) => send("post", path, body) };
};

async function person(name: string, cash = 10_000): Promise<User> {
  const [row] = await db.insert(usersTable).values({ email: `cl-${randomUUID()}@example.test`, firstName: name }).returning();
  const user = { id: row.id, email: row.email!, firstName: name };
  users.push(user);
  await db.insert(bankAccountsTable).values({ userId: user.id, kind: "cash", label: "CASH", balance: cash });
  // No quarantined starter money in these tests.
  await db.insert(playerLedgerTable).values({ userId: user.id, quarantineFiat: 0 }).onConflictDoUpdate({ target: playerLedgerTable.userId, set: { quarantineFiat: 0 } });
  return user;
}
const cash = async (user: User) =>
  (await db.select().from(bankAccountsTable).where(eq(bankAccountsTable.userId, user.id))).reduce((sum, row) => sum + row.balance, 0);
const job = async (id: number) => (await db.select().from(serviceListingsTable).where(eq(serviceListingsTable.id, id)))[0];
async function post(boss: User, extra: object = {}): Promise<number> {
  const res = await as(boss).post("/classifieds", { title: "Design a logo", category: "Design", payFiat: 1000, ...extra });
  expect(res.status, JSON.stringify(res.body)).toBe(200);
  return res.body.id;
}
async function hire(boss: User, worker: User, id: number, apply: object = {}) {
  expect((await as(worker).post(`/classifieds/${id}/apply`, apply)).status).toBe(200);
  return as(boss).post(`/classifieds/${id}/give`, { best: true });
}

beforeAll(() => {
  app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    const raw = req.header("x-user");
    Object.assign(req, { isAuthenticated: () => !!raw, user: raw ? JSON.parse(raw) : undefined });
    next();
  });
  app.use("/api", classifiedsRouter, servicesRouter);
});

afterAll(async () => {
  const ids = users.map((user) => user.id);
  if (!ids.length) return;
  const jobs = await db.select({ id: serviceListingsTable.id }).from(serviceListingsTable).where(inArray(serviceListingsTable.posterUserId, ids));
  if (jobs.length) await db.delete(serviceRatingsTable).where(inArray(serviceRatingsTable.listingId, jobs.map((row) => row.id)));
  await db.delete(serviceListingsTable).where(inArray(serviceListingsTable.posterUserId, ids));
  await db.delete(classifiedApplicationsTable).where(inArray(classifiedApplicationsTable.userId, ids));
  await db.delete(notificationsTable).where(inArray(notificationsTable.userId, ids));
  await db.delete(bankTransactionsTable).where(inArray(bankTransactionsTable.userId, ids));
  await db.delete(bankAccountsTable).where(inArray(bankAccountsTable.userId, ids));
  await db.delete(playerLedgerTable).where(inArray(playerLedgerTable.userId, ids));
  if (orgIds.length) await db.delete(organizationsTable).where(inArray(organizationsTable.id, orgIds));
  await db.delete(usersTable).where(inArray(usersTable.id, ids));
});

describe("CLASSIFIEDS one-time jobs", () => {
  it("locks pay, hires, takes the work and pays once", async () => {
    const boss = await person("Boss"); const worker = await person("Linh", 0);
    const id = await post(boss);
    expect(await cash(boss)).toBe(9000);
    expect((await as(null).get("/classifieds")).body.ads.some((ad: { id: number }) => ad.id === id)).toBe(true);
    expect((await hire(boss, worker, id)).body.name).toBe("Linh");
    expect((await as(boss).post(`/classifieds/${id}/pay`)).status).toBe(409);
    expect((await as(worker).post(`/classifieds/${id}/hand-in`, { url: "example.com/logo" })).status).toBe(200);
    expect((await job(id)).deliveryUrl).toBe("https://example.com/logo");
    // Ten taps at once still pay one time.
    const taps = await Promise.all(Array.from({ length: 10 }, () => as(boss).post(`/classifieds/${id}/pay`)));
    expect(taps.filter((tap) => tap.status === 200)).toHaveLength(1);
    expect([await cash(boss), await cash(worker)]).toEqual([9000, 1000]);
    expect((await as(boss).post(`/services/${id}/rate`, { stars: 5 })).status).toBe(200);
    expect((await as(worker).post(`/services/${id}/rate`, { stars: 4 })).status).toBe(200);
  });

  it("never spends the same money on two ads", async () => {
    const boss = await person("Broke", 1000);
    const posts = await Promise.all([1, 2, 3].map(() => as(boss).post("/classifieds", { title: "Same money", payFiat: 1000 })));
    expect(posts.map((res) => res.status).sort()).toEqual([200, 402, 402]);
    expect(await cash(boss)).toBe(0);
  });

  it("settles the difference when the worker asks for another price", async () => {
    const boss = await person("Boss"); const low = await person("Low", 0); const high = await person("High", 0);
    await hire(boss, low, await post(boss), { askFiat: 800 });
    expect(await cash(boss)).toBe(9200);
    await hire(boss, high, await post(boss), { askFiat: 1500 });
    expect(await cash(boss)).toBe(7700);
  });

  it("keeps the boss from pulling pay after giving the job, and old endpoints can't get around it", async () => {
    const boss = await person("Boss"); const worker = await person("Worker", 0);
    const id = await post(boss);
    expect((await as(worker).post(`/services/${id}/claim`)).status).toBe(409);
    await hire(boss, worker, id);
    for (const path of [`/classifieds/${id}/cancel`, `/services/${id}/cancel`, `/services/${id}/dispute`, `/services/${id}/complete`]) {
      expect((await as(boss).post(path)).status, path).toBe(409);
    }
    await db.update(serviceListingsTable).set({ claimedAt: new Date(Date.now() - 8 * 86_400_000) }).where(eq(serviceListingsTable.id, id));
    expect((await as(boss).post(`/classifieds/${id}/cancel`)).status).toBe(200);
    expect(await cash(boss)).toBe(10_000);
  });

  it("pays ignored work after 3 days", async () => {
    const boss = await person("Boss"); const worker = await person("Worker", 0);
    const id = await post(boss);
    await hire(boss, worker, id);
    await as(worker).post(`/classifieds/${id}/hand-in`, { note: "Done" });
    await as(worker).get("/classifieds/mine");
    expect(await cash(worker)).toBe(0);
    await db.update(serviceListingsTable).set({ deliveredAt: new Date(Date.now() - 73 * 3_600_000) }).where(eq(serviceListingsTable.id, id));
    await Promise.all([as(worker).get("/classifieds/mine"), as(boss).get("/classifieds/mine")]);
    expect(await cash(worker)).toBe(1000);
  });

  it("gives back, sends back, and freezes pay until an admin settles", async () => {
    const boss = await person("Boss"); const worker = await person("Worker", 0); const admin = await person("Admin");
    const stranger = await person("Stranger");
    const id = await post(boss);
    await hire(boss, worker, id);
    expect((await as(worker).post(`/classifieds/${id}/give-back`)).status).toBe(200);
    expect((await job(id)).status).toBe("open");
    await hire(boss, worker, id);
    await as(worker).post(`/classifieds/${id}/hand-in`, { note: "Draft" });
    expect((await as(boss).post(`/classifieds/${id}/redo`, { note: "Make it blue" })).status).toBe(200);
    expect((await as(stranger).post(`/classifieds/${id}/help`)).status).toBe(403);
    expect((await as(worker).post(`/classifieds/${id}/help`)).status).toBe(200);
    expect((await as(admin).post(`/classifieds/${id}/settle`, { to: "worker" })).status).toBe(403);
    plan.admins.add(admin.email);
    expect((await as(admin).get("/classifieds/mine")).body.help.some((row: { id: number }) => row.id === id)).toBe(true);
    expect((await as(admin).post(`/classifieds/${id}/settle`, { to: "worker" })).status).toBe(200);
    expect((await as(admin).post(`/classifieds/${id}/settle`, { to: "worker" })).status).toBe(409);
    expect([await cash(boss), await cash(worker)]).toEqual([9000, 1000]);
  });

  it("refuses unsafe links and other people's files", async () => {
    const boss = await person("Boss"); const worker = await person("Worker", 0);
    const id = await post(boss);
    await hire(boss, worker, id);
    expect((await as(worker).post(`/classifieds/${id}/hand-in`, { url: "javascript:alert(1)" })).status).toBe(400);
    expect((await as(worker).post(`/classifieds/${id}/hand-in`, { file: "/objects/user-uploads/someone/else" })).status).toBe(400);
  });
});

describe("CLASSIFIEDS teams", () => {
  it("shows the team first, gives to a teammate, and nobody signs off their own pay", async () => {
    const boss = await person("Boss"); const manager = await person("Manager", 0); const outsider = await person("Outsider", 0);
    const [org] = await db.insert(organizationsTable).values({ name: "Test Org", ownerUserId: boss.id }).returning();
    orgIds.push(org.id);
    await db.insert(orgMembersTable).values([
      { orgId: org.id, userId: boss.id, role: "owner", status: "active" },
      { orgId: org.id, userId: manager.id, role: "manager", status: "active" },
    ]);
    const id = await post(boss, { orgId: org.id });
    const sees = async (user: User) => (await as(user).get("/classifieds")).body.ads.some((ad: { id: number }) => ad.id === id);
    expect([await sees(manager), await sees(outsider)]).toEqual([true, false]);
    expect((await as(outsider).post(`/classifieds/${id}/apply`)).status).toBe(403);
    expect((await as(boss).post(`/classifieds/${id}/give`, { userId: outsider.id })).status).toBe(403);
    expect((await as(manager).post(`/classifieds/${id}/give`, { userId: manager.id })).status).toBe(400);
    expect((await as(boss).get(`/classifieds/${id}/people`)).body.team.map((m: { userId: string }) => m.userId)).toEqual([manager.id]);
    expect((await as(boss).post(`/classifieds/${id}/give`, { userId: manager.id })).status).toBe(200);
    await as(manager).post(`/classifieds/${id}/hand-in`, { note: "Done" });
    expect((await as(manager).post(`/classifieds/${id}/pay`)).status).toBe(403);
    expect((await as(boss).post(`/classifieds/${id}/pay`)).status).toBe(200);
    expect(await cash(manager)).toBe(1000);

    await db.update(serviceListingsTable).set({ teamUntil: new Date(Date.now() - 1) }).where(eq(serviceListingsTable.id, await post(boss, { orgId: org.id, title: "Open now" })));
    expect((await as(outsider).get("/classifieds")).body.ads.some((ad: { title: string; boss: string }) => ad.title === "Open now" && ad.boss === "Test Org")).toBe(true);
  });
});

describe("CLASSIFIEDS steady jobs", () => {
  it("pays by the hour from the locked hours and returns the rest", async () => {
    const boss = await person("Boss"); const worker = await person("Worker", 0);
    const id = await post(boss, { kind: "steady", payFiat: 100, hours: 10 });
    expect(await cash(boss)).toBe(9000);
    await hire(boss, worker, id);
    expect((await as(worker).post(`/classifieds/${id}/hand-in`, { note: "Too many", hours: 11 })).status).toBe(400);
    await as(worker).post(`/classifieds/${id}/hand-in`, { note: "Monday", hours: 4 });
    expect((await as(boss).post(`/classifieds/${id}/pay`)).status).toBe(200);
    expect([(await job(id)).status, await cash(worker)]).toEqual(["claimed", 400]);
    expect((await as(boss).post(`/classifieds/${id}/add-hours`, { hours: 5 })).status).toBe(200);
    expect((await job(id)).escrowFiat).toBe(1100);
    expect((await as(boss).post(`/classifieds/${id}/cancel`)).status).toBe(200);
    expect([await cash(boss), (await job(id)).status]).toEqual([9600, "complete"]);
  });
});

describe("PABLO CORP and PABLO PRIME", () => {
  it("only lets admins post PABLO CORP jobs, and workers must agree", async () => {
    const admin = await person("Admin"); const worker = await person("Worker", 0);
    expect((await as(worker).post("/classifieds", { title: "Fake", payFiat: 1, pabloCorp: true })).status).toBe(403);
    plan.admins.add(admin.email);
    const id = await post(admin, { pabloCorp: true });
    expect((await as(worker).post(`/classifieds/${id}/apply`)).status).toBe(400);
    expect((await as(worker).post(`/classifieds/${id}/apply`, { agree: true })).status).toBe(200);
  });

  it("does the work for bosses who have PABLO PRIME and returns the pay", async () => {
    const boss = await person("Boss");
    const id = await post(boss, { category: "Writing" });
    expect((await as(boss).post(`/classifieds/${id}/give`, { pabloPrime: true })).status).toBe(402);
    plan.prime.add(boss.id);
    ai.complete.mockRejectedValueOnce(new Error("down"));
    await as(boss).post(`/classifieds/${id}/give`, { pabloPrime: true });
    await vi.waitFor(async () => expect((await job(id)).status).toBe("open"));
    ai.complete.mockResolvedValueOnce({ content: "Finished words", provider: "claude" });
    await as(boss).post(`/classifieds/${id}/give`, { pabloPrime: true });
    await vi.waitFor(async () => expect((await job(id)).status).toBe("delivered"));
    expect((await as(boss).post(`/classifieds/${id}/pay`)).status).toBe(200);
    expect(await cash(boss)).toBe(10_000);
  });
});

it("LET PABLO PICK prefers a long good record over one lucky review", () => {
  const base = { sameKindDone: 0, askFiat: 100, onTeam: false };
  const order = rankCandidates([
    { ...base, userId: "lucky", stars: 5, ratings: 1, jobsDone: 1 },
    { ...base, userId: "proven", stars: 4.9, ratings: 30, jobsDone: 30 },
    { ...base, userId: "new", stars: null, ratings: 0, jobsDone: 0 },
  ], 100);
  expect(order.map((c) => c.userId)).toEqual(["proven", "lucky", "new"]);
});

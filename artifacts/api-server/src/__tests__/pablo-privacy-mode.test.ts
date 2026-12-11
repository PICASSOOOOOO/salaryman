import express from "express";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  privacyMode: true,
  insertCalls: [] as Array<{ table: unknown; values: unknown }>,
  deleteCalls: [] as Array<{ table: unknown }>,
  openaiCreate: vi.fn(),
}));

vi.mock("@workspace/integrations-openai-ai-server", () => ({
  openai: {
    chat: {
      completions: {
        create: state.openaiCreate,
      },
    },
  },
}));

vi.mock("@workspace/db", async () => {
  const actual = await vi.importActual<typeof import("@workspace/db")>("@workspace/db");

  function makeSelectChain(table: unknown) {
    const chain: any = {
      from(t: unknown) {
        table = t;
        return chain;
      },
      where() {
        return chain;
      },
      orderBy() {
        return chain;
      },
      limit() {
        return chain;
      },
      then(resolve: (value: unknown) => void, reject?: (err: unknown) => void) {
        let rows: unknown[] = [];
        if (table === actual.usersTable) {
          rows = [{ pabloPrivacyMode: state.privacyMode }];
        } else if (table === actual.chatChannelsTable) {
          rows = [{ id: 99 }];
        }
        return Promise.resolve(rows).then(resolve, reject);
      },
    };
    return chain;
  }

  function makeTx() {
    return {
      select: () => makeSelectChain(null),
      update: () => ({
        set: () => ({
          where: () => Promise.resolve([]),
        }),
      }),
      delete: (table: unknown) => ({
        where: () => {
          state.deleteCalls.push({ table });
          return Promise.resolve([]);
        },
      }),
      insert: (table: unknown) => ({
        values: (values: unknown) => {
          state.insertCalls.push({ table, values });
          return {
            returning: () => Promise.resolve([{ id: 1, ...(values as object) }]),
          };
        },
      }),
    };
  }

  return {
    ...actual,
    db: {
      select: () => makeSelectChain(null),
      insert: (table: unknown) => ({
        values: (values: unknown) => {
          state.insertCalls.push({ table, values });
          return {
            returning: () => Promise.resolve([{ id: 1, ...(values as object) }]),
          };
        },
      }),
      delete: (table: unknown) => ({
        where: () => {
          state.deleteCalls.push({ table });
          return Promise.resolve([]);
        },
      }),
      transaction: async (fn: (tx: ReturnType<typeof makeTx>) => Promise<unknown>) => fn(makeTx()),
    },
  };
});

import {
  pabloAgentRunsTable,
  pabloMemoriesTable,
  userMemoryTable,
} from "@workspace/db";
import pabloAgentRouter, {
  getPabloAgentSystemPrompt,
  getPabloAgentTools,
} from "../routes/pablo-agent";
import pabloMemoryRouter from "../routes/pablo-memory";
import accountRouter from "../routes/account";

function buildApp() {
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    (req as any).isAuthenticated = () => true;
    (req as any).user = { id: "privacy-test-user" };
    next();
  });
  app.use(pabloAgentRouter);
  app.use(pabloMemoryRouter);
  app.use(accountRouter);
  return app;
}

describe("Pablo Privacy Mode automation coverage", () => {
  beforeEach(() => {
    state.privacyMode = true;
    state.insertCalls.length = 0;
    state.deleteCalls.length = 0;
    state.openaiCreate.mockReset();
  });

  it("removes memory tools and instructions from Pablo Agent when Privacy Mode is on", () => {
    const privateTools = getPabloAgentTools(true).map((t) => t.function.name);
    expect(privateTools).not.toContain("recall_memory");
    expect(privateTools).not.toContain("save_memory");
    expect(privateTools).toContain("list_deals");
    expect(privateTools).toContain("finish");

    const normalTools = getPabloAgentTools(false).map((t) => t.function.name);
    expect(normalTools).toContain("recall_memory");
    expect(normalTools).toContain("save_memory");

    const privatePrompt = getPabloAgentSystemPrompt(true);
    expect(privatePrompt).toContain("Privacy Mode is enabled");
    expect(privatePrompt).not.toContain("save_memory");
    expect(privatePrompt).not.toContain("recall_memory");
  });

  it("blocks GET and POST /pablo/memory across all sources when Privacy Mode is on", async () => {
    const app = buildApp();

    const getAll = await request(app).get("/pablo/memory");
    expect(getAll.status).toBe(200);
    expect(getAll.body).toEqual({ memories: [], privacyMode: true });

    const getAgent = await request(app).get("/pablo/memory?source=agent");
    expect(getAgent.status).toBe(200);
    expect(getAgent.body).toEqual({ memories: [], privacyMode: true });

    const postMemory = await request(app)
      .post("/pablo/memory")
      .send({ content: "Remember my pricing rule", source: "agent" });
    expect(postMemory.status).toBe(403);
    expect(state.insertCalls).toHaveLength(0);
  });

  it("runs /pablo/agent/run ephemerally without persisting runs or memories when Privacy Mode is on", async () => {
    state.openaiCreate.mockResolvedValue({
      choices: [
        {
          message: {
            content: "Reviewed your pipeline without saving memory.",
            tool_calls: [],
          },
        },
      ],
    });

    const app = buildApp();
    const runRes = await request(app)
      .post("/pablo/agent/run")
      .send({ goal: "Check my open deals" });

    expect(runRes.status).toBe(200);
    expect(runRes.body.privacyMode).toBe(true);
    expect(runRes.body.run.ephemeral).toBe(true);
    expect(state.insertCalls).toHaveLength(0);

    const passedTools = state.openaiCreate.mock.calls[0]?.[0]?.tools ?? [];
    expect(passedTools.map((t: any) => t.function.name)).not.toContain("save_memory");
    expect(passedTools.map((t: any) => t.function.name)).not.toContain("recall_memory");

    const runsRes = await request(app).get("/pablo/agent/runs");
    expect(runsRes.status).toBe(200);
    expect(runsRes.body).toEqual({ runs: [], privacyMode: true });
  });

  it("clears Pablo agent runs and memories when enabling Privacy Mode via PUT /account/privacy", async () => {
    const app = buildApp();
    const res = await request(app)
      .put("/account/privacy")
      .send({ pabloPrivacyMode: true });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true, pabloPrivacyMode: true });

    const deletedTables = state.deleteCalls.map((c) => c.table);
    expect(deletedTables).toContain(userMemoryTable);
    expect(deletedTables).toContain(pabloMemoriesTable);
    expect(deletedTables).toContain(pabloAgentRunsTable);
  });
});

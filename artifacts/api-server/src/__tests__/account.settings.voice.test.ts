import { beforeEach, describe, expect, it, vi } from "vitest";

const mocked = vi.hoisted(() => ({
  storedSettings: null as Record<string, unknown> | null,
  updateCalls: [] as Array<Record<string, unknown>>,
}));

vi.mock("@workspace/db", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@workspace/db")>();
  return {
    ...actual,
    db: {
      select: () => ({
        from: () => ({
          where: async () => [{ gameSettings: mocked.storedSettings }],
        }),
      }),
      update: () => ({
        set: (values: Record<string, unknown>) => ({
          where: async () => {
            mocked.updateCalls.push(values);
            mocked.storedSettings = values.gameSettings as Record<string, unknown>;
          },
        }),
      }),
    },
  };
});

import express from "express";
import request from "supertest";
import accountRouter from "../routes/account";

function buildApp() {
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    (req as any).isAuthenticated = () => true;
    (req as any).user = { id: "voice-pref-user" };
    next();
  });
  app.use("/api", accountRouter);
  return app;
}

describe("account-synced PABLO voice preference", () => {
  beforeEach(() => {
    mocked.storedSettings = {
      settings: { master: 0.7 },
      lowGfx: true,
      pabloVoiceEnabled: false,
    };
    mocked.updateCalls.length = 0;
  });

  it("persists the voice preference without replacing other account settings", async () => {
    const app = buildApp();
    const put = await request(app).put("/api/account/settings").send({ pabloVoiceEnabled: true });

    expect(put.status).toBe(200);
    expect(put.body.pabloVoiceEnabled).toBe(true);
    expect(mocked.storedSettings).toEqual({
      settings: { master: 0.7 },
      lowGfx: true,
      pabloVoiceEnabled: true,
    });

    const get = await request(app).get("/api/account/settings");
    expect(get.status).toBe(200);
    expect(get.body.pabloVoiceEnabled).toBe(true);
    expect(mocked.updateCalls).toHaveLength(1);
  });
});

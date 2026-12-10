import { beforeEach, describe, expect, it, vi } from "vitest";

const sessionMockState = vi.hoisted(() => ({
  row: null as null | { sid: string; sess: Record<string, unknown>; expire: Date },
}));

vi.mock("@workspace/db", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@workspace/db")>();
  return {
    ...actual,
    db: {
      insert: () => ({
        values: async (row: typeof sessionMockState.row) => { sessionMockState.row = row; },
      }),
      select: () => {
        const builder: any = {
          from: () => builder,
          where: () => builder,
          then: (resolve: (value: unknown) => unknown, reject: (error: unknown) => unknown) =>
            Promise.resolve(sessionMockState.row ? [sessionMockState.row] : []).then(resolve, reject),
        };
        return builder;
      },
      update: () => {
        let update: Record<string, unknown> = {};
        const builder: any = {
          set: (value: Record<string, unknown>) => { update = value; return builder; },
          where: async () => {
            if (sessionMockState.row) {
              sessionMockState.row = { ...sessionMockState.row, ...update } as typeof sessionMockState.row;
            }
          },
        };
        return builder;
      },
      delete: () => ({
        where: async () => { sessionMockState.row = null; },
      }),
    },
  };
});

import type { AuthUser } from "@workspace/api-zod";
import { createSession, getSession, updateSession, type SessionData } from "./replit-auth";

const testUser = {
  id: "session-test-user",
  email: null,
  firstName: "PrivateFirst",
  lastName: "PrivateLast",
  profileImageUrl: null,
} as AuthUser;

function sessionData(accessToken: string, refreshToken?: string): SessionData {
  return {
    user: testUser,
    access_token: accessToken,
    ...(refreshToken ? { refresh_token: refreshToken } : {}),
    expires_at: 1_900_000_000,
  };
}

describe("OIDC session persistence", () => {
  beforeEach(() => {
    process.env.SESSION_SECRET = "session-test-encryption-key";
    process.env.APP_DATA_ENCRYPTION_KEYRING = JSON.stringify({
      k1: Buffer.alloc(32, 9).toString("base64"),
    });
    delete process.env.APP_DATA_ENCRYPTION_ACTIVE_KEY_ID;
    sessionMockState.row = null;
  });

  it("encrypts tokens on create and update while returning plaintext only in memory", async () => {
    const data = sessionData("access-secret", "refresh-secret");
    const sid = await createSession(data);
    expect(sessionMockState.row?.sid).not.toBe(sid);
    expect(sessionMockState.row?.sid).toMatch(/^[0-9a-f]{64}$/);
    expect(JSON.stringify(sessionMockState.row?.sess)).not.toContain("access-secret");
    expect(JSON.stringify(sessionMockState.row?.sess)).not.toContain("refresh-secret");
    expect(JSON.stringify(sessionMockState.row?.sess)).not.toContain("PrivateFirst");
    expect(JSON.stringify(sessionMockState.row?.sess)).not.toContain("PrivateLast");
    expect(await getSession(sid)).toEqual(data);

    await updateSession(sid, sessionData("rotated-access-secret", "rotated-refresh-secret"));
    expect(JSON.stringify(sessionMockState.row?.sess)).not.toContain("rotated-access-secret");
    expect(await getSession(sid)).toEqual(sessionData("rotated-access-secret", "rotated-refresh-secret"));
  });

  it("encrypts legacy plaintext session tokens on first read", async () => {
    const sid = "legacy-session";
    sessionMockState.row = {
      sid,
      sess: sessionData("old-access-token", "old-refresh-token") as unknown as Record<string, unknown>,
      expire: new Date(Date.now() + 60_000),
    };
    expect(await getSession(sid)).toEqual(sessionData("old-access-token", "old-refresh-token"));
    expect(JSON.stringify(sessionMockState.row.sess)).not.toContain("old-access-token");
    expect(JSON.stringify(sessionMockState.row.sess)).not.toContain("old-refresh-token");
    expect(JSON.stringify(sessionMockState.row.sess)).not.toContain("PrivateFirst");
    expect(JSON.stringify(sessionMockState.row.sess)).not.toContain("PrivateLast");
    expect(sessionMockState.row.sid).not.toBe(sid);
  });
});

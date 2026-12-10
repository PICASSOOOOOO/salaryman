import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  orgInviteEmailIndexCandidates,
  orgInviteEmailLookupCondition,
  orgMemberInviteEmailIndexCandidates,
  orgMemberInviteEmailLookupCondition,
} from "./org-invite-email-index";

const originalKeyring = process.env.APP_DATA_ENCRYPTION_KEYRING;
const originalActiveKeyId = process.env.APP_DATA_ENCRYPTION_ACTIVE_KEY_ID;

beforeEach(() => {
  process.env.APP_DATA_ENCRYPTION_KEYRING = JSON.stringify({
    test: Buffer.alloc(32, 6).toString("base64"),
  });
  process.env.APP_DATA_ENCRYPTION_ACTIVE_KEY_ID = "test";
});

afterEach(() => {
  if (originalKeyring === undefined) delete process.env.APP_DATA_ENCRYPTION_KEYRING;
  else process.env.APP_DATA_ENCRYPTION_KEYRING = originalKeyring;
  if (originalActiveKeyId === undefined) delete process.env.APP_DATA_ENCRYPTION_ACTIVE_KEY_ID;
  else process.env.APP_DATA_ENCRYPTION_ACTIVE_KEY_ID = originalActiveKeyId;
});

describe("organization invitation email indexes", () => {
  it("normalizes and context-separates invitation and membership indexes", () => {
    const email = "  Team.Member@Example.com ";
    expect(orgInviteEmailIndexCandidates(email)).toEqual(
      orgInviteEmailIndexCandidates("team.member@example.com"),
    );
    expect(orgMemberInviteEmailIndexCandidates(email)).toEqual(
      orgMemberInviteEmailIndexCandidates("team.member@example.com"),
    );
    expect(orgInviteEmailIndexCandidates(email)[0])
      .not.toBe(orgMemberInviteEmailIndexCandidates(email)[0]);
  });

  it("builds indexed queries with legacy plaintext matching", () => {
    expect(orgInviteEmailLookupCondition("team.member@example.com")).toBeDefined();
    expect(orgMemberInviteEmailLookupCondition("team.member@example.com")).toBeDefined();
  });
});

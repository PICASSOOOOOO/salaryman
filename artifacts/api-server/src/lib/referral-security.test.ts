import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  hashReferralToken,
  referralEmailIndexCandidates,
  referralPhoneIndexCandidates,
} from "./referral-security";

const originalKeyring = process.env.APP_DATA_ENCRYPTION_KEYRING;
const originalActiveKeyId = process.env.APP_DATA_ENCRYPTION_ACTIVE_KEY_ID;

describe("referral data protection", () => {
  beforeEach(() => {
    process.env.APP_DATA_ENCRYPTION_KEYRING = JSON.stringify({
      old: Buffer.alloc(32, 21).toString("base64"),
      current: Buffer.alloc(32, 22).toString("base64"),
    });
    process.env.APP_DATA_ENCRYPTION_ACTIVE_KEY_ID = "current";
  });

  afterEach(() => {
    if (originalKeyring === undefined) delete process.env.APP_DATA_ENCRYPTION_KEYRING;
    else process.env.APP_DATA_ENCRYPTION_KEYRING = originalKeyring;

    if (originalActiveKeyId === undefined) delete process.env.APP_DATA_ENCRYPTION_ACTIVE_KEY_ID;
    else process.env.APP_DATA_ENCRYPTION_ACTIVE_KEY_ID = originalActiveKeyId;
  });

  it("stores referral bearer tokens as one-way SHA-256 digests", () => {
    const token = "a".repeat(64);
    const digest = hashReferralToken(token);
    expect(digest).toMatch(/^[a-f0-9]{64}$/);
    expect(digest).not.toBe(token);
    expect(hashReferralToken(token)).toBe(digest);
  });

  it("returns key-rotation candidates for normalized referral emails", () => {
    const candidates = referralEmailIndexCandidates(" Friend@Example.Test ");
    expect(candidates).toHaveLength(2);
    expect(candidates).toContain(
      referralEmailIndexCandidates("friend@example.test").find((candidate) => candidate.startsWith("current:")),
    );
  });

  it("returns stable phone candidates across formatting whitespace", () => {
    expect(referralPhoneIndexCandidates(" +14155550123 ")).toEqual(
      referralPhoneIndexCandidates("+14155550123"),
    );
  });
});

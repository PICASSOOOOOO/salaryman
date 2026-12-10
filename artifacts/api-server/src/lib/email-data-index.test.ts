import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  featureTrialEmailCandidates,
  featureTrialEmailCondition,
  subscriberEmailCondition,
  subscriberEmailIndex,
} from "./email-data-index";

const originalKeyring = process.env.APP_DATA_ENCRYPTION_KEYRING;
const originalActiveKeyId = process.env.APP_DATA_ENCRYPTION_ACTIVE_KEY_ID;

beforeEach(() => {
  process.env.APP_DATA_ENCRYPTION_KEYRING = JSON.stringify({
    test: Buffer.alloc(32, 9).toString("base64"),
  });
  process.env.APP_DATA_ENCRYPTION_ACTIVE_KEY_ID = "test";
});

afterEach(() => {
  if (originalKeyring === undefined) delete process.env.APP_DATA_ENCRYPTION_KEYRING;
  else process.env.APP_DATA_ENCRYPTION_KEYRING = originalKeyring;
  if (originalActiveKeyId === undefined) delete process.env.APP_DATA_ENCRYPTION_ACTIVE_KEY_ID;
  else process.env.APP_DATA_ENCRYPTION_ACTIVE_KEY_ID = originalActiveKeyId;
});

describe("subscription email indexes", () => {
  it("normalizes emails before building a blind index", () => {
    expect(subscriberEmailIndex("  Person@Example.com ")).toBe("person@example.com");
    expect(featureTrialEmailCandidates(" Person@Example.com ")).toEqual(
      featureTrialEmailCandidates("person@example.com"),
    );
    expect(featureTrialEmailCandidates("person@example.com")[0]).not.toContain("person@example.com");
  });

  it("builds indexed lookup conditions with a legacy plaintext compatibility branch", () => {
    expect(featureTrialEmailCondition("person@example.com")).toBeDefined();
    expect(subscriberEmailCondition("person@example.com")).toBeDefined();
  });
});

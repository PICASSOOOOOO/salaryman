import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  createAppDataBlindIndex,
  createAppDataBlindIndexCandidates,
  decryptAppData,
  encryptAppData,
  isAppDataEnvelope,
} from "./app-data-crypto";

const originalKeyring = process.env.APP_DATA_ENCRYPTION_KEYRING;
const originalActiveKeyId = process.env.APP_DATA_ENCRYPTION_ACTIVE_KEY_ID;

function key(byte: number): string {
  return Buffer.alloc(32, byte).toString("base64");
}

beforeEach(() => {
  process.env.APP_DATA_ENCRYPTION_KEYRING = JSON.stringify({ k1: key(1) });
  delete process.env.APP_DATA_ENCRYPTION_ACTIVE_KEY_ID;
});

afterEach(() => {
  if (originalKeyring === undefined) delete process.env.APP_DATA_ENCRYPTION_KEYRING;
  else process.env.APP_DATA_ENCRYPTION_KEYRING = originalKeyring;
  if (originalActiveKeyId === undefined) delete process.env.APP_DATA_ENCRYPTION_ACTIVE_KEY_ID;
  else process.env.APP_DATA_ENCRYPTION_ACTIVE_KEY_ID = originalActiveKeyId;
});

describe("application data encryption keyring", () => {
  it("encrypts with AES-256-GCM and binds ciphertext to its context", () => {
    const envelope = encryptAppData("private value", "profile:field");
    expect(envelope).toMatch(/^app:v2:k1:/);
    expect(isAppDataEnvelope(envelope)).toBe(true);
    expect(envelope).not.toContain("private value");
    expect(decryptAppData(envelope, "profile:field")).toEqual({
      plaintext: "private value",
      keyId: "k1",
      needsReEncryption: false,
    });
    expect(() => decryptAppData(envelope, "other:field")).toThrow();
    expect(() => decryptAppData(`${envelope.slice(0, -1)}x`, "profile:field")).toThrow();
  });

  it("continues reading old key versions and flags them for re-encryption", () => {
    const oldEnvelope = encryptAppData("rotate me", "test:rotation");
    process.env.APP_DATA_ENCRYPTION_KEYRING = JSON.stringify({ k1: key(1), k2: key(2) });
    process.env.APP_DATA_ENCRYPTION_ACTIVE_KEY_ID = "k2";

    expect(decryptAppData(oldEnvelope, "test:rotation")).toEqual({
      plaintext: "rotate me",
      keyId: "k1",
      needsReEncryption: true,
    });
    const rotated = encryptAppData("rotate me", "test:rotation");
    expect(rotated).toMatch(/^app:v2:k2:/);
    expect(decryptAppData(rotated, "test:rotation").needsReEncryption).toBe(false);
  });

  it("keeps exact-match indexes deterministic and supports key rotation", () => {
    const firstKeyIndex = createAppDataBlindIndex("  +1 (415) 555-0134  ", "contacts.phone.index");
    expect(createAppDataBlindIndex("  +1 (415) 555-0134  ", "contacts.phone.index"))
      .toBe(firstKeyIndex);
    expect(createAppDataBlindIndex("  +1 (415) 555-0134  ", "leads.phone.index"))
      .not.toBe(firstKeyIndex);

    process.env.APP_DATA_ENCRYPTION_KEYRING = JSON.stringify({ k1: key(1), k2: key(2) });
    process.env.APP_DATA_ENCRYPTION_ACTIVE_KEY_ID = "k2";
    const candidates = createAppDataBlindIndexCandidates(
      "  +1 (415) 555-0134  ",
      "contacts.phone.index",
    );
    expect(candidates).toContain(firstKeyIndex);
    expect(candidates).toContain(
      createAppDataBlindIndex("  +1 (415) 555-0134  ", "contacts.phone.index"),
    );
    expect(new Set(candidates).size).toBe(2);
  });

  it("accepts a single base64 key and assigns the initial key ID", () => {
    process.env.APP_DATA_ENCRYPTION_KEYRING = key(3);
    const envelope = encryptAppData("secret", "test:single-key");
    expect(envelope).toMatch(/^app:v2:k1:/);
    expect(decryptAppData(envelope, "test:single-key").plaintext).toBe("secret");
  });

  it("accepts 256-bit hexadecimal keys for secret-manager input compatibility", () => {
    process.env.APP_DATA_ENCRYPTION_KEYRING = Buffer.alloc(32, 4).toString("hex");
    const envelope = encryptAppData("secret", "test:hex-key");
    expect(decryptAppData(envelope, "test:hex-key").plaintext).toBe("secret");
  });

  it("normalizes an opaque 32-byte secret-manager value without exposing it", () => {
    process.env.APP_DATA_ENCRYPTION_KEYRING = "0123456789abcdef0123456789abcdef";
    const envelope = encryptAppData("secret", "test:opaque-key");
    expect(decryptAppData(envelope, "test:opaque-key").plaintext).toBe("secret");
  });

  it("fails closed for malformed or ambiguous keyrings", () => {
    process.env.APP_DATA_ENCRYPTION_KEYRING = JSON.stringify({ k1: "not-a-key" });
    expect(() => encryptAppData("secret", "test:malformed")).toThrow();

    process.env.APP_DATA_ENCRYPTION_KEYRING = JSON.stringify({ k1: key(1), k2: key(2) });
    expect(() => encryptAppData("secret", "test:ambiguous")).toThrow(/ACTIVE_KEY_ID/);
  });
});

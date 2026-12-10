import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  decryptChatMessage,
  decryptPabloMemory,
  decryptStoredUserText,
  decryptUserMemory,
  encryptChatMessage,
  encryptPabloMemory,
  encryptUserMemory,
} from "./user-data-text-crypto";

const originalKeyring = process.env.APP_DATA_ENCRYPTION_KEYRING;
const originalActiveKeyId = process.env.APP_DATA_ENCRYPTION_ACTIVE_KEY_ID;

beforeEach(() => {
  process.env.APP_DATA_ENCRYPTION_KEYRING = JSON.stringify({
    k1: Buffer.alloc(32, 31).toString("base64"),
  });
  delete process.env.APP_DATA_ENCRYPTION_ACTIVE_KEY_ID;
});

afterEach(() => {
  if (originalKeyring === undefined) delete process.env.APP_DATA_ENCRYPTION_KEYRING;
  else process.env.APP_DATA_ENCRYPTION_KEYRING = originalKeyring;
  if (originalActiveKeyId === undefined) delete process.env.APP_DATA_ENCRYPTION_ACTIVE_KEY_ID;
  else process.env.APP_DATA_ENCRYPTION_ACTIVE_KEY_ID = originalActiveKeyId;
});

describe("user-owned text encryption", () => {
  it("encrypts chat, user memory, and discrete Pablo memories at rest", () => {
    const chat = encryptChatMessage(12, "private chat text");
    const userMemory = encryptUserMemory("user-1", "private profile memory");
    const pabloMemory = encryptPabloMemory("user-1", "pablo-chat", "private recall note");

    expect(chat).not.toContain("private chat text");
    expect(userMemory).not.toContain("private profile memory");
    expect(pabloMemory).not.toContain("private recall note");
    expect(decryptChatMessage(12, chat)).toBe("private chat text");
    expect(decryptUserMemory("user-1", userMemory)).toBe("private profile memory");
    expect(decryptPabloMemory("user-1", "pablo-chat", pabloMemory)).toBe("private recall note");
    expect(() => decryptChatMessage(13, chat)).toThrow();
    expect(() => decryptUserMemory("user-2", userMemory)).toThrow();
    expect(() => decryptPabloMemory("user-2", "pablo-chat", pabloMemory)).toThrow();
  });

  it("keeps legacy plaintext readable for migration and rejects damaged envelopes", () => {
    expect(decryptStoredUserText("legacy note", "memory:legacy")).toEqual({
      text: "legacy note",
      needsReEncryption: true,
    });
    const encrypted = encryptUserMemory("user-1", "value");
    expect(() => decryptUserMemory("user-1", `${encrypted.slice(0, -1)}x`)).toThrow();
    expect(() => decryptStoredUserText("app:v3:unknown", "memory:legacy")).toThrow();
  });
});

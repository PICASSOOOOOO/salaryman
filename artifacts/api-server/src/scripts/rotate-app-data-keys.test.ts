import { afterEach, describe, expect, it, vi } from "vitest";
import {
  decryptAppData,
  encryptAppData,
} from "@workspace/db/app-data-crypto";
import { discoverEncryptedTables, encodeForRotation } from "./rotate-app-data-keys";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("batched app-data key rotation", () => {
  it("discovers the encrypted vault and SMS recipient columns from the schema", () => {
    const fields = discoverEncryptedTables().flatMap((table) =>
      table.fields.map((field) => `${table.name}.${field.name}:${field.kind}`),
    );

    expect(fields).toContain("vault_entries.title:text");
    expect(fields).toContain("vault_entries.tags:json");
    expect(fields).toContain("sms_campaign_recipients.phone:text");
  });

  it("re-encrypts legacy text and old-key envelopes under the active key", () => {
    const context = "rotation:test";
    vi.stubEnv("APP_DATA_ENCRYPTION_KEYRING", JSON.stringify({
      old: "a".repeat(32),
      active: "b".repeat(32),
    }));
    vi.stubEnv("APP_DATA_ENCRYPTION_ACTIVE_KEY_ID", "old");
    const oldEnvelope = encryptAppData("old encrypted text", context);
    vi.stubEnv("APP_DATA_ENCRYPTION_ACTIVE_KEY_ID", "active");

    const field = { name: "content", context, kind: "text" as const };
    const fromPlaintext = encodeForRotation("legacy plaintext", field);
    const fromOldKey = encodeForRotation(oldEnvelope, field);

    expect(fromPlaintext).toBeTruthy();
    expect(fromOldKey).toBeTruthy();
    expect(decryptAppData(fromPlaintext!, context)).toMatchObject({
      plaintext: "legacy plaintext",
      keyId: "active",
      needsReEncryption: false,
    });
    expect(decryptAppData(fromOldKey!, context)).toMatchObject({
      plaintext: "old encrypted text",
      keyId: "active",
      needsReEncryption: false,
    });
  });

  it("re-encrypts legacy JSON values without changing their JSON shape", () => {
    vi.stubEnv("APP_DATA_ENCRYPTION_KEYRING", JSON.stringify({ active: "c".repeat(32) }));
    vi.stubEnv("APP_DATA_ENCRYPTION_ACTIVE_KEY_ID", "active");
    const field = { name: "tags", context: "vault_entries.tags", kind: "json" as const };
    const envelope = encodeForRotation(["private", "labels"], field);

    expect(decryptAppData(envelope!, field.context).plaintext).toBe(
      JSON.stringify(["private", "labels"]),
    );
  });
});

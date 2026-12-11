import { decryptAppData, encryptAppData, isAppDataEnvelope } from "./app-data-crypto";

const MARKER = "__platformCredentials";
const VERSION = "v2";

type EncryptedCredentialsEnvelope = {
  [MARKER]: typeof VERSION;
  data: string;
};

export function platformAppCredentialsContext(orgId: string, appSlug: string): string {
  return `platform-connected-app:${orgId}:${appSlug}`;
}

export function encryptPlatformAppCredentials(
  credentials: Record<string, string>,
  orgId: string,
  appSlug: string,
): EncryptedCredentialsEnvelope {
  return {
    [MARKER]: VERSION,
    data: encryptAppData(JSON.stringify(credentials), platformAppCredentialsContext(orgId, appSlug)),
  };
}

export function decryptPlatformAppCredentials(
  stored: unknown,
  orgId: string,
  appSlug: string,
): { credentials: Record<string, string>; needsReEncryption: boolean } {
  if (!stored || typeof stored !== "object" || Array.isArray(stored)) {
    return { credentials: {}, needsReEncryption: false };
  }

  const record = stored as Record<string, unknown>;
  if (record[MARKER] === VERSION) {
    if (typeof record.data !== "string" || !isAppDataEnvelope(record.data)) {
      throw new Error("Platform app credentials have an invalid encrypted format");
    }
    const decrypted = decryptAppData(record.data, platformAppCredentialsContext(orgId, appSlug));
    const parsed: unknown = JSON.parse(decrypted.plaintext);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new Error("Platform app credentials have an invalid payload");
    }
    return {
      credentials: parsed as Record<string, string>,
      needsReEncryption: decrypted.needsReEncryption,
    };
  }

  const credentials: Record<string, string> = {};
  for (const [key, value] of Object.entries(record)) {
    if (typeof value === "string") credentials[key] = value;
  }
  return {
    credentials,
    needsReEncryption: Object.keys(credentials).length > 0,
  };
}

export function readPlatformAppConfigCredentials(
  config: unknown,
  orgId: string,
  appSlug: string,
): { credentials: Record<string, string>; needsReEncryption: boolean } {
  if (!config || typeof config !== "object" || Array.isArray(config)) {
    return { credentials: {}, needsReEncryption: false };
  }
  const rawCredentials = (config as Record<string, unknown>).credentials;
  return decryptPlatformAppCredentials(rawCredentials, orgId, appSlug);
}

import { createCipheriv, createDecipheriv, createHmac, hkdfSync, randomBytes } from "node:crypto";

const ENVELOPE_PREFIX = "app:v2:";
const KEY_ID_PATTERN = /^[A-Za-z0-9_-]{1,32}$/;

export class AppDataDecryptionError extends Error {
  constructor() {
    super("Stored application data could not be decrypted");
    this.name = "AppDataDecryptionError";
  }
}

type Keyring = {
  keys: Map<string, Buffer>;
  activeKeyId: string;
};

function decodeEncryptionKey(value: string): Buffer {
  const normalized = value.trim();
  let decoded: Buffer;
  if (/^[0-9a-f]{64}$/i.test(normalized)) {
    decoded = Buffer.from(normalized, "hex");
  } else if (/^[A-Za-z0-9_-]{43}$/.test(normalized)) {
    decoded = Buffer.from(normalized, "base64url");
    if (decoded.toString("base64url") !== normalized) throw new Error("Invalid keyring encoding");
  } else if (/^[A-Za-z0-9+/]{43}=$/.test(normalized)) {
    decoded = Buffer.from(normalized, "base64");
    if (decoded.toString("base64") !== normalized) throw new Error("Invalid keyring encoding");
  } else {
    const rawKey = Buffer.from(normalized, "utf8");
    if (rawKey.length < 32) {
      throw new Error("Keyring values must be 256-bit encodings or at least 32 random bytes");
    }
    decoded = Buffer.from(hkdfSync(
      "sha384",
      rawKey,
      Buffer.from("salaryman:keyring-normalization:v1"),
      Buffer.from("app-data-root-key"),
      32,
    ));
  }
  if (decoded.length !== 32) throw new Error("Keyring keys must be exactly 256 bits");
  return decoded;
}

function loadKeyring(): Keyring {
  const raw = process.env.APP_DATA_ENCRYPTION_KEYRING;
  if (!raw) throw new Error("APP_DATA_ENCRYPTION_KEYRING must be configured");

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    parsed = raw.trim();
  }
  if (typeof parsed === "string") {
    const normalized = parsed.trim();
    if (normalized.startsWith("{")) {
      try {
        parsed = JSON.parse(normalized);
      } catch {
        parsed = { k1: normalized };
      }
    } else {
      parsed = { k1: normalized };
    }
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("APP_DATA_ENCRYPTION_KEYRING must be a JSON object");
  }

  const keys = new Map<string, Buffer>();
  for (const [keyId, encodedKey] of Object.entries(parsed)) {
    if (!KEY_ID_PATTERN.test(keyId) || typeof encodedKey !== "string") {
      throw new Error("APP_DATA_ENCRYPTION_KEYRING contains an invalid key entry");
    }
    keys.set(keyId, decodeEncryptionKey(encodedKey));
  }
  if (keys.size === 0) throw new Error("APP_DATA_ENCRYPTION_KEYRING is empty");

  const configuredActiveId = process.env.APP_DATA_ENCRYPTION_ACTIVE_KEY_ID?.trim();
  const activeKeyId = configuredActiveId || (keys.size === 1 ? keys.keys().next().value : undefined);
  if (!activeKeyId || !keys.has(activeKeyId)) {
    throw new Error("Set APP_DATA_ENCRYPTION_ACTIVE_KEY_ID to a key in the configured keyring");
  }
  return { keys, activeKeyId };
}

function deriveKey(masterKey: Buffer, context: string, purpose = "encrypt"): Buffer {
  if (!context || context.length > 256) throw new Error("Invalid application encryption context");
  return Buffer.from(hkdfSync(
    "sha384",
    masterKey,
    Buffer.alloc(0),
    Buffer.from(
      purpose === "encrypt"
        ? `salaryman:app-data:v2:${context}`
        : `salaryman:app-data:${purpose}:${context}`,
      "utf8",
    ),
    32,
  ));
}

function decodeBase64Url(value: string): Buffer {
  const decoded = Buffer.from(value, "base64url");
  if (decoded.toString("base64url") !== value) throw new AppDataDecryptionError();
  return decoded;
}

export function encryptAppData(plaintext: string, context: string): string {
  const { keys, activeKeyId } = loadKeyring();
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", deriveKey(keys.get(activeKeyId)!, context), iv);
  cipher.setAAD(Buffer.from(`${ENVELOPE_PREFIX}${activeKeyId}:${context}`, "utf8"));
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  return [
    "app",
    "v2",
    activeKeyId,
    iv.toString("base64url"),
    cipher.getAuthTag().toString("base64url"),
    encrypted.toString("base64url"),
  ].join(":");
}

export function decryptAppData(
  envelope: string,
  context: string,
): { plaintext: string; keyId: string; needsReEncryption: boolean } {
  const parts = envelope.split(":");
  if (
    parts.length !== 6
    || parts[0] !== "app"
    || parts[1] !== "v2"
    || !KEY_ID_PATTERN.test(parts[2])
    || !/^[A-Za-z0-9_-]{16}$/.test(parts[3])
    || !/^[A-Za-z0-9_-]{22}$/.test(parts[4])
    || !/^[A-Za-z0-9_-]*$/.test(parts[5])
  ) {
    throw new AppDataDecryptionError();
  }

  try {
    const { keys, activeKeyId } = loadKeyring();
    const masterKey = keys.get(parts[2]);
    if (!masterKey) throw new AppDataDecryptionError();
    const iv = decodeBase64Url(parts[3]);
    const tag = decodeBase64Url(parts[4]);
    const data = decodeBase64Url(parts[5]);
    if (iv.length !== 12 || tag.length !== 16) throw new AppDataDecryptionError();

    const decipher = createDecipheriv("aes-256-gcm", deriveKey(masterKey, context), iv);
    decipher.setAAD(Buffer.from(`${ENVELOPE_PREFIX}${parts[2]}:${context}`, "utf8"));
    decipher.setAuthTag(tag);
    const plaintext = Buffer.concat([decipher.update(data), decipher.final()]).toString("utf8");
    return { plaintext, keyId: parts[2], needsReEncryption: parts[2] !== activeKeyId };
  } catch {
    throw new AppDataDecryptionError();
  }
}

export function createAppDataBlindIndex(value: string, context: string): string {
  const { keys, activeKeyId } = loadKeyring();
  const key = keys.get(activeKeyId)!;
  const indexKey = deriveKey(key, context, "blind-index:v1");
  const digest = createHmac("sha256", indexKey).update(value, "utf8").digest("hex");
  return `${activeKeyId}:${digest}`;
}

export function createAppDataBlindIndexCandidates(value: string, context: string): string[] {
  const { keys } = loadKeyring();
  return Array.from(keys, ([keyId, key]) => {
    const indexKey = deriveKey(key, context, "blind-index:v1");
    const digest = createHmac("sha256", indexKey).update(value, "utf8").digest("hex");
    return `${keyId}:${digest}`;
  });
}

export function isAppDataEnvelope(value: string): boolean {
  return value.startsWith(ENVELOPE_PREFIX);
}

export function validateAppDataKeyring(): void {
  loadKeyring();
}

export function getAppDataActiveKeyId(): string {
  return loadKeyring().activeKeyId;
}

import { createDecipheriv, createHmac } from "node:crypto";
import { decryptAppData, encryptAppData, isAppDataEnvelope } from "./app-data-crypto";

type SessionTokenField = "access_token" | "refresh_token";
type SessionProfileNameField = "first_name" | "last_name";

function decodeBase64Url(value: string): Buffer {
  const decoded = Buffer.from(value, "base64url");
  if (decoded.toString("base64url") !== value) throw new SessionTokenDecryptionError();
  return decoded;
}

export class SessionTokenDecryptionError extends Error {
  constructor() {
    super("Stored session token could not be decrypted");
    this.name = "SessionTokenDecryptionError";
  }
}

function legacySessionTokenKey(): Buffer {
  const secret = process.env.SESSION_SECRET;
  if (!secret) throw new Error("SESSION_SECRET must be set to encrypt persisted session tokens");
  return createHmac("sha256", secret).update("salaryman:oidc-session-tokens:v1").digest();
}

function sessionTokenContext(sid: string, field: SessionTokenField): string {
  return `oidc-session:${sid}:${field}`;
}

function sessionProfileNameContext(sid: string, userId: string, field: SessionProfileNameField): string {
  return `oidc-session:${sid}:user:${userId}:${field}`;
}

export function encryptSessionToken(token: string, sid: string, field: SessionTokenField): string {
  return encryptAppData(token, sessionTokenContext(sid, field));
}

export function encryptSessionProfileName(
  value: string | null | undefined,
  sid: string,
  userId: string,
  field: SessionProfileNameField,
): string | null | undefined {
  return value == null
    ? value
    : encryptAppData(value, sessionProfileNameContext(sid, userId, field));
}

export function decryptSessionProfileName(
  value: unknown,
  sid: string,
  userId: string,
  field: SessionProfileNameField,
): { name: string | null | undefined; needsEncryption: boolean } {
  if (value == null) return { name: value, needsEncryption: false };
  if (typeof value !== "string") throw new SessionTokenDecryptionError();
  if (value.startsWith("app:")) {
    if (!isAppDataEnvelope(value)) throw new SessionTokenDecryptionError();
    try {
      const result = decryptAppData(value, sessionProfileNameContext(sid, userId, field));
      return { name: result.plaintext, needsEncryption: result.needsReEncryption };
    } catch {
      throw new SessionTokenDecryptionError();
    }
  }
  return { name: value, needsEncryption: true };
}

export function decryptSessionToken(
  value: string,
  sid: string,
  field: SessionTokenField,
): { token: string; needsEncryption: boolean } {
  if (value.startsWith("app:")) {
    if (!isAppDataEnvelope(value)) throw new SessionTokenDecryptionError();
    try {
      const result = decryptAppData(value, sessionTokenContext(sid, field));
      return { token: result.plaintext, needsEncryption: result.needsReEncryption };
    } catch {
      throw new SessionTokenDecryptionError();
    }
  }

  const parts = value.split(":");
  const looksLikeVersionedEnvelope =
    parts.length === 5
    && parts[2].length >= 12 && parts[2].length <= 24
    && parts[3].length >= 18 && parts[3].length <= 26;
  if (!value.startsWith("enc:") && !looksLikeVersionedEnvelope) {
    return { token: value, needsEncryption: true };
  }
  if (
    parts.length !== 5
    || parts[0] !== "enc"
    || parts[1] !== "v1"
    || !/^[A-Za-z0-9_-]{16}$/.test(parts[2])
    || !/^[A-Za-z0-9_-]{22}$/.test(parts[3])
    || !/^[A-Za-z0-9_-]*$/.test(parts[4])
  ) {
    throw new SessionTokenDecryptionError();
  }

  try {
    const decipher = createDecipheriv("aes-256-gcm", legacySessionTokenKey(), decodeBase64Url(parts[2]));
    decipher.setAAD(Buffer.from(`salaryman-session:${sid}:${field}:v1`, "utf8"));
    decipher.setAuthTag(decodeBase64Url(parts[3]));
    const token = Buffer.concat([
      decipher.update(decodeBase64Url(parts[4])),
      decipher.final(),
    ]).toString("utf8");
    return { token, needsEncryption: true };
  } catch {
    throw new SessionTokenDecryptionError();
  }
}

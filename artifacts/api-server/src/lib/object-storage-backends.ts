import { Storage } from "@google-cloud/storage";
import {
  CopyObjectCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { Readable } from "node:stream";
import type { StoredObjectFile, StoredObjectMetadata } from "./object-storage-types";

const REPLIT_SIDECAR_ENDPOINT = "http://127.0.0.1:1106";
const ACL_METADATA_KEY = "custom:aclPolicy";
const R2_ACL_METADATA_KEY = "acl-policy";

export type ObjectStorageProvider = "replit" | "r2";
export type SignedObjectMethod = "GET" | "PUT" | "DELETE" | "HEAD";

interface R2Configuration {
  accountId: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucketName: string;
  endpoint: string;
}

let legacyClient: Storage | undefined;
let r2Client: { cacheKey: string; client: S3Client } | undefined;

function hasR2EnvVars(): boolean {
  return Boolean(
    process.env.R2_ACCOUNT_ID?.trim() &&
    process.env.R2_ACCESS_KEY_ID?.trim() &&
    process.env.R2_SECRET_ACCESS_KEY &&
    process.env.R2_BUCKET_NAME?.trim(),
  );
}

export function getObjectStorageProvider(): ObjectStorageProvider {
  const explicit = process.env.OBJECT_STORAGE_PROVIDER?.trim().toLowerCase();
  if (explicit === "r2") {
    getR2Configuration();
    return "r2";
  }
  if (explicit === "replit") {
    return "replit";
  }
  if (explicit) {
    throw new Error("OBJECT_STORAGE_PROVIDER must be either replit or r2.");
  }
  if (!process.env.PRIVATE_OBJECT_DIR?.trim() && hasR2EnvVars()) {
    return "r2";
  }
  return "replit";
}

export function getObjectStorageStatus(): {
  enabled: boolean;
  provider: "replit" | "r2" | "disabled";
} {
  const explicit = process.env.OBJECT_STORAGE_PROVIDER?.trim().toLowerCase();
  if (explicit === "r2") {
    return hasR2EnvVars()
      ? { enabled: true, provider: "r2" }
      : { enabled: false, provider: "disabled" };
  }
  if (explicit === "replit") {
    return process.env.PRIVATE_OBJECT_DIR?.trim()
      ? { enabled: true, provider: "replit" }
      : { enabled: false, provider: "disabled" };
  }
  if (process.env.PRIVATE_OBJECT_DIR?.trim()) {
    return { enabled: true, provider: "replit" };
  }
  if (hasR2EnvVars()) {
    return { enabled: true, provider: "r2" };
  }
  return { enabled: false, provider: "disabled" };
}

export function getPrivateObjectDirectory(): string {
  if (getObjectStorageProvider() === "r2") {
    const bucket = getR2Configuration().bucketName;
    const prefix = normalizePrefix(process.env.R2_PRIVATE_PREFIX || "private");
    return `${bucket}/${prefix}`;
  }
  const directory = process.env.PRIVATE_OBJECT_DIR?.trim();
  if (!directory) {
    throw new Error("PRIVATE_OBJECT_DIR is required when OBJECT_STORAGE_PROVIDER=replit.");
  }
  return directory;
}

export function getPublicObjectDirectories(): string[] {
  if (getObjectStorageProvider() === "r2") {
    const bucket = getR2Configuration().bucketName;
    const prefixes = (process.env.R2_PUBLIC_PREFIXES || "public")
      .split(",")
      .map(normalizePrefix)
      .filter(Boolean);
    if (prefixes.length === 0) throw new Error("R2_PUBLIC_PREFIXES must include a public prefix.");
    return prefixes.map((prefix) => `${bucket}/${prefix}`);
  }

  const paths = (process.env.PUBLIC_OBJECT_SEARCH_PATHS || "")
    .split(",")
    .map((path) => path.trim())
    .filter(Boolean);
  if (paths.length === 0) {
    throw new Error("PUBLIC_OBJECT_SEARCH_PATHS is required when OBJECT_STORAGE_PROVIDER=replit.");
  }
  return Array.from(new Set(paths));
}

export function getStoredObjectFile(bucketName: string, objectName: string): StoredObjectFile {
  if (getObjectStorageProvider() === "r2") {
    const config = getR2Configuration();
    if (bucketName !== config.bucketName) throw new Error("Object path targets an unexpected R2 bucket.");
    return new R2StoredObjectFile(config.bucketName, objectName);
  }
  return getLegacyStorage().bucket(bucketName).file(objectName) as unknown as StoredObjectFile;
}

export async function uploadStoredObject(
  bucketName: string,
  objectName: string,
  data: Buffer | Uint8Array | string,
  options: { contentType?: string; cacheControl?: string } = {},
): Promise<void> {
  if (getObjectStorageProvider() === "r2") {
    const config = getR2Configuration();
    if (bucketName !== config.bucketName) throw new Error("Object path targets an unexpected R2 bucket.");
    await getR2Client(config).send(new PutObjectCommand({
      Bucket: config.bucketName,
      Key: objectName,
      Body: data,
      ...(options.contentType ? { ContentType: options.contentType } : {}),
      ...(options.cacheControl ? { CacheControl: options.cacheControl } : {}),
    }));
    return;
  }

  await getLegacyStorage()
    .bucket(bucketName)
    .file(objectName)
    .save(data, { ...options, resumable: false });
}

export async function signStoredObjectURL({
  bucketName,
  objectName,
  method,
  ttlSec,
  contentType,
  contentLength,
}: {
  bucketName: string;
  objectName: string;
  method: SignedObjectMethod;
  ttlSec: number;
  contentType?: string;
  contentLength?: number;
}): Promise<string> {
  if (getObjectStorageProvider() === "r2") {
    const config = getR2Configuration();
    if (bucketName !== config.bucketName) throw new Error("Object path targets an unexpected R2 bucket.");
    const command = method === "PUT"
      ? new PutObjectCommand({
          Bucket: bucketName,
          Key: objectName,
          ...(contentType ? { ContentType: contentType } : {}),
          ...(contentLength !== undefined ? { ContentLength: contentLength } : {}),
        })
      : method === "GET"
        ? new GetObjectCommand({ Bucket: bucketName, Key: objectName })
        : method === "DELETE"
          ? new DeleteObjectCommand({ Bucket: bucketName, Key: objectName })
          : new HeadObjectCommand({ Bucket: bucketName, Key: objectName });
    return getSignedUrl(getR2Client(config), command, {
      expiresIn: ttlSec,
      ...(method === "PUT" && contentType ? { signableHeaders: new Set(["content-type"]) } : {}),
    });
  }

  const response = await fetch(`${REPLIT_SIDECAR_ENDPOINT}/object-storage/signed-object-url`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      bucket_name: bucketName,
      object_name: objectName,
      method,
      expires_at: new Date(Date.now() + ttlSec * 1000).toISOString(),
    }),
    signal: AbortSignal.timeout(30_000),
  });
  if (!response.ok) {
    throw new Error(`Failed to sign object URL (HTTP ${response.status}); check the Replit object-storage service.`);
  }
  const data = await response.json() as { signed_url?: unknown };
  if (typeof data.signed_url !== "string" || !data.signed_url) {
    throw new Error("Replit object-storage signer returned no signed URL.");
  }
  return data.signed_url;
}

class R2StoredObjectFile implements StoredObjectFile {
  readonly bucket: { readonly name: string };

  constructor(
    readonly bucketName: string,
    readonly name: string,
  ) {
    this.bucket = { name: bucketName };
  }

  async exists(): Promise<[boolean]> {
    try {
      await getR2Client(getR2Configuration()).send(new HeadObjectCommand({
        Bucket: this.bucketName,
        Key: this.name,
      }));
      return [true];
    } catch (error) {
      if (isMissingObject(error)) return [false];
      throw error;
    }
  }

  async getMetadata(): Promise<[StoredObjectMetadata]> {
    const result = await getR2Client(getR2Configuration()).send(new HeadObjectCommand({
      Bucket: this.bucketName,
      Key: this.name,
    }));
    const metadata = { ...(result.Metadata ?? {}) };
    if (metadata[R2_ACL_METADATA_KEY]) {
      metadata[ACL_METADATA_KEY] = metadata[R2_ACL_METADATA_KEY];
      delete metadata[R2_ACL_METADATA_KEY];
    }
    return [{
      contentType: result.ContentType,
      size: result.ContentLength,
      cacheControl: result.CacheControl,
      metadata,
    }];
  }

  async setMetadata(options: { metadata: Record<string, string> }): Promise<void> {
    const [current] = await this.getMetadata();
    const r2Metadata: Record<string, string> = {};
    for (const [key, value] of Object.entries({ ...(current.metadata ?? {}), ...options.metadata })) {
      if (value !== undefined) {
        r2Metadata[key === ACL_METADATA_KEY ? R2_ACL_METADATA_KEY : key] = value;
      }
    }
    await getR2Client(getR2Configuration()).send(new CopyObjectCommand({
      Bucket: this.bucketName,
      Key: this.name,
      CopySource: encodeCopySource(this.bucketName, this.name),
      MetadataDirective: "REPLACE",
      Metadata: r2Metadata,
      ...(current.contentType ? { ContentType: current.contentType } : {}),
      ...(current.cacheControl ? { CacheControl: current.cacheControl } : {}),
    }));
  }

  createReadStream(options?: { start?: number; end?: number }): Readable {
    const self = this;
    const range = options && (options.start !== undefined || options.end !== undefined)
      ? `bytes=${options.start ?? 0}-${options.end ?? ""}`
      : undefined;
    return Readable.from((async function* () {
      const result = await getR2Client(getR2Configuration()).send(new GetObjectCommand({
        Bucket: self.bucketName,
        Key: self.name,
        ...(range ? { Range: range } : {}),
      }));
      if (!result.Body) throw new Error("R2 returned an empty object body.");
      for await (const chunk of result.Body as AsyncIterable<Uint8Array>) {
        yield Buffer.from(chunk);
      }
    })());
  }

  async download(): Promise<[Buffer]> {
    const chunks: Buffer[] = [];
    for await (const chunk of this.createReadStream()) chunks.push(Buffer.from(chunk));
    return [Buffer.concat(chunks)];
  }

  async save(
    data: Buffer | Uint8Array | string,
    options: { contentType?: string; cacheControl?: string } = {},
  ): Promise<void> {
    await getR2Client(getR2Configuration()).send(new PutObjectCommand({
      Bucket: this.bucketName,
      Key: this.name,
      Body: data,
      ...(options.contentType ? { ContentType: options.contentType } : {}),
      ...(options.cacheControl ? { CacheControl: options.cacheControl } : {}),
    }));
  }

  async copy(destination: StoredObjectFile): Promise<void> {
    if (!(destination instanceof R2StoredObjectFile)) {
      throw new Error("Cannot copy an object between storage providers.");
    }
    await getR2Client(getR2Configuration()).send(new CopyObjectCommand({
      Bucket: destination.bucketName,
      Key: destination.name,
      CopySource: encodeCopySource(this.bucketName, this.name),
    }));
  }

  async delete(options?: { ignoreNotFound?: boolean }): Promise<void> {
    if (options?.ignoreNotFound) {
      const [present] = await this.exists();
      if (!present) return;
    }
    await getR2Client(getR2Configuration()).send(new DeleteObjectCommand({
      Bucket: this.bucketName,
      Key: this.name,
    }));
  }
}

function getLegacyStorage(): Storage {
  if (!legacyClient) {
    legacyClient = new Storage({
      credentials: {
        audience: "replit",
        subject_token_type: "access_token",
        token_url: `${REPLIT_SIDECAR_ENDPOINT}/token`,
        type: "external_account",
        credential_source: {
          url: `${REPLIT_SIDECAR_ENDPOINT}/credential`,
          format: { type: "json", subject_token_field_name: "access_token" },
        },
        universe_domain: "googleapis.com",
      },
      projectId: "",
    });
  }
  return legacyClient;
}

function getR2Configuration(): R2Configuration {
  const accountId = process.env.R2_ACCOUNT_ID?.trim();
  const accessKeyId = process.env.R2_ACCESS_KEY_ID?.trim();
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY;
  const bucketName = process.env.R2_BUCKET_NAME?.trim();
  const missing = [
    !accountId && "R2_ACCOUNT_ID",
    !accessKeyId && "R2_ACCESS_KEY_ID",
    !secretAccessKey && "R2_SECRET_ACCESS_KEY",
    !bucketName && "R2_BUCKET_NAME",
  ].filter(Boolean);
  if (missing.length) throw new Error(`Cloudflare R2 is selected but missing: ${missing.join(", ")}.`);
  return {
    accountId: accountId!,
    accessKeyId: accessKeyId!,
    secretAccessKey: secretAccessKey!,
    bucketName: bucketName!,
    endpoint: process.env.R2_ENDPOINT?.trim() || `https://${accountId}.r2.cloudflarestorage.com`,
  };
}

function getR2Client(config: R2Configuration): S3Client {
  const cacheKey = `${config.endpoint}\u0000${config.accessKeyId}\u0000${config.secretAccessKey}`;
  if (r2Client?.cacheKey === cacheKey) return r2Client.client;
  r2Client?.client.destroy();
  const client = new S3Client({
    endpoint: config.endpoint,
    region: "auto",
    forcePathStyle: true,
    credentials: {
      accessKeyId: config.accessKeyId,
      secretAccessKey: config.secretAccessKey,
    },
  });
  r2Client = { cacheKey, client };
  return client;
}

function normalizePrefix(prefix: string): string {
  const normalized = prefix.trim().replace(/^\/+|\/+$/g, "");
  if (!normalized) return "";
  if (normalized.split("/").some((part) => !part || part === "." || part === "..")) {
    throw new Error("Object storage prefixes cannot contain empty or traversal segments.");
  }
  return normalized;
}

function encodeCopySource(bucketName: string, objectName: string): string {
  const encodedKey = objectName.split("/").map(encodeURIComponent).join("/");
  return `/${encodeURIComponent(bucketName)}/${encodedKey}`;
}

function isMissingObject(error: unknown): boolean {
  const status = (error as { $metadata?: { httpStatusCode?: number } })?.$metadata?.httpStatusCode;
  const name = (error as { name?: string })?.name;
  return status === 404 || name === "NotFound" || name === "NoSuchKey";
}


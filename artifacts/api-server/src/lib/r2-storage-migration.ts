const GCS_ACL_METADATA_KEY = "custom:aclPolicy";
const R2_ACL_METADATA_KEY = "acl-policy";

export interface StoragePrefixMapping {
  kind: "private" | "public";
  sourceBucket: string;
  sourcePrefix: string;
  targetPrefix: string;
}

export interface SourceObjectEntry {
  bucket: string;
  key: string;
  size: number;
  contentType?: string;
  cacheControl?: string;
  metadata?: Record<string, string>;
}

export interface PlannedObjectTransfer {
  kind: "private" | "public";
  sourceBucket: string;
  sourceKey: string;
  targetKey: string;
  size: number;
  contentType?: string;
  cacheControl?: string;
  r2Metadata: Record<string, string>;
}

export interface TargetObjectHead {
  size: number;
  contentType?: string;
}

export interface MigrationSourceClient {
  listObjects(bucket: string, prefix: string): Promise<SourceObjectEntry[]>;
  downloadObject(bucket: string, key: string): Promise<Buffer>;
}

export interface MigrationTargetClient {
  headObject(key: string): Promise<TargetObjectHead | null>;
  putObject(input: {
    key: string;
    body: Buffer;
    contentType?: string;
    cacheControl?: string;
    metadata?: Record<string, string>;
  }): Promise<void>;
}

export interface StorageMigrationOptions {
  dryRun?: boolean;
  skipExisting?: boolean;
  concurrency?: number;
  verify?: boolean;
  log?: (message: string) => void;
}

export interface StorageMigrationSummary {
  dryRun: boolean;
  totalPlanned: number;
  totalBytes: number;
  copied: number;
  skipped: number;
  verified: number;
  verificationMismatches: Array<{
    targetKey: string;
    expectedSize: number;
    actualSize: number | null;
  }>;
  errors: Array<{
    sourceKey: string;
    targetKey: string;
    message: string;
  }>;
}

export function parseBucketAndPrefix(rawPath: string): { bucket: string; prefix: string } {
  const trimmed = rawPath.trim().replace(/^\/+|\/+$/g, "");
  if (!trimmed) {
    throw new Error("Storage directory path cannot be empty.");
  }
  const parts = trimmed.split("/");
  if (parts.some((part) => !part || part === "." || part === "..")) {
    throw new Error(`Invalid storage directory path: "${rawPath}".`);
  }
  const [bucket, ...rest] = parts;
  return {
    bucket,
    prefix: rest.join("/"),
  };
}

export function normalizeR2Prefix(rawPrefix: string): string {
  const trimmed = rawPrefix.trim().replace(/^\/+|\/+$/g, "");
  if (!trimmed) return "";
  if (trimmed.split("/").some((part) => !part || part === "." || part === "..")) {
    throw new Error(`Invalid R2 prefix: "${rawPrefix}".`);
  }
  return trimmed;
}

export function buildPrefixMappingsFromEnv(
  env: Record<string, string | undefined> = process.env,
): StoragePrefixMapping[] {
  const mappings: StoragePrefixMapping[] = [];

  const privateDir = env.PRIVATE_OBJECT_DIR?.trim();
  if (privateDir) {
    const parsed = parseBucketAndPrefix(privateDir);
    mappings.push({
      kind: "private",
      sourceBucket: parsed.bucket,
      sourcePrefix: parsed.prefix,
      targetPrefix: normalizeR2Prefix(env.R2_PRIVATE_PREFIX ?? "private"),
    });
  }

  const publicSearchPaths = Array.from(
    new Set(
      (env.PUBLIC_OBJECT_SEARCH_PATHS ?? "")
        .split(",")
        .map((entry) => entry.trim())
        .filter(Boolean),
    ),
  );
  const targetPublicPrefixes = (env.R2_PUBLIC_PREFIXES ?? "public")
    .split(",")
    .map(normalizeR2Prefix)
    .filter(Boolean);
  const defaultPublicPrefix = targetPublicPrefixes[0] ?? "public";

  publicSearchPaths.forEach((rawPath, index) => {
    const parsed = parseBucketAndPrefix(rawPath);
    mappings.push({
      kind: "public",
      sourceBucket: parsed.bucket,
      sourcePrefix: parsed.prefix,
      targetPrefix: targetPublicPrefixes[index] ?? defaultPublicPrefix,
    });
  });

  if (mappings.length === 0) {
    throw new Error(
      "At least one of PRIVATE_OBJECT_DIR or PUBLIC_OBJECT_SEARCH_PATHS must be set to migrate from Replit Object Storage.",
    );
  }

  return mappings;
}

export function translateMetadataForR2(
  sourceMetadata?: Record<string, string>,
): Record<string, string> {
  if (!sourceMetadata) return {};
  const result: Record<string, string> = {};
  for (const [rawKey, rawValue] of Object.entries(sourceMetadata)) {
    if (rawValue === undefined || rawValue === null) continue;
    const value = String(rawValue);
    if (rawKey === GCS_ACL_METADATA_KEY) {
      result[R2_ACL_METADATA_KEY] = value;
      continue;
    }
    const sanitizedKey = rawKey
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, "-")
      .replace(/^-+|-+$/g, "");
    if (!sanitizedKey) continue;
    result[sanitizedKey] = value;
  }
  return result;
}

export function mapSourceObjectToTargetKey(
  sourceKey: string,
  sourcePrefix: string,
  targetPrefix: string,
): string | null {
  const normalizedSourceKey = sourceKey.replace(/^\/+/, "");
  if (!normalizedSourceKey) return null;

  let relativeKey: string;
  if (sourcePrefix) {
    const prefixWithSlash = `${sourcePrefix}/`;
    if (!normalizedSourceKey.startsWith(prefixWithSlash)) {
      return null;
    }
    relativeKey = normalizedSourceKey.slice(prefixWithSlash.length);
  } else {
    relativeKey = normalizedSourceKey;
  }

  if (!relativeKey) return null;
  return targetPrefix ? `${targetPrefix}/${relativeKey}` : relativeKey;
}

export async function planStorageTransfers(
  source: MigrationSourceClient,
  mappings: StoragePrefixMapping[],
): Promise<PlannedObjectTransfer[]> {
  const planned: PlannedObjectTransfer[] = [];
  const targetKeyToSource = new Map<string, string>();

  for (const mapping of mappings) {
    const listPrefix = mapping.sourcePrefix ? `${mapping.sourcePrefix}/` : "";
    const entries = await source.listObjects(mapping.sourceBucket, listPrefix);

    for (const entry of entries) {
      if (entry.key.endsWith("/") && entry.size === 0) {
        continue;
      }
      const targetKey = mapSourceObjectToTargetKey(
        entry.key,
        mapping.sourcePrefix,
        mapping.targetPrefix,
      );
      if (!targetKey) continue;

      const sourceIdentity = `${entry.bucket}/${entry.key}`;
      const existingSource = targetKeyToSource.get(targetKey);
      if (existingSource) {
        if (existingSource === sourceIdentity) continue;
        throw new Error(
          `Target R2 key collision for "${targetKey}": both "${existingSource}" and "${sourceIdentity}" map to it.`,
        );
      }
      targetKeyToSource.set(targetKey, sourceIdentity);

      planned.push({
        kind: mapping.kind,
        sourceBucket: entry.bucket,
        sourceKey: entry.key,
        targetKey,
        size: entry.size,
        contentType: entry.contentType,
        cacheControl: entry.cacheControl,
        r2Metadata: translateMetadataForR2(entry.metadata),
      });
    }
  }

  return planned;
}

async function runWithConcurrency<T>(
  items: T[],
  concurrency: number,
  worker: (item: T) => Promise<void>,
): Promise<void> {
  const limit = Math.max(1, Math.min(16, Math.floor(concurrency)));
  let nextIndex = 0;

  async function next(): Promise<void> {
    while (nextIndex < items.length) {
      const currentIndex = nextIndex++;
      await worker(items[currentIndex]);
    }
  }

  const runners = Array.from({ length: Math.min(limit, items.length) }, () => next());
  await Promise.all(runners);
}

export async function runStorageMigration(
  source: MigrationSourceClient,
  target: MigrationTargetClient,
  mappings: StoragePrefixMapping[],
  options: StorageMigrationOptions = {},
): Promise<StorageMigrationSummary> {
  const dryRun = Boolean(options.dryRun);
  const skipExisting = options.skipExisting ?? true;
  const concurrency = options.concurrency ?? 4;
  const verify = options.verify ?? true;
  const log = options.log ?? (() => {});

  const planned = await planStorageTransfers(source, mappings);
  const totalBytes = planned.reduce((sum, item) => sum + item.size, 0);

  log(
    `[R2 Migrate] Planned ${planned.length} object(s) (${totalBytes} bytes) across ${mappings.length} prefix mapping(s).`,
  );

  if (dryRun) {
    return {
      dryRun: true,
      totalPlanned: planned.length,
      totalBytes,
      copied: 0,
      skipped: 0,
      verified: 0,
      verificationMismatches: [],
      errors: [],
    };
  }

  let copied = 0;
  let skipped = 0;
  const errors: StorageMigrationSummary["errors"] = [];

  await runWithConcurrency(planned, concurrency, async (item) => {
    try {
      if (skipExisting) {
        const existing = await target.headObject(item.targetKey);
        if (existing && existing.size === item.size) {
          skipped += 1;
          return;
        }
      }

      const body = await source.downloadObject(item.sourceBucket, item.sourceKey);
      await target.putObject({
        key: item.targetKey,
        body,
        ...(item.contentType ? { contentType: item.contentType } : {}),
        ...(item.cacheControl ? { cacheControl: item.cacheControl } : {}),
        ...(Object.keys(item.r2Metadata).length > 0 ? { metadata: item.r2Metadata } : {}),
      });
      copied += 1;
    } catch (error) {
      errors.push({
        sourceKey: item.sourceKey,
        targetKey: item.targetKey,
        message: error instanceof Error ? error.message : String(error),
      });
    }
  });

  let verified = 0;
  const verificationMismatches: StorageMigrationSummary["verificationMismatches"] = [];

  if (verify && errors.length === 0) {
    await runWithConcurrency(planned, concurrency, async (item) => {
      const head = await target.headObject(item.targetKey);
      if (!head || head.size !== item.size) {
        verificationMismatches.push({
          targetKey: item.targetKey,
          expectedSize: item.size,
          actualSize: head ? head.size : null,
        });
      } else {
        verified += 1;
      }
    });
  }

  return {
    dryRun: false,
    totalPlanned: planned.length,
    totalBytes,
    copied,
    skipped,
    verified,
    verificationMismatches,
    errors,
  };
}

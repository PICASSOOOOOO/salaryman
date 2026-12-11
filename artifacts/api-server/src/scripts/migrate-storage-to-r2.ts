import { Storage } from "@google-cloud/storage";
import {
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import {
  buildPrefixMappingsFromEnv,
  runStorageMigration,
  type MigrationSourceClient,
  type MigrationTargetClient,
  type SourceObjectEntry,
} from "../lib/r2-storage-migration";

const REPLIT_SIDECAR_ENDPOINT = "http://127.0.0.1:1106";

function parseCliArgs(argv: string[]): {
  dryRun: boolean;
  skipExisting: boolean;
  concurrency: number;
  verify: boolean;
} {
  let dryRun = false;
  let skipExisting = true;
  let concurrency = 4;
  let verify = true;

  for (const arg of argv) {
    if (arg === "--dry-run") {
      dryRun = true;
    } else if (arg === "--overwrite") {
      skipExisting = false;
    } else if (arg === "--skip-existing") {
      skipExisting = true;
    } else if (arg === "--no-verify") {
      verify = false;
    } else if (arg.startsWith("--concurrency=")) {
      const parsed = Number(arg.slice("--concurrency=".length));
      if (!Number.isInteger(parsed) || parsed < 1 || parsed > 16) {
        throw new Error("--concurrency must be an integer between 1 and 16.");
      }
      concurrency = parsed;
    } else if (arg === "--help" || arg === "-h") {
      console.log(
        [
          "Usage: scripts/migrate-storage-to-r2.sh [options]",
          "",
          "Copies objects from Replit Object Storage (PRIVATE_OBJECT_DIR / PUBLIC_OBJECT_SEARCH_PATHS)",
          "into Cloudflare R2 (R2_BUCKET_NAME with R2_PRIVATE_PREFIX / R2_PUBLIC_PREFIXES).",
          "",
          "Options:",
          "  --dry-run          List and count objects without uploading to R2",
          "  --skip-existing    Skip objects already in R2 with matching byte size (default)",
          "  --overwrite        Re-upload objects even if they already exist in R2",
          "  --concurrency=N    Parallel transfer limit 1..16 (default: 4)",
          "  --no-verify        Skip post-transfer HeadObject verification",
        ].join("\n"),
      );
      process.exit(0);
    } else {
      throw new Error(`Unknown option: ${arg}`);
    }
  }

  return { dryRun, skipExisting, concurrency, verify };
}

function createReplitSourceClient(): MigrationSourceClient {
  const storage = new Storage({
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

  return {
    async listObjects(bucketName: string, prefix: string): Promise<SourceObjectEntry[]> {
      const [files] = await storage.bucket(bucketName).getFiles({
        ...(prefix ? { prefix } : {}),
        autoPaginate: true,
      });

      return files.map((file) => {
        const rawMeta = file.metadata as {
          size?: string | number;
          contentType?: string;
          cacheControl?: string;
          metadata?: Record<string, string>;
        };
        return {
          bucket: bucketName,
          key: file.name,
          size: Number(rawMeta.size ?? 0),
          ...(rawMeta.contentType ? { contentType: rawMeta.contentType } : {}),
          ...(rawMeta.cacheControl ? { cacheControl: rawMeta.cacheControl } : {}),
          ...(rawMeta.metadata ? { metadata: rawMeta.metadata } : {}),
        };
      });
    },
    async downloadObject(bucketName: string, key: string): Promise<Buffer> {
      const [buffer] = await storage.bucket(bucketName).file(key).download();
      return buffer;
    },
  };
}

function isMissingR2Object(error: unknown): boolean {
  const status = (error as { $metadata?: { httpStatusCode?: number } })?.$metadata?.httpStatusCode;
  const name = (error as { name?: string })?.name;
  return status === 404 || name === "NotFound" || name === "NoSuchKey";
}

function createR2TargetClient(): { bucketName: string; client: MigrationTargetClient; close: () => void } {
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
  if (missing.length > 0) {
    throw new Error(`Missing required Cloudflare R2 environment variables: ${missing.join(", ")}.`);
  }

  const endpoint =
    process.env.R2_ENDPOINT?.trim() || `https://${accountId}.r2.cloudflarestorage.com`;
  const s3 = new S3Client({
    endpoint,
    region: "auto",
    forcePathStyle: true,
    credentials: {
      accessKeyId: accessKeyId!,
      secretAccessKey: secretAccessKey!,
    },
  });

  return {
    bucketName: bucketName!,
    close: () => s3.destroy(),
    client: {
      async headObject(key: string) {
        try {
          const result = await s3.send(new HeadObjectCommand({
            Bucket: bucketName!,
            Key: key,
          }));
          return {
            size: Number(result.ContentLength ?? 0),
            ...(result.ContentType ? { contentType: result.ContentType } : {}),
          };
        } catch (error) {
          if (isMissingR2Object(error)) return null;
          throw error;
        }
      },
      async putObject(input) {
        await s3.send(new PutObjectCommand({
          Bucket: bucketName!,
          Key: input.key,
          Body: input.body,
          ...(input.contentType ? { ContentType: input.contentType } : {}),
          ...(input.cacheControl ? { CacheControl: input.cacheControl } : {}),
          ...(input.metadata && Object.keys(input.metadata).length > 0
            ? { Metadata: input.metadata }
            : {}),
        }));
      },
    },
  };
}

async function main(): Promise<void> {
  const options = parseCliArgs(process.argv.slice(2));
  const mappings = buildPrefixMappingsFromEnv(process.env);

  console.log("[R2 Migrate] Prefix mappings:");
  for (const mapping of mappings) {
    console.log(
      `  - (${mapping.kind}) ${mapping.sourceBucket}/${mapping.sourcePrefix || "*"} -> R2:${mapping.targetPrefix || "*"}`,
    );
  }

  const source = createReplitSourceClient();
  let targetCleanup: (() => void) | undefined;
  let target: MigrationTargetClient;

  if (options.dryRun) {
    target = {
      async headObject() {
        return null;
      },
      async putObject() {
        throw new Error("putObject must not be called in --dry-run mode.");
      },
    };
  } else {
    const r2 = createR2TargetClient();
    target = r2.client;
    targetCleanup = r2.close;
    console.log(`[R2 Migrate] Target bucket: ${r2.bucketName}`);
  }

  try {
    const summary = await runStorageMigration(source, target, mappings, {
      ...options,
      log: (line) => console.log(line),
    });

    if (summary.dryRun) {
      console.log(
        `OK (dry-run): Found ${summary.totalPlanned} object(s) (${summary.totalBytes} bytes). No writes performed.`,
      );
      return;
    }

    console.log(
      `[R2 Migrate] Transfer complete: copied=${summary.copied} skipped=${summary.skipped} verified=${summary.verified} errors=${summary.errors.length} mismatches=${summary.verificationMismatches.length}`,
    );

    if (summary.errors.length > 0) {
      for (const err of summary.errors.slice(0, 20)) {
        console.error(`  ERROR ${err.sourceKey} -> ${err.targetKey}: ${err.message}`);
      }
      process.exitCode = 1;
      return;
    }

    if (summary.verificationMismatches.length > 0) {
      for (const mismatch of summary.verificationMismatches.slice(0, 20)) {
        console.error(
          `  MISMATCH ${mismatch.targetKey}: expected ${mismatch.expectedSize} bytes, found ${mismatch.actualSize ?? "missing"}`,
        );
      }
      process.exitCode = 1;
      return;
    }

    console.log(`OK: Verified ${summary.verified}/${summary.totalPlanned} object(s) in Cloudflare R2.`);
  } finally {
    targetCleanup?.();
  }
}

main().catch((error) => {
  console.error("[R2 Migrate] Fatal:", error instanceof Error ? error.message : String(error));
  process.exit(1);
});

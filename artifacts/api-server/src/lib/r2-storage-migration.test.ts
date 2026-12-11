import { describe, expect, it } from "vitest";
import {
  buildPrefixMappingsFromEnv,
  mapSourceObjectToTargetKey,
  runStorageMigration,
  translateMetadataForR2,
  type MigrationSourceClient,
  type MigrationTargetClient,
  type SourceObjectEntry,
} from "./r2-storage-migration";

describe("r2-storage-migration", () => {
  it("builds private and public prefix mappings from Replit and R2 env vars", () => {
    const mappings = buildPrefixMappingsFromEnv({
      PRIVATE_OBJECT_DIR: "/replit-bucket-1/.private",
      PUBLIC_OBJECT_SEARCH_PATHS: "/replit-bucket-1/public, /replit-bucket-1/shared-assets",
      R2_PRIVATE_PREFIX: "private",
      R2_PUBLIC_PREFIXES: "public,assets",
    });

    expect(mappings).toEqual([
      {
        kind: "private",
        sourceBucket: "replit-bucket-1",
        sourcePrefix: ".private",
        targetPrefix: "private",
      },
      {
        kind: "public",
        sourceBucket: "replit-bucket-1",
        sourcePrefix: "public",
        targetPrefix: "public",
      },
      {
        kind: "public",
        sourceBucket: "replit-bucket-1",
        sourcePrefix: "shared-assets",
        targetPrefix: "assets",
      },
    ]);
  });

  it("remaps source object keys into R2 private/public prefixes", () => {
    expect(
      mapSourceObjectToTargetKey(".private/uploads/abc-123", ".private", "private"),
    ).toBe("private/uploads/abc-123");
    expect(
      mapSourceObjectToTargetKey("public/images/hero.png", "public", "public"),
    ).toBe("public/images/hero.png");
    expect(
      mapSourceObjectToTargetKey("other/file.txt", ".private", "private"),
    ).toBeNull();
  });

  it("translates custom:aclPolicy to acl-policy and sanitizes other custom metadata keys", () => {
    expect(
      translateMetadataForR2({
        "custom:aclPolicy": '{"visibility":"private","owner":"u1"}',
        "Custom:Uploader_Id": "u1",
      }),
    ).toEqual({
      "acl-policy": '{"visibility":"private","owner":"u1"}',
      "custom-uploader_id": "u1",
    });
  });

  it("skips directory markers, respects dry-run, and never writes in dry-run mode", async () => {
    const sourceEntries: SourceObjectEntry[] = [
      { bucket: "replit-b", key: ".private/uploads/", size: 0 },
      { bucket: "replit-b", key: ".private/uploads/doc.pdf", size: 12, contentType: "application/pdf" },
    ];
    let putCalls = 0;
    const source: MigrationSourceClient = {
      async listObjects() {
        return sourceEntries;
      },
      async downloadObject() {
        return Buffer.from("hello-world!");
      },
    };
    const target: MigrationTargetClient = {
      async headObject() {
        return null;
      },
      async putObject() {
        putCalls += 1;
      },
    };

    const summary = await runStorageMigration(
      source,
      target,
      [{ kind: "private", sourceBucket: "replit-b", sourcePrefix: ".private", targetPrefix: "private" }],
      { dryRun: true },
    );

    expect(summary.dryRun).toBe(true);
    expect(summary.totalPlanned).toBe(1);
    expect(summary.totalBytes).toBe(12);
    expect(summary.copied).toBe(0);
    expect(putCalls).toBe(0);
  });

  it("copies missing objects, skips matching existing objects, preserves ACL metadata, and verifies sizes", async () => {
    const payloads = new Map<string, Buffer>([
      [".private/uploads/existing.bin", Buffer.from("12345")],
      [".private/uploads/new.png", Buffer.from("png-bytes")],
    ]);
    const r2Store = new Map<string, { body: Buffer; contentType?: string; metadata?: Record<string, string> }>([
      ["private/uploads/existing.bin", { body: Buffer.from("12345"), contentType: "application/octet-stream" }],
    ]);

    const source: MigrationSourceClient = {
      async listObjects() {
        return [
          {
            bucket: "replit-b",
            key: ".private/uploads/existing.bin",
            size: 5,
            contentType: "application/octet-stream",
          },
          {
            bucket: "replit-b",
            key: ".private/uploads/new.png",
            size: 9,
            contentType: "image/png",
            cacheControl: "private, max-age=3600",
            metadata: { "custom:aclPolicy": '{"visibility":"private"}' },
          },
        ];
      },
      async downloadObject(_bucket, key) {
        return payloads.get(key)!;
      },
    };

    const target: MigrationTargetClient = {
      async headObject(key) {
        const found = r2Store.get(key);
        return found ? { size: found.body.length, contentType: found.contentType } : null;
      },
      async putObject(input) {
        r2Store.set(input.key, {
          body: input.body,
          contentType: input.contentType,
          metadata: input.metadata,
        });
      },
    };

    const summary = await runStorageMigration(
      source,
      target,
      [{ kind: "private", sourceBucket: "replit-b", sourcePrefix: ".private", targetPrefix: "private" }],
      { skipExisting: true, verify: true },
    );

    expect(summary.copied).toBe(1);
    expect(summary.skipped).toBe(1);
    expect(summary.verified).toBe(2);
    expect(summary.errors).toEqual([]);
    expect(summary.verificationMismatches).toEqual([]);
    expect(r2Store.get("private/uploads/new.png")?.metadata).toEqual({
      "acl-policy": '{"visibility":"private"}',
    });
  });

  it("reports verification mismatches when target byte length does not match", async () => {
    const source: MigrationSourceClient = {
      async listObjects() {
        return [{ bucket: "replit-b", key: "public/a.txt", size: 10 }];
      },
      async downloadObject() {
        return Buffer.from("0123456789");
      },
    };
    const target: MigrationTargetClient = {
      async headObject() {
        return { size: 4 };
      },
      async putObject() {},
    };

    const summary = await runStorageMigration(
      source,
      target,
      [{ kind: "public", sourceBucket: "replit-b", sourcePrefix: "public", targetPrefix: "public" }],
      { skipExisting: false, verify: true },
    );

    expect(summary.copied).toBe(1);
    expect(summary.verified).toBe(0);
    expect(summary.verificationMismatches).toEqual([
      { targetKey: "public/a.txt", expectedSize: 10, actualSize: 4 },
    ]);
  });
});

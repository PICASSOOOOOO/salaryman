import { afterEach, describe, expect, it, vi } from "vitest";
import { Readable } from "node:stream";
import {
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import {
  getStoredObjectFile,
  getObjectStorageProvider,
  getPrivateObjectDirectory,
  getPublicObjectDirectories,
  signStoredObjectURL,
  uploadStoredObject,
} from "./object-storage-backends";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("object storage backend selection", () => {
  it("keeps Replit storage as the default fallback", () => {
    vi.stubEnv("OBJECT_STORAGE_PROVIDER", "");
    expect(getObjectStorageProvider()).toBe("replit");
  });

  it("builds isolated R2 bucket prefixes from explicit configuration", () => {
    vi.stubEnv("OBJECT_STORAGE_PROVIDER", "r2");
    vi.stubEnv("R2_ACCOUNT_ID", "account-id");
    vi.stubEnv("R2_ACCESS_KEY_ID", "access-key");
    vi.stubEnv("R2_SECRET_ACCESS_KEY", "secret-key");
    vi.stubEnv("R2_BUCKET_NAME", "salaryman-ptu-files");
    vi.stubEnv("R2_PRIVATE_PREFIX", "private/ptu");
    vi.stubEnv("R2_PUBLIC_PREFIXES", "public,public/assets");

    expect(getObjectStorageProvider()).toBe("r2");
    expect(getPrivateObjectDirectory()).toBe("salaryman-ptu-files/private/ptu");
    expect(getPublicObjectDirectories()).toEqual([
      "salaryman-ptu-files/public",
      "salaryman-ptu-files/public/assets",
    ]);
  });

  it("rejects missing R2 credentials and unsafe prefixes", () => {
    vi.stubEnv("OBJECT_STORAGE_PROVIDER", "r2");
    vi.stubEnv("R2_ACCOUNT_ID", "");
    expect(() => getObjectStorageProvider()).toThrow("R2_ACCOUNT_ID");

    vi.stubEnv("R2_ACCOUNT_ID", "account-id");
    vi.stubEnv("R2_ACCESS_KEY_ID", "access-key");
    vi.stubEnv("R2_SECRET_ACCESS_KEY", "secret-key");
    vi.stubEnv("R2_BUCKET_NAME", "salaryman-ptu-files");
    vi.stubEnv("R2_PRIVATE_PREFIX", "../private");
    expect(() => getPrivateObjectDirectory()).toThrow("traversal");
  });

  it("creates a presigned R2 upload URL without contacting the provider", async () => {
    vi.stubEnv("OBJECT_STORAGE_PROVIDER", "r2");
    vi.stubEnv("R2_ACCOUNT_ID", "account-id");
    vi.stubEnv("R2_ACCESS_KEY_ID", "access-key");
    vi.stubEnv("R2_SECRET_ACCESS_KEY", "secret-key");
    vi.stubEnv("R2_BUCKET_NAME", "salaryman-ptu-files");

    const url = await signStoredObjectURL({
      bucketName: "salaryman-ptu-files",
      objectName: "private/uploads/test-id",
      method: "PUT",
      ttlSec: 900,
    });

    expect(url).toContain("salaryman-ptu-files/private/uploads/test-id");
    expect(url).toContain("X-Amz-Signature=");
    expect(url).toContain("X-Amz-Expires=900");
  });

  it("signs R2 upload type and size constraints into the request", async () => {
    vi.stubEnv("OBJECT_STORAGE_PROVIDER", "r2");
    vi.stubEnv("R2_ACCOUNT_ID", "account-id");
    vi.stubEnv("R2_ACCESS_KEY_ID", "access-key");
    vi.stubEnv("R2_SECRET_ACCESS_KEY", "secret-key");
    vi.stubEnv("R2_BUCKET_NAME", "salaryman-ptu-files");

    const url = new URL(await signStoredObjectURL({
      bucketName: "salaryman-ptu-files",
      objectName: "private/uploads/test-id",
      method: "PUT",
      ttlSec: 900,
      contentType: "audio/mpeg",
      contentLength: 1234,
    }));
    const signedHeaders = url.searchParams.get("X-Amz-SignedHeaders") ?? "";

    expect(signedHeaders).toContain("content-type");
    expect(signedHeaders).toContain("content-length");
  });

  it("uploads, downloads, and signs R2 objects without calling the Replit sidecar", async () => {
    vi.stubEnv("OBJECT_STORAGE_PROVIDER", "r2");
    vi.stubEnv("R2_ACCOUNT_ID", "account-id");
    vi.stubEnv("R2_ACCESS_KEY_ID", "access-key");
    vi.stubEnv("R2_SECRET_ACCESS_KEY", "secret-key");
    vi.stubEnv("R2_BUCKET_NAME", "salaryman-ptu-files");
    vi.stubEnv("PRIVATE_OBJECT_DIR", "");
    vi.stubEnv("PUBLIC_OBJECT_SEARCH_PATHS", "");

    const storedBytes = Buffer.from("R2 object contents");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const send = vi.spyOn(S3Client.prototype, "send");
    send.mockImplementation(async (command: any) => {
      if (command instanceof GetObjectCommand) {
        return { Body: Readable.from([storedBytes]) } as never;
      }
      if (command instanceof HeadObjectCommand) {
        return { ContentLength: storedBytes.length, ContentType: "text/plain" } as never;
      }
      if (command instanceof PutObjectCommand) return {} as never;
      throw new Error("Unexpected S3 operation.");
    });

    await uploadStoredObject(
      "salaryman-ptu-files",
      "private/uploads/test-id",
      storedBytes,
      { contentType: "text/plain" },
    );
    const file = getStoredObjectFile("salaryman-ptu-files", "private/uploads/test-id");
    expect(await file.download()).toEqual([storedBytes]);
    expect(await file.exists()).toEqual([true]);

    const uploadUrl = await signStoredObjectURL({
      bucketName: "salaryman-ptu-files",
      objectName: "private/uploads/test-id",
      method: "PUT",
      ttlSec: 900,
    });
    const downloadUrl = await signStoredObjectURL({
      bucketName: "salaryman-ptu-files",
      objectName: "private/uploads/test-id",
      method: "GET",
      ttlSec: 300,
    });

    expect(uploadUrl).toContain("X-Amz-Signature=");
    expect(downloadUrl).toContain("X-Amz-Signature=");
    expect(downloadUrl).toContain("X-Amz-Expires=300");
    expect(send.mock.calls.map(([command]) => command.constructor.name)).toEqual([
      "PutObjectCommand",
      "GetObjectCommand",
      "HeadObjectCommand",
    ]);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

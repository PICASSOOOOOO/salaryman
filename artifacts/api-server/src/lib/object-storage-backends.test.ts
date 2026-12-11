import { afterEach, describe, expect, it, vi } from "vitest";
import {
  getObjectStorageProvider,
  getPrivateObjectDirectory,
  getPublicObjectDirectories,
  signStoredObjectURL,
} from "./object-storage-backends";

afterEach(() => {
  vi.unstubAllEnvs();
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
    vi.stubEnv("R2_BUCKET_NAME", "salaryman-ptu");
    vi.stubEnv("R2_PRIVATE_PREFIX", "private/ptu");
    vi.stubEnv("R2_PUBLIC_PREFIXES", "public,public/assets");

    expect(getObjectStorageProvider()).toBe("r2");
    expect(getPrivateObjectDirectory()).toBe("salaryman-ptu/private/ptu");
    expect(getPublicObjectDirectories()).toEqual([
      "salaryman-ptu/public",
      "salaryman-ptu/public/assets",
    ]);
  });

  it("rejects missing R2 credentials and unsafe prefixes", () => {
    vi.stubEnv("OBJECT_STORAGE_PROVIDER", "r2");
    vi.stubEnv("R2_ACCOUNT_ID", "");
    expect(() => getObjectStorageProvider()).toThrow("R2_ACCOUNT_ID");

    vi.stubEnv("R2_ACCOUNT_ID", "account-id");
    vi.stubEnv("R2_ACCESS_KEY_ID", "access-key");
    vi.stubEnv("R2_SECRET_ACCESS_KEY", "secret-key");
    vi.stubEnv("R2_BUCKET_NAME", "salaryman-ptu");
    vi.stubEnv("R2_PRIVATE_PREFIX", "../private");
    expect(() => getPrivateObjectDirectory()).toThrow("traversal");
  });

  it("creates a presigned R2 upload URL without contacting the provider", async () => {
    vi.stubEnv("OBJECT_STORAGE_PROVIDER", "r2");
    vi.stubEnv("R2_ACCOUNT_ID", "account-id");
    vi.stubEnv("R2_ACCESS_KEY_ID", "access-key");
    vi.stubEnv("R2_SECRET_ACCESS_KEY", "secret-key");
    vi.stubEnv("R2_BUCKET_NAME", "salaryman-ptu");

    const url = await signStoredObjectURL({
      bucketName: "salaryman-ptu",
      objectName: "private/uploads/test-id",
      method: "PUT",
      ttlSec: 900,
    });

    expect(url).toContain("salaryman-ptu/private/uploads/test-id");
    expect(url).toContain("X-Amz-Signature=");
    expect(url).toContain("X-Amz-Expires=900");
  });
});

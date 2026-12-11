import { randomUUID } from "node:crypto";
import { ObjectStorageService } from "../lib/objectStorage";
import { getObjectStorageProvider } from "../lib/object-storage-backends";

const storage = new ObjectStorageService();
const timeoutSignal = () => AbortSignal.timeout(15_000);

async function assertBody(response: Response, expected: Buffer): Promise<void> {
  if (!response.ok) throw new Error("R2 request did not succeed.");
  const actual = Buffer.from(await response.arrayBuffer());
  if (!actual.equals(expected)) throw new Error("R2 returned different object contents.");
}

async function main(): Promise<void> {
  if (getObjectStorageProvider() !== "r2") {
    throw new Error("Set OBJECT_STORAGE_PROVIDER=r2 before running the R2 smoke.");
  }

  const payload = Buffer.from(`salaryman-r2-smoke:${randomUUID()}`);
  const uploadedPaths: string[] = [];

  try {
    const serverUploadPath = await storage.uploadBuffer(payload, "text/plain");
    uploadedPaths.push(serverUploadPath);

    const serverFile = await storage.getObjectEntityFile(serverUploadPath);
    await assertBody(await storage.downloadObject(serverFile, 0), payload);

    const signedDownloadUrl = await storage.signDownloadURL(serverUploadPath, 60);
    await assertBody(await fetch(signedDownloadUrl, { signal: timeoutSignal() }), payload);

    const uploadId = randomUUID();
    const signedUploadUrl = await storage.getObjectEntityUploadURL(uploadId);
    const uploadResponse = await fetch(signedUploadUrl, {
      method: "PUT",
      headers: { "Content-Type": "text/plain" },
      body: payload,
      signal: timeoutSignal(),
    });
    if (!uploadResponse.ok) throw new Error("R2 signed upload did not succeed.");

    const signedUploadPath = storage.normalizeObjectEntityPath(signedUploadUrl);
    uploadedPaths.push(signedUploadPath);
    const signedUploadFile = await storage.getObjectEntityFile(signedUploadPath);
    await assertBody(await storage.downloadObject(signedUploadFile, 0), payload);

    console.log("[R2 smoke] server upload, signed upload, download, and signed download passed.");
  } finally {
    const cleanupResults = await Promise.all(
      uploadedPaths.map((objectPath) => storage.deleteObject(objectPath)),
    );
    if (cleanupResults.some((deleted) => !deleted)) {
      throw new Error("R2 smoke object cleanup did not complete.");
    }
  }
}

main().catch(() => {
  // Errors can contain presigned URLs or request metadata. Keep diagnostics
  // aggregate-only; the operator can inspect Cloudflare's request logs.
  console.error("[R2 smoke] failed; request details were suppressed.");
  process.exitCode = 1;
});

import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import { releasePublicKey, verifyReceiptSignature } from "./desktop-release-signature";

const RELEASE_ARCHIVES = {
  windows: "salaryman-office-windows-x86_64.zip",
  macos: "salaryman-office-macos-arm64.zip",
  linux: "salaryman-office-linux-x86_64.tar.gz",
} as const;
export type DesktopReleasePlatform = keyof typeof RELEASE_ARCHIVES;

const RELEASE_DIRECTORY_SEGMENTS = [
  ["dist", "releases"],
  ["..", "..", "dist", "releases"],
] as const;

// A receipt is emitted only after the native builder's Godot smoke test.
// Bind it to the archive bytes, not merely a reusable filename.
export async function verifyDesktopRelease(platform: DesktopReleasePlatform): Promise<string | null> {
  if (!Object.hasOwn(RELEASE_ARCHIVES, platform)) return null;
  const releasePlatform = platform;
  const archiveName = RELEASE_ARCHIVES[releasePlatform];

  for (const segments of RELEASE_DIRECTORY_SEGMENTS) {
    const archive = path.resolve(process.cwd(), ...segments, archiveName);
    try {
      const receipt = JSON.parse(await readFile(`${archive}.verified.json`, "utf8"));
      if (receipt.schema !== 1 || receipt.client !== "godot" || receipt.pairedSmokePassed !== true) continue;
      if (receipt.platform !== releasePlatform || !/^[a-f0-9]{64}$/.test(receipt.sha256)) continue;
      if (releasePlatform === "macos" && (receipt.developerIdSigned !== true || receipt.notarized !== true)) continue;
      // Post-quantum step 2: once a release public key is committed, the receipt must carry a
      // valid ML-DSA-65 signature, so whoever can swap the archive cannot also forge its receipt.
      const publicKey = releasePublicKey();
      if (publicKey && !verifyReceiptSignature(receipt, publicKey)) continue;
      const info = await stat(archive);
      if (info.size !== receipt.bytes) continue;
      const hash = createHash("sha256");
      for await (const chunk of createReadStream(archive)) hash.update(chunk);
      if (hash.digest("hex") === receipt.sha256) return archive;
    } catch {
      // Check the other fixed release directory, then fail closed.
    }
  }
  return null;
}

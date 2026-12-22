import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { createHash } from "node:crypto";
import { vi } from "vitest";
import { verifyDesktopRelease } from "./desktop-release-verification";

let directory: string;
const bytes = Buffer.from("native release test fixture");
const archiveNames = {
  windows: "salaryman-office-windows-x86_64.zip",
  macos: "salaryman-office-macos-arm64.zip",
  linux: "salaryman-office-linux-x86_64.tar.gz",
} as const;
const archiveFor = (platform: keyof typeof archiveNames) =>
  path.join(directory, "dist", "releases", archiveNames[platform]);

beforeEach(async () => {
  directory = await mkdtemp(path.join(tmpdir(), "desktop-release-"));
  vi.spyOn(process, "cwd").mockReturnValue(directory);
  await mkdir(path.join(directory, "dist", "releases"), { recursive: true });
});
afterEach(async () => {
  vi.restoreAllMocks();
  await rm(directory, { recursive: true, force: true });
});
async function addArchive(platform: keyof typeof archiveNames, overrides: Record<string, unknown> = {}) {
  const archive = archiveFor(platform);
  await writeFile(archive, bytes);
  await writeFile(`${archive}.verified.json`, JSON.stringify({
    schema: 1, client: "godot", platform, pairedSmokePassed: true,
    bytes: bytes.length, sha256: createHash("sha256").update(bytes).digest("hex"),
    developerIdSigned: platform === "macos", notarized: platform === "macos", ...overrides,
  }));
}
describe("desktop release verification", () => {
  it("rejects legacy archives without a receipt", async () => {
    await writeFile(archiveFor("windows"), bytes);
    expect(await verifyDesktopRelease("windows")).toBeNull();
  });
  it("accepts an exact verified archive", async () => {
    await addArchive("windows");
    expect(await verifyDesktopRelease("windows")).toBe(archiveFor("windows"));
  });
  it("rejects a replaced archive even when its size matches", async () => {
    await addArchive("windows");
    await writeFile(archiveFor("windows"), Buffer.alloc(bytes.length));
    expect(await verifyDesktopRelease("windows")).toBeNull();
  });
  it("rejects a receipt for another platform or failed smoke test", async () => {
    await addArchive("windows");
    expect(await verifyDesktopRelease("linux")).toBeNull();
    await addArchive("windows", { pairedSmokePassed: false });
    expect(await verifyDesktopRelease("windows")).toBeNull();
  });
  it("requires both Mac signing and notarization", async () => {
    await addArchive("macos", { developerIdSigned: false, notarized: false });
    expect(await verifyDesktopRelease("macos")).toBeNull();
    await addArchive("macos", { developerIdSigned: true, notarized: false });
    expect(await verifyDesktopRelease("macos")).toBeNull();
    await addArchive("macos", { developerIdSigned: true, notarized: true });
    expect(await verifyDesktopRelease("macos")).toBe(archiveFor("macos"));
  });
  it("fails closed on malformed receipts", async () => {
    const archive = archiveFor("windows");
    await writeFile(`${archive}.verified.json`, "not json");
    expect(await verifyDesktopRelease("windows")).toBeNull();
  });
  it("rejects unknown platforms before resolving a file path", async () => {
    expect(await verifyDesktopRelease("../../etc/passwd" as never)).toBeNull();
  });
});

describe("signed desktop release receipts (ML-DSA-65)", () => {
  it("requires a valid signature once a public key is configured", async () => {
    const { ml_dsa65 } = await import("@noble/post-quantum/ml-dsa.js");
    const sig = await import("./desktop-release-signature");
    const keys = ml_dsa65.keygen();
    vi.stubEnv("DESKTOP_RELEASE_PUBLIC_KEY", Buffer.from(keys.publicKey).toString("base64"));
    sig.resetReleasePublicKeyCache();
    try {
      await addArchive("windows");
      expect(await verifyDesktopRelease("windows")).toBeNull();

      const receiptPath = `${archiveFor("windows")}.verified.json`;
      const { readFile } = await import("node:fs/promises");
      const receipt = JSON.parse(await readFile(receiptPath, "utf8"));
      await writeFile(receiptPath, JSON.stringify({ ...receipt, signature: sig.signReceipt(receipt, keys.secretKey) }));
      expect(await verifyDesktopRelease("windows")).toBe(archiveFor("windows"));

      const tampered = { ...receipt, bytes: receipt.bytes + 1, signature: sig.signReceipt(receipt, keys.secretKey) };
      await writeFile(receiptPath, JSON.stringify(tampered));
      expect(await verifyDesktopRelease("windows")).toBeNull();

      const other = ml_dsa65.keygen();
      await writeFile(receiptPath, JSON.stringify({ ...receipt, signature: sig.signReceipt(receipt, other.secretKey) }));
      expect(await verifyDesktopRelease("windows")).toBeNull();
    } finally {
      vi.unstubAllEnvs();
      sig.resetReleasePublicKeyCache();
    }
  });
});

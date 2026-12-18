import { ml_dsa65 } from "@noble/post-quantum/ml-dsa.js";
import { readFileSync } from "node:fs";
import path from "node:path";

/**
 * Post-quantum plan step 2: desktop release receipts are signed with ML-DSA-65 (FIPS 204).
 *
 * The private key lives only in CI (`DESKTOP_RELEASE_SIGNING_KEY`). The public key is
 * committed at `security/desktop-release-mldsa65.pub` (base64) or set in
 * `DESKTOP_RELEASE_PUBLIC_KEY`. Once a public key is present, every receipt must carry a
 * valid `signature`; until then receipts are checked the old way (hash and size only).
 */
export const RELEASE_SIGNATURE_DOMAIN = "salaryman-desktop-release-v1\n";
const PUBLIC_KEY_FILE = path.join("security", "desktop-release-mldsa65.pub");

/** The exact bytes that are signed: a domain line, then the receipt's fields in sorted order. */
export function receiptSigningPayload(receipt: Record<string, unknown>): Uint8Array {
  const fields = Object.keys(receipt)
    .filter((key) => key !== "signature")
    .sort()
    .map((key) => [key, receipt[key]]);
  return new TextEncoder().encode(RELEASE_SIGNATURE_DOMAIN + JSON.stringify(fields));
}

export function signReceipt(receipt: Record<string, unknown>, secretKey: Uint8Array): string {
  return Buffer.from(ml_dsa65.sign(receiptSigningPayload(receipt), secretKey)).toString("base64");
}

export function verifyReceiptSignature(receipt: Record<string, unknown>, publicKey: Uint8Array): boolean {
  const signature = receipt.signature;
  if (typeof signature !== "string" || !signature) return false;
  try {
    return ml_dsa65.verify(Buffer.from(signature, "base64"), receiptSigningPayload(receipt), publicKey);
  } catch {
    return false;
  }
}

let cached: { key: Uint8Array | null } | null = null;

/** The committed release public key, or null when none is configured yet. */
export function releasePublicKey(): Uint8Array | null {
  if (cached) return cached.key;
  let encoded = process.env.DESKTOP_RELEASE_PUBLIC_KEY?.trim() || "";
  if (!encoded) {
    for (const base of [process.cwd(), path.resolve(process.cwd(), "..", "..")]) {
      try {
        encoded = readFileSync(path.join(base, PUBLIC_KEY_FILE), "utf8").trim();
        if (encoded) break;
      } catch {
        // try the next location
      }
    }
  }
  const key = encoded ? new Uint8Array(Buffer.from(encoded, "base64")) : null;
  cached = { key: key && key.length === ml_dsa65.lengths.publicKey ? key : null };
  return cached.key;
}

/** Test hook: forget the cached key so a test can set its own. */
export function resetReleasePublicKeyCache(): void {
  cached = null;
}

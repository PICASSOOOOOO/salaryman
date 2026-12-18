// Post-quantum plan step 2: sign each desktop release receipt with ML-DSA-65 in CI.
// Usage: DESKTOP_RELEASE_SIGNING_KEY=<base64 secret key> node sign-receipts.mjs <releases dir>
// The payload must match receiptSigningPayload in artifacts/api-server/src/lib/desktop-release-signature.ts.
import { ml_dsa65 } from "@noble/post-quantum/ml-dsa.js";
import { readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const DOMAIN = "salaryman-desktop-release-v1\n";
const secret = process.env.DESKTOP_RELEASE_SIGNING_KEY?.trim();
if (!secret) {
  console.error("DESKTOP_RELEASE_SIGNING_KEY is not set; refusing to publish unsigned receipts.");
  process.exit(1);
}
const secretKey = new Uint8Array(Buffer.from(secret, "base64"));
const dir = process.argv[2] || "dist/releases";
const files = (await readdir(dir)).filter((name) => name.endsWith(".verified.json"));
if (!files.length) {
  console.error(`No receipts in ${dir}.`);
  process.exit(1);
}
for (const name of files) {
  const file = path.join(dir, name);
  const receipt = JSON.parse(await readFile(file, "utf8"));
  delete receipt.signature;
  const fields = Object.keys(receipt).sort().map((key) => [key, receipt[key]]);
  const payload = new TextEncoder().encode(DOMAIN + JSON.stringify(fields));
  receipt.signature = Buffer.from(ml_dsa65.sign(payload, secretKey)).toString("base64");
  await writeFile(file, JSON.stringify(receipt, null, 2));
  console.log(`signed ${name}`);
}

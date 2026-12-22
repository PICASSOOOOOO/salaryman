// One-off, run by the owner on their own machine: makes the ML-DSA-65 release key pair.
// Writes the PUBLIC key into the repo (security/desktop-release-mldsa65.pub) and the SECRET key to a
// file you choose outside the repo. Put the secret into GitHub: Settings > Secrets > Actions >
// DESKTOP_RELEASE_SIGNING_KEY, then delete the file. Never commit it.
// Usage (from the repo root): node scripts/desktop-release/generate-key.mjs ~/desktop-release-secret.txt
import { ml_dsa65 } from "@noble/post-quantum/ml-dsa.js";
import { writeFile } from "node:fs/promises";
import path from "node:path";

const out = process.argv[2];
if (!out || path.resolve(out).startsWith(process.cwd())) {
  console.error("Give a path for the secret key OUTSIDE the repo, e.g. ~/desktop-release-secret.txt");
  process.exit(1);
}
const keys = ml_dsa65.keygen();
await writeFile("security/desktop-release-mldsa65.pub", Buffer.from(keys.publicKey).toString("base64") + "\n");
await writeFile(out, Buffer.from(keys.secretKey).toString("base64") + "\n", { mode: 0o600 });
console.log("Public key written to security/desktop-release-mldsa65.pub (commit this).");
console.log(`Secret key written to ${out}: add it as the GitHub secret DESKTOP_RELEASE_SIGNING_KEY, then delete the file.`);

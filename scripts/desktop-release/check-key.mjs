// Proves the release key pair works: the GitHub secret signs, the committed public key verifies, a changed receipt is refused.
// Prints pass or fail only, never any part of the key.
import { ml_dsa65 } from "@noble/post-quantum/ml-dsa.js";
import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import path from "node:path";

const [signer, pubFile] = process.argv.slice(2);
const dir = await mkdtemp(path.join(tmpdir(), "receipt-"));
const file = path.join(dir, "check.verified.json");
await writeFile(file, JSON.stringify({ archive: "check.zip", sha256: "0".repeat(64), size: 1 }));
execFileSync(process.execPath, [signer, dir], { stdio: "inherit" });
const pub = new Uint8Array(Buffer.from((await readFile(pubFile, "utf8")).trim(), "base64"));
const { signature, ...receipt } = JSON.parse(await readFile(file, "utf8"));
const payload = (r) => new TextEncoder().encode("salaryman-desktop-release-v1\n" + JSON.stringify(Object.keys(r).sort().map((k) => [k, r[k]])));
const sig = new Uint8Array(Buffer.from(signature, "base64"));
const good = ml_dsa65.verify(sig, payload(receipt), pub);
const bad = ml_dsa65.verify(sig, payload({ ...receipt, size: 2 }), pub);
console.log(`signed receipt accepted: ${good} | changed receipt refused: ${!bad}`);
if (!good || bad) process.exit(1);

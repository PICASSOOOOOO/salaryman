/**
 * Post-quantum TLS check (PQC plan, step 1).
 *
 * For each host this offers ONLY the hybrid group X25519MLKEM768 over TLS 1.3.
 * If the handshake succeeds, the server negotiated that group (there was no
 * other group to fall back to). A failed handshake means the host does not
 * support hybrid post-quantum key exchange on that connection.
 *
 * Needs Node built on OpenSSL 3.5+ (Node 22.14+ / 24). Run it from anywhere that
 * can reach the hosts:
 *   pnpm --filter @workspace/scripts exec tsx src/check-pq-tls.ts
 *   pnpm --filter @workspace/scripts exec tsx src/check-pq-tls.ts example.com
 * Exit code 1 if any host fails, so it can gate a deploy.
 */
import tls from "node:tls";
import { pathToFileURL } from "node:url";

export const PQ_GROUP = "X25519MLKEM768";
export const DEFAULT_HOSTS = ["salaryman.io", "salaryman-ptu.onrender.com"];

export type PqResult = {
  host: string;
  pq: boolean;
  protocol: string | null;
  error: string | null;
};

export function checkHost(host: string, timeoutMs = 10_000): Promise<PqResult> {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (result: PqResult) => {
      if (settled) return;
      settled = true;
      resolve(result);
    };
    let socket: tls.TLSSocket;
    try {
      socket = tls.connect({
        host,
        port: 443,
        servername: host,
        minVersion: "TLSv1.3",
        ecdhCurve: PQ_GROUP,
      });
    } catch (error) {
      finish({ host, pq: false, protocol: null, error: (error as Error).message });
      return;
    }
    socket.setTimeout(timeoutMs, () => {
      socket.destroy();
      finish({ host, pq: false, protocol: null, error: "timeout" });
    });
    socket.once("secureConnect", () => {
      const protocol = socket.getProtocol();
      socket.end();
      finish({ host, pq: protocol === "TLSv1.3", protocol, error: null });
    });
    socket.once("error", (error) => {
      finish({ host, pq: false, protocol: null, error: error.message });
    });
  });
}

async function main() {
  const hosts = process.argv.slice(2).length ? process.argv.slice(2) : DEFAULT_HOSTS;
  console.log(`Node ${process.version}, OpenSSL ${process.versions.openssl}`);
  const results: PqResult[] = [];
  for (const host of hosts) results.push(await checkHost(host));
  for (const r of results) {
    console.log(
      r.pq
        ? `PASS  ${r.host}  ${PQ_GROUP} over ${r.protocol}`
        : `FAIL  ${r.host}  no ${PQ_GROUP}${r.error ? ` (${r.error})` : ""}`,
    );
  }
  if (results.some((r) => !r.pq)) process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  void main();
}

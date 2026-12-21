import net from "node:net";
import tls from "node:tls";
import { getConfiguredPublicBaseUrl } from "./public-base-url";

/**
 * Post-quantum plan step 1: prove, from the running server, which connections use hybrid post-quantum key exchange.
 *
 * Each target is offered ONLY X25519MLKEM768 over TLS 1.3, so a completed handshake means that group was used. The app's
 * own connections prefer the same group (`outbound-tls.ts`), so a PASS here is what live traffic negotiates. No
 * application data is sent. A host that fails still works, over classical TLS, until its owner upgrades.
 */
export const PQ_GROUP = "X25519MLKEM768";
export type PqTarget = { label: string; host: string; port: number; postgres?: boolean };
export type PqCheck = { label: string; pq: boolean; error?: string };

/** What Postgres expects before TLS starts: length 8, then the SSLRequest code. */
const SSL_REQUEST = Buffer.from([0, 0, 0, 8, 0x04, 0xd2, 0x16, 0x2f]);

export function pqTargets(env: Record<string, string | undefined> = process.env, site = getConfiguredPublicBaseUrl()): PqTarget[] {
  const out: PqTarget[] = [];
  const add = (label: string, host: string) => out.push({ label, host, port: 443 });
  if (site?.startsWith("https://")) add("site", new URL(site).hostname);
  if (!out.some((t) => t.host === "salaryman.io")) add("salaryman.io", "salaryman.io");
  if (env.DATABASE_URL) {
    try {
      const u = new URL(env.DATABASE_URL);
      out.push({ label: "database", host: u.hostname, port: u.port ? Number(u.port) : 5432, postgres: true });
    } catch { /* an odd connection string is the database module's problem */ }
  }
  if (env.R2_ACCOUNT_ID?.trim()) add("file storage", `${env.R2_ACCOUNT_ID.trim()}.r2.cloudflarestorage.com`);
  add("openai", "api.openai.com");
  add("anthropic", "api.anthropic.com");
  add("twilio", "api.twilio.com");
  add("stripe", "api.stripe.com");
  add("elevenlabs", "api.elevenlabs.io");
  add("resend", "api.resend.com");
  return out;
}

export function checkPqTarget(t: PqTarget, timeoutMs = 10_000): Promise<PqCheck> {
  return new Promise((resolve) => {
    const raw = net.connect({ host: t.host, port: t.port });
    let done = false;
    const finish = (pq: boolean, error?: string) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      raw.destroy();
      resolve({ label: t.label, pq, ...(error ? { error } : {}) });
    };
    const timer = setTimeout(() => finish(false, "timeout"), timeoutMs);
    timer.unref();
    raw.on("error", (e) => finish(false, e.message));
    raw.on("close", () => finish(false, "closed"));
    const secure = () => {
      try {
        const s = tls.connect({
          socket: raw,
          ...(net.isIP(t.host) ? {} : { servername: t.host }),
          minVersion: "TLSv1.3",
          ecdhCurve: PQ_GROUP,
          // Only the key exchange is measured and nothing is sent, so the private database's certificate is not checked.
          rejectUnauthorized: !t.postgres,
        });
        s.once("secureConnect", () => finish(s.getProtocol() === "TLSv1.3"));
        s.on("error", (e) => finish(false, e.message));
      } catch (e) { finish(false, (e as Error).message); }
    };
    raw.once("connect", () => {
      if (!t.postgres) return secure();
      raw.once("data", (b) => (b[0] === 0x53 /* S */ ? secure() : finish(false, "database refused TLS")));
      raw.write(SSL_REQUEST);
    });
  });
}

export function pqSummary(results: PqCheck[]): string {
  const yes = results.filter((r) => r.pq).map((r) => r.label);
  const no = results.filter((r) => !r.pq).map((r) => `${r.label} (${r.error ?? "classical"})`);
  return `[PQ TLS] ${PQ_GROUP}: ${yes.length}/${results.length} | yes: ${yes.join(", ") || "none"} | no: ${no.join(", ") || "none"}`;
}

/** Runs once shortly after boot and then daily; the result is one line in the server log. */
export function startPqTlsCheck(): void {
  const run = async () => {
    try { console.log(pqSummary(await Promise.all(pqTargets().map((t) => checkPqTarget(t))))); }
    catch (e) { console.warn("[PQ TLS] check failed:", (e as Error).message); }
  };
  setTimeout(run, 45_000).unref();
  setInterval(run, 24 * 60 * 60_000).unref();
}

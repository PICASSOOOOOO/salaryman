import net, { type AddressInfo } from "node:net";
import { afterEach, describe, expect, it } from "vitest";
import { checkPqTarget, pqSummary, pqTargets } from "./pq-tls-check";

let close: (() => void) | undefined;
afterEach(() => { close?.(); close = undefined; });

async function listen(server: net.Server): Promise<number> {
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  close = () => { server.close(); };
  return (server.address() as AddressInfo).port;
}

describe("post-quantum TLS check", () => {
  it("covers the site, the database and storage, and never puts credentials in a target", () => {
    const t = pqTargets({ DATABASE_URL: "postgres://user:secret@db.internal/app", R2_ACCOUNT_ID: "acct" }, "https://example.com");
    expect(t.find((x) => x.label === "site")?.host).toBe("example.com");
    expect(t.find((x) => x.label === "database")).toMatchObject({ host: "db.internal", port: 5432, postgres: true });
    expect(JSON.stringify(t)).not.toContain("secret");
  });
  it("offers only the hybrid group, after the Postgres TLS request", async () => {
    let hello: Buffer = Buffer.alloc(0);
    const port = await listen(net.createServer((s) => {
      s.on("error", () => undefined);
      s.once("data", (first: Buffer) => {
        expect(first.readInt32BE(4)).toBe(80877103);
        s.write("S");
        s.once("data", (b: Buffer) => { hello = b; s.destroy(); });
      });
    }));
    const r = await checkPqTarget({ label: "database", host: "127.0.0.1", port, postgres: true }, 3000);
    expect(r.pq).toBe(false);
    // supported_groups extension: list of 2 bytes holding only 0x11EC (X25519MLKEM768)
    expect(hello.includes(Buffer.from([0x00, 0x0a, 0x00, 0x04, 0x00, 0x02, 0x11, 0xec]))).toBe(true);
  });
  it("reports a database without TLS and formats one log line", async () => {
    const port = await listen(net.createServer((s) => { s.on("error", () => undefined); s.once("data", () => s.write("N")); }));
    const r = await checkPqTarget({ label: "database", host: "127.0.0.1", port, postgres: true }, 3000);
    expect(r).toEqual({ label: "database", pq: false, error: "database refused TLS" });
    expect(pqSummary([r, { label: "site", pq: true }])).toBe("[PQ TLS] X25519MLKEM768: 1/2 | yes: site | no: database (database refused TLS)");
  });
});

import request from "supertest";
import { afterEach, describe, expect, it, vi } from "vitest";
import app from "../app";
import { attrOf, findAll, findFirst, parseHtml, removeAll, textOf } from "../lib/html-query";

afterEach(() => { vi.unstubAllEnvs(); });

describe("customer sites are sealed off from accounts", () => {
  it("every /sites answer is sandboxed without our origin, even an empty one", async () => {
    const r = await request(app).get("/sites/");
    const csp = r.headers["content-security-policy"];
    expect(csp).toContain("sandbox allow-scripts");
    expect(csp).not.toContain("allow-same-origin");
    expect(r.headers["cross-origin-opener-policy"]).toBeUndefined();
    expect(r.headers["access-control-allow-credentials"]).toBeUndefined();
  });
});

describe("only our own pages may call the server as the signed-in person", () => {
  it("another site, or a sealed-off page, never gets credentials", async () => {
    vi.stubEnv("NODE_ENV", "production"); vi.stubEnv("PUBLIC_BASE_URL", "https://salaryman.io");
    for (const origin of ["https://evil.example", "null", "https://salaryman.io.evil.example", "http://salaryman.io", "http://localhost:5173"]) {
      const r = await request(app).get("/api/healthz").set("Origin", origin);
      expect(r.headers["access-control-allow-credentials"], origin).toBeUndefined();
      expect(r.headers["access-control-allow-origin"], origin).toBe("*");
    }
  });
  it("our own address does", async () => {
    vi.stubEnv("PUBLIC_BASE_URL", "https://salaryman.io");
    const r = await request(app).get("/api/healthz").set("Origin", "https://salaryman.io");
    expect(r.headers["access-control-allow-credentials"]).toBe("true");
    expect(r.headers["access-control-allow-origin"]).toBe("https://salaryman.io");
  });
});

describe("the page reader", () => {
  it("reads titles, text, links and attributes, and drops what it is told to", () => {
    const page = parseHtml('<html><head><title> Hi &amp; you </title><meta property="og:title" content="OG"></head><body><nav>menu</nav><article><h1>A</h1><p>One <b>two</b></p><p class="ad">buy</p><a href="/z">Link here</a></article><ul><li>a<li>b</ul></body></html>');
    removeAll(page, "nav, .ad");
    expect(textOf(findFirst(page, "title"))).toBe("Hi & you");
    expect(attrOf(findFirst(page, 'meta[property="og:title"]'), "content")).toBe("OG");
    expect(textOf(findFirst(page, "body"))).not.toMatch(/menu|buy/);
    expect(attrOf(findFirst(page, "article a, main a"), "href")).toBe("/z");
    expect(findAll(page, "li").map(textOf)).toEqual(["a", "b"]);
    expect(textOf(findFirst(page, "h5"))).toBe("");
  });
});

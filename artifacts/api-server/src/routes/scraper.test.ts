import { beforeEach, describe, expect, it, vi } from "vitest";

const mocked = vi.hoisted(() => ({ safeFetch: vi.fn() }));
vi.mock("../lib/site-proxy", () => ({ safeFetch: mocked.safeFetch }));

import express from "express";
import request from "supertest";
import scraperRouter from "./scraper";

function buildApp() {
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    (req as any).isAuthenticated = () => true;
    next();
  });
  app.use("/api", scraperRouter);
  return app;
}

describe("scraper HTML extraction", () => {
  beforeEach(() => mocked.safeFetch.mockReset());

  it("extracts article content while removing navigation and script elements", async () => {
    mocked.safeFetch.mockResolvedValue({
      status: 200,
      headers: new Headers({ "content-type": "text/html" }),
      body: Buffer.from(`
        <html><head><title>Example report</title></head><body>
          <nav>Navigation noise</nav><script>secret()</script>
          <main><article><h1>Report heading</h1><p>Useful article text.</p>
            <a href="/details">Read more</a>
          </article></main>
          <footer>Footer noise</footer>
        </body></html>
      `),
    });

    const response = await request(buildApp())
      .post("/api/scraper/extract")
      .send({ url: "https://example.com/report" });

    expect(response.status).toBe(200);
    expect(response.body.title).toBe("Example report");
    expect(response.body.content).toContain("Useful article text.");
    expect(response.body.content).not.toContain("Navigation noise");
    expect(response.body.headings).toContain("Report heading");
    expect(response.body.links).toEqual([{ text: "Read more", href: "https://example.com/details" }]);
  });
});

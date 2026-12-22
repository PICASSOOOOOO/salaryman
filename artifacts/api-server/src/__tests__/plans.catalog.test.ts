import { describe, it, expect } from "vitest";
import express from "express";
import request from "supertest";
import plansRouter from "../routes/plans";

const app = express();
app.use(express.json());
app.use("/api", plansRouter);

describe("monthly plans", () => {
  it("serves CALLL HOME at $100 and PABLO PRIME at $200, nothing else", async () => {
    const res = await request(app).get("/api/plans/catalog");
    expect(res.status).toBe(200);
    expect(res.body.items.map((i: any) => [i.id, i.priceUsd, i.subscriptionFeature])).toEqual([
      ["membership_calll_home", 100, "phone_system"],
      ["membership_pablo_prime", 200, "claw_bot"],
    ]);
    expect(res.body.items[1].effect).toContain("all CALLL HOME benefits");
  });

  it("has no store left: no one-time checkout, and the owner overview needs the owner", async () => {
    expect((await request(app).post("/api/pledge/checkout").send({ itemId: "prop_corner_office" })).status).toBe(404);
    expect((await request(app).get("/api/pledge/catalog")).status).toBe(404);
    expect((await request(app).get("/api/platform/overview")).status).toBe(401);
  });
});

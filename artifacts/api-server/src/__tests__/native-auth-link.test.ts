import express from "express";
import request from "supertest";
import { describe, expect, it } from "vitest";
import nativeAuthRouter from "../routes/native-auth";

describe("email verification links", () => {
  it("requires a deliberate POST so email scanners do not consume sign-in links", async () => {
    const app = express();
    app.use(express.urlencoded({ extended: false }));
    app.use("/api", nativeAuthRouter);

    const response = await request(app)
      .get(`/api/auth/native/email/verify-link?token=${"a".repeat(43)}`)
      .set("Host", "salaryman.example.test")
      .set("x-forwarded-proto", "https");

    expect(response.status).toBe(200);
    expect(response.headers["cache-control"]).toBe("no-store");
    expect(response.headers["referrer-policy"]).toBe("no-referrer");
    expect(response.text).toContain('form method="post"');
    expect(response.text).toContain('name="token"');
    expect(response.text).not.toContain("http://");
  });

  it("rejects malformed link tokens without accessing account data", async () => {
    const app = express();
    app.use("/api", nativeAuthRouter);
    const response = await request(app).get("/api/auth/native/email/verify-link?token=bad");
    expect(response.status).toBe(400);
    expect(response.text).toContain("invalid or expired");
  });
});

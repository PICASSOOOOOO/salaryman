import { describe, it, expect, vi } from "vitest";

vi.mock("@workspace/db", () => ({ db: {}, feedbackTable: { createdAt: "created_at" } }));
vi.mock("../lib/plan", () => ({ isPlatformAdminEmail: () => false }));

const { parseFeedback, allowSubmission } = await import("./site-feedback");

describe("parseFeedback", () => {
  it("accepts a valid submission and strips HTML", () => {
    const r = parseFeedback({ uses: "once", rating: "4", message: " <b>love</b> it<script>x</script> ", email: "a@b.co", pageUrl: "https://salaryman.io/feedback", version: "ALPHA v25.5" });
    expect(r).toMatchObject({ ok: true, spam: false, row: { uses: "once", rating: 4, message: "love itx", email: "a@b.co", version: "ALPHA v25.5" } });
  });

  it("flags the honeypot as spam", () => {
    expect(parseFeedback({ website: "http://spam", uses: "once", message: "hi" })).toEqual({ ok: true, spam: true });
  });

  it("rejects bad input", () => {
    expect(parseFeedback({ uses: "always", message: "hi" }).ok).toBe(false);
    expect(parseFeedback({ uses: "once", message: "   " }).ok).toBe(false);
    expect(parseFeedback({ uses: "once", message: "x".repeat(2001) }).ok).toBe(false);
    expect(parseFeedback({ uses: "once", message: "hi", rating: 6 }).ok).toBe(false);
    expect(parseFeedback({ uses: "once", message: "hi", email: "nope" }).ok).toBe(false);
  });

  it("drops non-http page URLs and allows no rating", () => {
    const r = parseFeedback({ uses: "looking", message: "hi", pageUrl: "javascript:alert(1)" });
    expect(r).toMatchObject({ ok: true, spam: false, row: { pageUrl: null, rating: null } });
  });
});

describe("allowSubmission", () => {
  it("allows 5 per IP per hour", () => {
    const t = 1_000_000;
    for (let i = 0; i < 5; i++) expect(allowSubmission("9.9.9.9", t)).toBe(true);
    expect(allowSubmission("9.9.9.9", t)).toBe(false);
    expect(allowSubmission("8.8.8.8", t)).toBe(true);
    expect(allowSubmission("9.9.9.9", t + 60 * 60 * 1000 + 1)).toBe(true);
  });
});

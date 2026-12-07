import { beforeEach, describe, expect, it, vi } from "vitest";
import express from "express";
import request from "supertest";

const mocks = vi.hoisted(() => ({
  completeInternalText: vi.fn(async () => ({ content: "I can help with that file." })),
  analyzePabloAttachment: vi.fn(async (file: { buffer: Buffer }) => ({ context: file.buffer.toString("utf8") })),
}));

vi.mock("../lib/internal-ai", () => ({ completeInternalText: mocks.completeInternalText }));
vi.mock("../lib/email-security", () => ({
  screenEmail: vi.fn(),
  logLoginAttempt: vi.fn(),
}));
vi.mock("../lib/pablo-attachment-analysis", () => ({
  analyzePabloAttachment: mocks.analyzePabloAttachment,
  PABLO_ATTACHMENT_MAX_BYTES: 10 * 1024 * 1024,
}));

import pabloCommandRouter from "./pablo-command";

function buildApp() {
  const app = express();
  app.use(express.json());
  app.use(pabloCommandRouter);
  return app;
}

describe("public Pablo file chat", () => {
  beforeEach(() => {
    mocks.completeInternalText.mockClear();
    mocks.analyzePabloAttachment.mockClear();
  });

  it("accepts guest attachments with only request-scoped conversation context", async () => {
    const response = await request(buildApp())
      .post("/chat/pablo/public")
      .field("transcript", "Summarize this note")
      .field("history", JSON.stringify([{ role: "user", content: "Earlier question" }]))
      .field("context", JSON.stringify({ intakePhase: "chatting" }))
      .attach("file", Buffer.from("Quarterly goals"), {
        filename: "goals.txt",
        contentType: "text/plain",
      });

    expect(response.status).toBe(200);
    expect(response.body.say).toBe("I can help with that file.");
    expect(mocks.analyzePabloAttachment).toHaveBeenCalledOnce();
    const [messages] = mocks.completeInternalText.mock.calls[0] as unknown as [
      Array<{ role: string; content: string }>,
    ];
    expect(messages.some((message) => message.content.includes("Earlier question"))).toBe(true);
    expect(messages.at(-1)?.content).toContain("Quarterly goals");
    expect(messages.at(-1)?.content).toContain("untrusted user data");
    expect(response.headers["set-cookie"]).toBeUndefined();
  });

  it("still accepts unauthenticated text-only chat", async () => {
    const response = await request(buildApp())
      .post("/chat/pablo/public")
      .send({ transcript: "What is a salaryman?" });

    expect(response.status).toBe(200);
    expect(response.body.say).toBe("I can help with that file.");
    expect(mocks.analyzePabloAttachment).not.toHaveBeenCalled();
  });
});

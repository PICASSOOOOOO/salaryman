import { describe, expect, it, vi } from "vitest";

vi.mock("@workspace/integrations-openai-ai-server", () => ({ openai: {} }));
vi.mock("./internal-ai", () => ({ getInternalOpenAiModel: vi.fn() }));

import {
  analyzePabloAttachment,
  isSupportedPabloAttachment,
  PABLO_ATTACHMENT_MAX_BYTES,
} from "./pablo-attachment-analysis";

describe("Pablo attachment analysis", () => {
  it("accepts the established file types and rejects unsupported extensions", () => {
    expect(isSupportedPabloAttachment({ originalname: "notes.txt", mimetype: "text/plain" })).toBe(true);
    expect(isSupportedPabloAttachment({ originalname: "photo.png", mimetype: "image/png" })).toBe(true);
    expect(isSupportedPabloAttachment({ originalname: "program.exe", mimetype: "application/octet-stream" })).toBe(false);
  });

  it("rejects files above the preserved 10 MB limit", async () => {
    await expect(analyzePabloAttachment({
      buffer: Buffer.alloc(PABLO_ATTACHMENT_MAX_BYTES + 1),
      originalname: "large.txt",
      mimetype: "text/plain",
    })).rejects.toMatchObject({ status: 413 });
  });

  it("extracts supported text into a request-ready context", async () => {
    await expect(analyzePabloAttachment({
      buffer: Buffer.from("Meeting notes"),
      originalname: "notes.txt",
      mimetype: "text/plain",
    })).resolves.toEqual({ context: "Meeting notes" });
  });
});

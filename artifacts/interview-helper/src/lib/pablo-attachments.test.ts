import { describe, expect, it } from "vitest";
import {
  getPabloAttachmentError,
  getPabloAttachmentName,
  getPastedPabloFile,
  PABLO_ATTACHMENT_MAX_BYTES,
} from "./pablo-attachments";

describe("Pablo attachments", () => {
  it("accepts supported images and documents but rejects unsupported and oversized files", () => {
    expect(getPabloAttachmentError(new File(["image"], "photo.png", { type: "image/png" }))).toBeNull();
    expect(getPabloAttachmentError(new File(["text"], "notes.txt", { type: "text/plain" }))).toBeNull();
    expect(getPabloAttachmentError(new File(["binary"], "program.exe", { type: "application/octet-stream" })))
      .toContain("Use an image");

    const oversized = { name: "large.png", type: "image/png", size: PABLO_ATTACHMENT_MAX_BYTES + 1 };
    expect(getPabloAttachmentError(oversized)).toContain("10 MB or smaller");
  });

  it("gives pasted unnamed images a safe upload filename", () => {
    const image = new File(["pixels"], "", { type: "image/png" });
    expect(getPabloAttachmentName(image)).toBe("clipboard-image.png");
  });

  it("extracts image files from the clipboard file item", () => {
    const image = new File(["pixels"], "pasted.png", { type: "image/png" });
    const clipboard = {
      items: [{ kind: "file", getAsFile: () => image }],
      files: [],
    } as unknown as DataTransfer;

    expect(getPastedPabloFile(clipboard)).toBe(image);
  });
});

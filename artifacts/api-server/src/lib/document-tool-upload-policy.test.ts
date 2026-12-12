import { describe, expect, it } from "vitest";
import {
  MAX_DOCUMENT_TOOL_UPLOAD_BYTES,
  parseDocumentToolUpload,
} from "./document-tool-upload-policy";

describe("document tool upload policy", () => {
  it("accepts safe supported document metadata and normalizes MIME type", () => {
    expect(parseDocumentToolUpload({
      name: " brief.pdf ",
      size: 1024,
      contentType: "Application/PDF; charset=binary",
    })).toEqual({
      name: "brief.pdf",
      size: 1024,
      contentType: "application/pdf",
    });
  });

  it.each([
    { name: "script.js", size: 1, contentType: "application/javascript" },
    { name: "empty.pdf", size: 0, contentType: "application/pdf" },
    { name: "huge.pdf", size: MAX_DOCUMENT_TOOL_UPLOAD_BYTES + 1, contentType: "application/pdf" },
    { name: "missing-size.pdf", contentType: "application/pdf" },
  ])("rejects invalid document upload metadata", (metadata) => {
    expect(parseDocumentToolUpload(metadata)).toBeNull();
  });
});

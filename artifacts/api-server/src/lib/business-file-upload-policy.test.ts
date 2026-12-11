import { describe, expect, it } from "vitest";
import { isAllowedBusinessUploadType, normalizeBusinessUploadType } from "./business-file-upload-policy";

describe("business file upload policy", () => {
  it("normalizes MIME parameters and casing", () => {
    expect(normalizeBusinessUploadType(" Application/PDF; charset=binary ")).toBe("application/pdf");
    expect(isAllowedBusinessUploadType("Application/PDF; charset=binary")).toBe(true);
  });

  it("allows supported business media and documents", () => {
    for (const type of ["application/pdf", "text/csv", "image/png", "audio/mpeg", "video/mp4"]) {
      expect(isAllowedBusinessUploadType(type)).toBe(true);
    }
  });

  it("rejects executable, active-content, and unknown types", () => {
    for (const type of ["application/octet-stream", "application/x-msdownload", "text/html", "image/svg+xml", "application/javascript"]) {
      expect(isAllowedBusinessUploadType(type)).toBe(false);
    }
  });
});

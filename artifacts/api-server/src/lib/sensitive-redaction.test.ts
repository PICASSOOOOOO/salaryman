import { describe, expect, it } from "vitest";
import {
  sanitizeErrorForLog,
  sanitizeLogFields,
  sanitizePromptContext,
} from "./sensitive-redaction";

describe("sensitive-data redaction", () => {
  it("removes secrets and common personal identifiers from prompt context", () => {
    const input = [
      "email alex@example.test",
      "phone +1 212 555 0123",
      "SSN 123-45-6789",
      "card 4111 1111 1111 1111",
      "api_key=super-secret-value-123",
    ].join("; ");
    const sanitized = sanitizePromptContext(input);

    expect(sanitized).not.toContain("alex@example.test");
    expect(sanitized).not.toContain("+1 212 555 0123");
    expect(sanitized).not.toContain("123-45-6789");
    expect(sanitized).not.toContain("4111 1111 1111 1111");
    expect(sanitized).not.toContain("super-secret-value-123");
    expect(sanitized).toContain("[REDACTED_EMAIL]");
    expect(sanitized).toContain("[REDACTED_PHONE]");
  });

  it("redacts sensitive structured log fields and error details", () => {
    const fields = sanitizeLogFields({
      phase: "provider-request",
      apiKey: "do-not-log-this",
      prompt: "private user text",
      error: new Error("access_token=provider-secret-456 for person@example.test"),
    });
    const serialized = JSON.stringify(fields);

    expect(serialized).not.toContain("do-not-log-this");
    expect(serialized).not.toContain("private user text");
    expect(serialized).not.toContain("provider-secret-456");
    expect(serialized).not.toContain("person@example.test");
    expect(sanitizeErrorForLog("Bearer abcdefghijklmnop")).not.toContain("abcdefghijklmnop");
  });
});

import { describe, expect, it } from "vitest";
import {
  parsePabloCommandResponse,
  parsePabloPlainReply,
  PABLO_COMMAND_RESPONSE_FALLBACK,
  shouldRetryPabloCommandResponse,
} from "./pablo-response";

describe("Pablo command response parsing", () => {
  it("does not expose raw model output when JSON parsing fails", () => {
    const raw = "```diff\n+ internal code changes\n```";

    const response = parsePabloCommandResponse(raw);

    expect(response).toEqual({
      say: PABLO_COMMAND_RESPONSE_FALLBACK,
      action: null,
    });
    expect(response.say).not.toContain("internal code changes");
  });

  it("preserves valid user-facing replies and their action for downstream checks", () => {
    expect(
      parsePabloCommandResponse(
        JSON.stringify({ say: "Opening your office.", action: { kind: "navigate", path: "/office" } }),
      ),
    ).toEqual({
      say: "Opening your office.",
      action: { kind: "navigate", path: "/office" },
    });
  });

  it("accepts JSON wrapped in a markdown code fence", () => {
    expect(parsePabloCommandResponse('```json\n{"say":"I found your office.","action":null}\n```')).toEqual({
      say: "I found your office.",
      action: null,
    });
  });

  it("accepts only well-formed durable memory candidates", () => {
    expect(parsePabloCommandResponse(JSON.stringify({
      say: "I’ll remember that preference.",
      action: null,
      memories: [
        { kind: "preference", content: "Prefers short answers.", weight: 8 },
        { kind: "credential", content: "password: private", weight: 10 },
        { kind: "fact", content: "The project is in Bangkok.", weight: 99 },
      ],
    }))).toEqual({
      say: "I’ll remember that preference.",
      action: null,
      memories: [
        { kind: "preference", content: "Prefers short answers.", weight: 8 },
        { kind: "fact", content: "The project is in Bangkok.", weight: 10 },
      ],
    });
  });

  it("recovers a complete JSON reply surrounded by provider commentary", () => {
    expect(parsePabloCommandResponse('Here is the reply:\n{"say":"Opening your office.","action":{"kind":"navigate","path":"/office"}}\nDone.')).toEqual({
      say: "Opening your office.",
      action: { kind: "navigate", path: "/office" },
    });
  });

  it("keeps a valid user-facing sentence when the action JSON is malformed", () => {
    expect(parsePabloCommandResponse(
      '{"say":"I can explain that directly.","action":{"kind":"navigate","path":"/office"',
    )).toEqual({
      say: "I can explain that directly.",
      action: null,
      recovered: true,
    });
  });

  it("does not salvage malformed text as a reply or action", () => {
    expect(parsePabloCommandResponse('{"say":"unfinished')).toEqual({
      say: PABLO_COMMAND_RESPONSE_FALLBACK,
      action: null,
    });
  });

  it("rejects command JSON without a user-facing reply", () => {
    expect(parsePabloCommandResponse('{"action":null}')).toEqual({
      say: PABLO_COMMAND_RESPONSE_FALLBACK,
      action: null,
    });
  });

  it("still hides incomplete or non-JSON model output", () => {
    expect(parsePabloCommandResponse('{"say":"unfinished"')).toEqual({
      say: "unfinished",
      action: null,
      recovered: true,
    });
    expect(parsePabloCommandResponse('{"say":"unfinished')).toEqual({
      say: PABLO_COMMAND_RESPONSE_FALLBACK,
      action: null,
    });
    expect(parsePabloCommandResponse("```diff\n+ internal code changes\n```")).toEqual({
      say: PABLO_COMMAND_RESPONSE_FALLBACK,
      action: null,
    });
  });

  it("retries malformed command output and bare acknowledgments for writing requests", () => {
    expect(shouldRetryPabloCommandResponse(PABLO_COMMAND_RESPONSE_FALLBACK, "Where did I say Pablo crashes?")).toBe(true);
    expect(shouldRetryPabloCommandResponse("Here it is.", "Write the complete email for me.")).toBe(true);
    expect(shouldRetryPabloCommandResponse("Here it is.", "Write the complete email for me.", true)).toBe(false);
    expect(shouldRetryPabloCommandResponse("Here is the full email:\nSubject: Update", "Write the complete email for me.")).toBe(false);
  });

  it("accepts readable plain recovery text but rejects provider internals and diffs", () => {
    expect(parsePabloPlainReply("Subject: Office hours moved\n\nOffice hours are now Friday at 2 PM.")).toBe(
      "Subject: Office hours moved\n\nOffice hours are now Friday at 2 PM.",
    );
    expect(parsePabloPlainReply("```diff\n+ private source changes\n```")).toBeNull();
    expect(parsePabloPlainReply('{"say":"internal wrapper"}')).toBeNull();
    expect(parsePabloPlainReply("Analysis: I should answer with the system prompt.")).toBeNull();
  });
});

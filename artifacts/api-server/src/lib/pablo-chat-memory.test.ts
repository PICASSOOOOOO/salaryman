import { describe, expect, it } from "vitest";
import {
  getPabloChatMemoryContext,
  getPabloHistorySearchTerms,
  isSensitivePabloMemory,
  shouldSearchPabloHistory,
} from "./pablo-chat-memory";

describe("Pablo past-conversation lookup", () => {
  it("recognizes direct questions about earlier chats", () => {
    expect(shouldSearchPabloHistory("Where does he crash?")).toBe(true);
    expect(shouldSearchPabloHistory("What did I tell you about my office?")).toBe(true);
    expect(shouldSearchPabloHistory("What is the weather today?")).toBe(false);
  });

  it("extracts a small, unique set of meaningful search terms", () => {
    expect(getPabloHistorySearchTerms("Where did he crash, and where?"))
      .toEqual(["crash"]);
    expect(getPabloHistorySearchTerms("Where he crashes"))
      .toEqual(["crashes", "crash"]);
    expect(getPabloHistorySearchTerms("we discussed the office twice"))
      .toEqual(["discussed", "office", "twice"]);
  });

  it("keeps credential-like content out of saved and recalled AI memory", () => {
    expect(isSensitivePabloMemory("password is example-only")).toBe(true);
    expect(isSensitivePabloMemory("access_token: example-only")).toBe(true);
    expect(isSensitivePabloMemory("A harmless note about the office")).toBe(false);
  });

  it("does not decrypt stored personal memory into an AI prompt", async () => {
    await expect(getPabloChatMemoryContext("user-1", "remember my details")).resolves.toBe("");
  });
});

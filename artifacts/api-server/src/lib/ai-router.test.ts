import { afterEach, describe, expect, it, vi } from "vitest";
import { isLiveSearchRequest, routeRequest } from "./ai-router";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("PABLO PRIME live-search routing", () => {
  it("routes explicit live web and X searches to Grok only when configured", () => {
    vi.stubEnv("XAI_API_KEY", "test-only-key");

    const web = routeRequest("Search the web for today's latest product updates.");
    const x = routeRequest("Find recent posts on X about the launch.");

    expect(web).toMatchObject({
      provider: "grok",
      model: "grok-4.7",
      agentName: "PABLO PRIME",
    });
    expect(x.provider).toBe("grok");
  });

  it("keeps normal chat and code requests on their existing providers", () => {
    vi.stubEnv("XAI_API_KEY", "test-only-key");

    expect(routeRequest("Explain this idea briefly.").provider).toBe("gpt");
    expect(routeRequest("Implement a TypeScript API endpoint.").provider).toBe("claude");
    expect(isLiveSearchRequest("What is your opinion about Twitter?")).toBe(false);
  });

  it("uses the existing router when a live-search request has no xAI key", () => {
    vi.stubEnv("XAI_API_KEY", "");

    expect(routeRequest("Search the web for current release notes.").provider).toBe("gpt");
  });
});

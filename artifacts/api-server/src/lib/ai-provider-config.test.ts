import { afterEach, describe, expect, it, vi } from "vitest";
import { resolveAnthropicClientConfig } from "@workspace/integrations-anthropic-ai/config";
import { resolveOpenAIClientConfig } from "@workspace/integrations-openai-ai-server/config";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("direct provider configuration", () => {
  it("keeps Replit's managed OpenAI integration as the default", () => {
    vi.stubEnv("AI_PROVIDER_MODE", "");
    vi.stubEnv("AI_INTEGRATIONS_OPENAI_API_KEY", "managed-key");
    vi.stubEnv("AI_INTEGRATIONS_OPENAI_BASE_URL", "https://proxy.example/v1");

    expect(resolveOpenAIClientConfig()).toEqual({
      apiKey: "managed-key",
      baseURL: "https://proxy.example/v1",
    });
  });

  it("uses the direct OpenAI key when explicitly enabled", () => {
    vi.stubEnv("AI_PROVIDER_MODE", "direct");
    vi.stubEnv("OPENAI_API_KEY", "direct-key");
    vi.stubEnv("OPENAI_BASE_URL", "");

    expect(resolveOpenAIClientConfig()).toEqual({ apiKey: "direct-key" });
  });

  it("uses the direct Anthropic key when explicitly enabled", () => {
    vi.stubEnv("AI_PROVIDER_MODE", "direct");
    vi.stubEnv("ANTHROPIC_API_KEY", "direct-key");
    vi.stubEnv("ANTHROPIC_BASE_URL", "");

    expect(resolveAnthropicClientConfig()).toEqual({ apiKey: "direct-key" });
  });

  it("fails explicitly if a selected provider key is missing", () => {
    vi.stubEnv("AI_PROVIDER_MODE", "direct");
    vi.stubEnv("OPENAI_API_KEY", "");
    vi.stubEnv("ANTHROPIC_API_KEY", "");

    expect(() => resolveOpenAIClientConfig()).toThrow("OPENAI_API_KEY must be set");
    expect(() => resolveAnthropicClientConfig()).toThrow("ANTHROPIC_API_KEY must be set");
  });
});

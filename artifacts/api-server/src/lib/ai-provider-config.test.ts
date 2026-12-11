import { afterEach, describe, expect, it, vi } from "vitest";
import {
  resolveAnthropicClientConfig,
  tryResolveAnthropicClientConfig,
} from "@workspace/integrations-anthropic-ai/config";
import {
  resolveOpenAIClientConfig,
  tryResolveOpenAIClientConfig,
} from "@workspace/integrations-openai-ai-server/config";
import { openai } from "@workspace/integrations-openai-ai-server";
import { anthropic } from "@workspace/integrations-anthropic-ai";
import { getObjectStorageStatus } from "./object-storage-backends";
import { formatStartupIntegrationsLine, logStartupIntegrations } from "./startup-integrations";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("provider configuration and off-Replit fallbacks", () => {
  it("uses Replit managed OpenAI integration when present", () => {
    vi.stubEnv("AI_PROVIDER_MODE", "");
    vi.stubEnv("AI_INTEGRATIONS_OPENAI_API_KEY", "managed-key");
    vi.stubEnv("AI_INTEGRATIONS_OPENAI_BASE_URL", "https://proxy.example/v1");
    vi.stubEnv("OPENAI_API_KEY", "direct-key");

    expect(resolveOpenAIClientConfig()).toEqual({
      apiKey: "managed-key",
      baseURL: "https://proxy.example/v1",
      source: "replit",
    });
  });

  it("falls back automatically to standard OPENAI_API_KEY and ANTHROPIC_API_KEY off Replit", () => {
    vi.stubEnv("AI_PROVIDER_MODE", "");
    vi.stubEnv("AI_INTEGRATIONS_OPENAI_API_KEY", "");
    vi.stubEnv("AI_INTEGRATIONS_OPENAI_BASE_URL", "");
    vi.stubEnv("OPENAI_API_KEY", "direct-openai-key");
    vi.stubEnv("OPENAI_BASE_URL", "");
    vi.stubEnv("AI_INTEGRATIONS_ANTHROPIC_API_KEY", "");
    vi.stubEnv("AI_INTEGRATIONS_ANTHROPIC_BASE_URL", "");
    vi.stubEnv("ANTHROPIC_API_KEY", "direct-anthropic-key");
    vi.stubEnv("ANTHROPIC_BASE_URL", "");

    expect(tryResolveOpenAIClientConfig()).toEqual({
      apiKey: "direct-openai-key",
      source: "direct",
    });
    expect(tryResolveAnthropicClientConfig()).toEqual({
      apiKey: "direct-anthropic-key",
      source: "direct",
    });
  });

  it("stays lazy without crashing on import when no AI keys are set, and fails only on use", () => {
    vi.stubEnv("AI_PROVIDER_MODE", "");
    vi.stubEnv("AI_INTEGRATIONS_OPENAI_API_KEY", "");
    vi.stubEnv("AI_INTEGRATIONS_OPENAI_BASE_URL", "");
    vi.stubEnv("OPENAI_API_KEY", "");
    vi.stubEnv("AI_INTEGRATIONS_ANTHROPIC_API_KEY", "");
    vi.stubEnv("AI_INTEGRATIONS_ANTHROPIC_BASE_URL", "");
    vi.stubEnv("ANTHROPIC_API_KEY", "");

    expect(tryResolveOpenAIClientConfig()).toBeNull();
    expect(tryResolveAnthropicClientConfig()).toBeNull();
    expect(() => (openai as unknown as Record<string, unknown>).chat).toThrow(/OPENAI_API_KEY/);
    expect(() => (anthropic as unknown as Record<string, unknown>).messages).toThrow(/ANTHROPIC_API_KEY/);
  });

  it("auto-detects R2 or reports object storage disabled without throwing", () => {
    vi.stubEnv("OBJECT_STORAGE_PROVIDER", "");
    vi.stubEnv("PRIVATE_OBJECT_DIR", "");
    vi.stubEnv("R2_ACCOUNT_ID", "");
    vi.stubEnv("R2_ACCESS_KEY_ID", "");
    vi.stubEnv("R2_SECRET_ACCESS_KEY", "");
    vi.stubEnv("R2_BUCKET_NAME", "");
    expect(getObjectStorageStatus()).toEqual({ enabled: false, provider: "disabled" });

    vi.stubEnv("R2_ACCOUNT_ID", "acct");
    vi.stubEnv("R2_ACCESS_KEY_ID", "key");
    vi.stubEnv("R2_SECRET_ACCESS_KEY", "secret");
    vi.stubEnv("R2_BUCKET_NAME", "bucket");
    expect(getObjectStorageStatus()).toEqual({ enabled: true, provider: "r2" });
  });

  it("formats a startup summary listing enabled and disabled integrations", () => {
    vi.stubEnv("AI_PROVIDER_MODE", "");
    vi.stubEnv("AI_INTEGRATIONS_OPENAI_API_KEY", "");
    vi.stubEnv("AI_INTEGRATIONS_OPENAI_BASE_URL", "");
    vi.stubEnv("OPENAI_API_KEY", "sk-test");
    vi.stubEnv("AI_INTEGRATIONS_ANTHROPIC_API_KEY", "");
    vi.stubEnv("AI_INTEGRATIONS_ANTHROPIC_BASE_URL", "");
    vi.stubEnv("ANTHROPIC_API_KEY", "");
    vi.stubEnv("XAI_API_KEY", "");
    vi.stubEnv("STRIPE_SECRET_KEY", "");

    const line = formatStartupIntegrationsLine();
    expect(line).toContain("[Startup] Integrations:");
    expect(line).toContain("openai=enabled(direct)");
    expect(line).toContain("anthropic=disabled");
    expect(line).toContain("xai=disabled");
    expect(line).toContain("stripe=disabled");
  });

  it("warns once at startup when xAI is disabled without printing secrets", () => {
    vi.stubEnv("XAI_API_KEY", "");
    const warning = vi.spyOn(console, "warn").mockImplementation(() => {});

    logStartupIntegrations();
    logStartupIntegrations();

    const xaiWarnings = warning.mock.calls.filter(([message]) =>
      String(message).includes("xAI disabled"),
    );
    expect(xaiWarnings).toHaveLength(1);
    expect(String(xaiWarnings[0][0])).toContain("XAI_API_KEY");
    expect(String(xaiWarnings[0][0])).not.toContain("secret-value");
    warning.mockRestore();
  });
});

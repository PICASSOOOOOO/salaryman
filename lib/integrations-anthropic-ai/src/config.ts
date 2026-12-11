export interface AnthropicClientConfig {
  apiKey: string;
  baseURL?: string;
  source: "replit" | "direct";
}

export function tryResolveAnthropicClientConfig(): AnthropicClientConfig | null {
  const mode = process.env.AI_PROVIDER_MODE?.trim().toLowerCase();

  if (mode === "direct") {
    const apiKey = process.env.ANTHROPIC_API_KEY?.trim();
    if (!apiKey) return null;
    const baseURL = process.env.ANTHROPIC_BASE_URL?.trim();
    return { apiKey, ...(baseURL ? { baseURL } : {}), source: "direct" };
  }

  const replitKey = process.env.AI_INTEGRATIONS_ANTHROPIC_API_KEY?.trim();
  const replitBase = process.env.AI_INTEGRATIONS_ANTHROPIC_BASE_URL?.trim();
  if (replitKey && replitBase) {
    return { apiKey: replitKey, baseURL: replitBase, source: "replit" };
  }

  const directKey = process.env.ANTHROPIC_API_KEY?.trim();
  if (directKey) {
    const directBase = process.env.ANTHROPIC_BASE_URL?.trim();
    return { apiKey: directKey, ...(directBase ? { baseURL: directBase } : {}), source: "direct" };
  }

  return null;
}

export function isAnthropicConfigured(): boolean {
  return tryResolveAnthropicClientConfig() !== null;
}

export function resolveAnthropicClientConfig(): AnthropicClientConfig {
  const resolved = tryResolveAnthropicClientConfig();
  if (resolved) return resolved;

  const direct = process.env.AI_PROVIDER_MODE?.trim().toLowerCase() === "direct";
  throw new Error(
    direct
      ? "ANTHROPIC_API_KEY must be set when AI_PROVIDER_MODE=direct."
      : "Anthropic is not configured. Set ANTHROPIC_API_KEY (or AI_INTEGRATIONS_ANTHROPIC_API_KEY and AI_INTEGRATIONS_ANTHROPIC_BASE_URL).",
  );
}

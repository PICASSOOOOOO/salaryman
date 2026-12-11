export interface OpenAIClientConfig {
  apiKey: string;
  baseURL?: string;
  source: "replit" | "direct";
}

export function tryResolveOpenAIClientConfig(): OpenAIClientConfig | null {
  const mode = process.env.AI_PROVIDER_MODE?.trim().toLowerCase();

  if (mode === "direct") {
    const apiKey = process.env.OPENAI_API_KEY?.trim();
    if (!apiKey) return null;
    const baseURL = process.env.OPENAI_BASE_URL?.trim();
    return { apiKey, ...(baseURL ? { baseURL } : {}), source: "direct" };
  }

  const replitKey = process.env.AI_INTEGRATIONS_OPENAI_API_KEY?.trim();
  const replitBase = process.env.AI_INTEGRATIONS_OPENAI_BASE_URL?.trim();
  if (replitKey && replitBase) {
    return { apiKey: replitKey, baseURL: replitBase, source: "replit" };
  }

  const directKey = process.env.OPENAI_API_KEY?.trim();
  if (directKey) {
    const directBase = process.env.OPENAI_BASE_URL?.trim();
    return { apiKey: directKey, ...(directBase ? { baseURL: directBase } : {}), source: "direct" };
  }

  return null;
}

export function isOpenAIConfigured(): boolean {
  return tryResolveOpenAIClientConfig() !== null;
}

export function resolveOpenAIClientConfig(): OpenAIClientConfig {
  const resolved = tryResolveOpenAIClientConfig();
  if (resolved) return resolved;

  const direct = process.env.AI_PROVIDER_MODE?.trim().toLowerCase() === "direct";
  throw new Error(
    direct
      ? "OPENAI_API_KEY must be set when AI_PROVIDER_MODE=direct."
      : "OpenAI is not configured. Set OPENAI_API_KEY (or AI_INTEGRATIONS_OPENAI_API_KEY and AI_INTEGRATIONS_OPENAI_BASE_URL).",
  );
}

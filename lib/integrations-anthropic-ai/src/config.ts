export interface AnthropicClientConfig {
  apiKey: string;
  baseURL?: string;
}

export function resolveAnthropicClientConfig(): AnthropicClientConfig {
  const direct = process.env.AI_PROVIDER_MODE?.trim().toLowerCase() === "direct";
  const apiKey = (direct ? process.env.ANTHROPIC_API_KEY : process.env.AI_INTEGRATIONS_ANTHROPIC_API_KEY)?.trim();
  const baseURL = (direct ? process.env.ANTHROPIC_BASE_URL : process.env.AI_INTEGRATIONS_ANTHROPIC_BASE_URL)?.trim();

  if (!apiKey) {
    throw new Error(direct
      ? "ANTHROPIC_API_KEY must be set when AI_PROVIDER_MODE=direct."
      : "AI_INTEGRATIONS_ANTHROPIC_API_KEY must be set. Did you forget to provision the Anthropic AI integration?");
  }
  if (!direct && !baseURL) {
    throw new Error("AI_INTEGRATIONS_ANTHROPIC_BASE_URL must be set. Did you forget to provision the Anthropic AI integration?");
  }

  return {
    apiKey,
    ...(baseURL ? { baseURL } : {}),
  };
}

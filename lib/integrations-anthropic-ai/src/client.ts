import Anthropic from "@anthropic-ai/sdk";
import { resolveAnthropicClientConfig, tryResolveAnthropicClientConfig } from "./config";

let cached: { cacheKey: string; client: Anthropic } | undefined;
let warnedDisabled = false;

export function getAnthropicClient(): Anthropic {
  const config = tryResolveAnthropicClientConfig();
  if (!config) {
    if (!warnedDisabled) {
      warnedDisabled = true;
      console.warn(
        "[Anthropic] Neither AI_INTEGRATIONS_ANTHROPIC_API_KEY nor ANTHROPIC_API_KEY is set — Anthropic features disabled.",
      );
    }
    resolveAnthropicClientConfig();
  }
  const active = config!;
  const cacheKey = `${active.source}\u0000${active.apiKey}\u0000${active.baseURL ?? ""}`;
  if (cached?.cacheKey === cacheKey) return cached.client;
  const client = new Anthropic({
    apiKey: active.apiKey,
    ...(active.baseURL ? { baseURL: active.baseURL } : {}),
  });
  cached = { cacheKey, client };
  return client;
}

export const anthropic: Anthropic = new Proxy({} as Anthropic, {
  get(_target, prop, receiver) {
    const client = getAnthropicClient();
    const value = Reflect.get(client, prop, receiver);
    return typeof value === "function" ? value.bind(client) : value;
  },
});

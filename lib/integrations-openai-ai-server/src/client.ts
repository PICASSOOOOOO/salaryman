import OpenAI from "openai";
import { resolveOpenAIClientConfig, tryResolveOpenAIClientConfig } from "./config";

let cached: { cacheKey: string; client: OpenAI } | undefined;
let warnedDisabled = false;

export function getOpenAIClient(): OpenAI {
  const config = tryResolveOpenAIClientConfig();
  if (!config) {
    if (!warnedDisabled) {
      warnedDisabled = true;
      console.warn(
        "[OpenAI] Neither AI_INTEGRATIONS_OPENAI_API_KEY nor OPENAI_API_KEY is set — OpenAI features disabled.",
      );
    }
    resolveOpenAIClientConfig();
  }
  const active = config!;
  const cacheKey = `${active.source}\u0000${active.apiKey}\u0000${active.baseURL ?? ""}`;
  if (cached?.cacheKey === cacheKey) return cached.client;
  const client = new OpenAI({
    apiKey: active.apiKey,
    ...(active.baseURL ? { baseURL: active.baseURL } : {}),
  });
  cached = { cacheKey, client };
  return client;
}

export const openai: OpenAI = new Proxy({} as OpenAI, {
  get(_target, prop, receiver) {
    const client = getOpenAIClient();
    const value = Reflect.get(client, prop, receiver);
    return typeof value === "function" ? value.bind(client) : value;
  },
});

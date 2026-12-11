import Anthropic from "@anthropic-ai/sdk";
import { resolveAnthropicClientConfig } from "./config";

export const anthropic = new Anthropic(resolveAnthropicClientConfig());

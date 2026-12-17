export type InternalAiProvider = "gpt" | "claude";
import { getOpenAiTextModel } from "./openai-models";
import {
  isAstraRequested,
  isAstraVerified,
  markAstraUnverified,
  markAstraVerified,
  OPENAI_ASTRA_MODEL,
} from "./openai-models";
export type InternalMessage = { role: "system" | "user" | "assistant"; content: string };
export type InternalToolDefinition = {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
};
export type InternalToolCall = {
  id: string;
  name: string;
  arguments: string;
};

/** Claude model for PABLO and internal fallbacks; override with PABLO_CLAUDE_MODEL. */
export function getPabloClaudeModel(): string {
  return process.env.PABLO_CLAUDE_MODEL?.trim() || "claude-sonnet-5-5";
}

/** PABLO answers with Claude first when PABLO_PRIMARY_PROVIDER=claude (GPT stays the backup). */
export function isPabloClaudePrimary(): boolean {
  return process.env.PABLO_PRIMARY_PROVIDER?.trim().toLowerCase() === "claude";
}

/**
 * Turn OpenAI-style chat messages (including assistant tool_calls and "tool"
 * results) into Anthropic turns: tool calls become tool_use blocks, results
 * become tool_result blocks in a user turn, and same-role turns are merged.
 */
export function toAnthropicTurns(messages: Array<any>): Array<{ role: "user" | "assistant"; content: any[] }> {
  const turns: Array<{ role: "user" | "assistant"; content: any[] }> = [];
  const push = (role: "user" | "assistant", blocks: any[]) => {
    if (!blocks.length) return;
    const last = turns[turns.length - 1];
    if (last && last.role === role) last.content.push(...blocks);
    else turns.push({ role, content: blocks });
  };
  for (const m of messages) {
    if (!m || m.role === "system") continue;
    const text = typeof m.content === "string" ? m.content : "";
    if (m.role === "tool") {
      push("user", [{ type: "tool_result", tool_use_id: String(m.tool_call_id ?? ""), content: text || "(no result)" }]);
      continue;
    }
    if (m.role === "assistant") {
      const blocks: any[] = text.trim() ? [{ type: "text", text }] : [];
      for (const call of Array.isArray(m.tool_calls) ? m.tool_calls : []) {
        if (call?.type !== "function") continue;
        let input: unknown = {};
        try { input = JSON.parse(call.function?.arguments || "{}"); } catch { input = {}; }
        blocks.push({ type: "tool_use", id: String(call.id), name: String(call.function?.name ?? ""), input });
      }
      push("assistant", blocks);
      continue;
    }
    if (text.trim()) push("user", [{ type: "text", text }]);
  }
  // Anthropic needs the conversation to start with a user turn.
  if (turns[0]?.role === "assistant") turns.unshift({ role: "user", content: [{ type: "text", text: "(continuing)" }] });
  return turns;
}

export class InternalAiUnavailableError extends Error {
  constructor(
    public readonly failures: Array<{ provider: InternalAiProvider; detail: string }>,
  ) {
    super(`Internal AI unavailable (${failures.map((f) => `${f.provider}: ${f.detail}`).join("; ")})`);
    this.name = "InternalAiUnavailableError";
  }
}

let astraProbePromise: Promise<boolean> | null = null;
let astraProbeCheckedUntil = 0;
const ASTRA_FAILED_PROBE_COOLDOWN_MS = 30_000;

function safeError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  return raw
    .replace(/(authorization\s*:\s*bearer)\s+\S+/gi, "$1 [redacted]")
    .replace(/(bearer)\s+\S+/gi, "$1 [redacted]")
    .replace(/(api[_ -]?key)\s*[:=]\s*\S+/gi, "$1=[redacted]")
    .slice(0, 240);
}

async function verifyAstra(): Promise<boolean> {
  if (!isAstraRequested()) return false;
  if (isAstraVerified()) return true;
  if (Date.now() < astraProbeCheckedUntil) return false;
  if (astraProbePromise) return astraProbePromise;

  astraProbePromise = (async () => {
    try {
      const { openai } = await import("@workspace/integrations-openai-ai-server");
      const result = await Promise.race([
        openai.chat.completions.create({
          model: OPENAI_ASTRA_MODEL,
          // Room for a short reply: newer models can spend a few tokens before text.
          max_completion_tokens: 64,
          messages: [
            { role: "system", content: "Provider readiness probe. Reply with OK only." },
            { role: "user", content: "ping" },
          ],
        }),
        new Promise<never>((_, reject) => setTimeout(() => reject(new Error("Astra readiness timeout")), 15_000)),
      ]);
      const content = result.choices[0]?.message?.content?.trim();
      if (!content) throw new Error("Astra readiness returned no content");
      markAstraVerified();
      return true;
    } catch (error) {
      markAstraUnverified();
      astraProbeCheckedUntil = Date.now() + ASTRA_FAILED_PROBE_COOLDOWN_MS;
      console.warn("[internal-ai] Astra readiness failed; using verified GPT fallback:", safeError(error));
      return false;
    } finally {
      astraProbePromise = null;
    }
  })();
  return astraProbePromise;
}

/** Returns Astra only after the provider-only probe has passed. */
export async function getInternalOpenAiModel(): Promise<string> {
  await verifyAstra();
  return getOpenAiTextModel();
}

export async function completeInternalText(
  messages: InternalMessage[],
  options: { maxTokens?: number; json?: boolean; prefer?: InternalAiProvider; fallback?: boolean; claudeModel?: string } = {},
): Promise<{ content: string; provider: InternalAiProvider; usage?: { prompt_tokens: number; completion_tokens: number } }> {
  const maxTokens = options.maxTokens ?? 600;
  const preferred = options.prefer ?? "gpt";
  const order: InternalAiProvider[] = options.fallback === false
    ? [preferred]
    : preferred === "claude" ? ["claude", "gpt"] : ["gpt", "claude"];
  const failures: Array<{ provider: InternalAiProvider; detail: string }> = [];

  for (const provider of order) {
    try {
      if (provider === "gpt") {
        const { openai } = await import("@workspace/integrations-openai-ai-server");
        // The active GPT proxy does not consistently accept response_format
        // alongside every internal model. The command prompt already requires
        // one JSON object, so keep that instruction in-band and let the same
        // provider path answer instead of forcing a 400 into the fallback
        // cascade.
        const gptMessages = options.json
          ? messages.map((message, index) =>
              index === 0 && message.role === "system"
                ? {
                    ...message,
                    content: `${message.content}\n\nReturn one valid JSON object only, with no markdown fence or surrounding prose.`,
                  }
                : message,
            )
          : messages;
        const result = await openai.chat.completions.create({
          model: await getInternalOpenAiModel(),
          messages: gptMessages,
          max_completion_tokens: maxTokens,
        });
        const content = result.choices[0]?.message?.content?.trim();
        if (!content) throw new Error("empty response");
        return {
          content,
          provider,
          usage: result.usage
            ? { prompt_tokens: result.usage.prompt_tokens, completion_tokens: result.usage.completion_tokens }
            : undefined,
        };
      }

      const { anthropic } = await import("@workspace/integrations-anthropic-ai");
      const system = messages.filter((m) => m.role === "system").map((m) => m.content).join("\n\n");
      const turns = toAnthropicTurns(messages);
      const result = await anthropic.messages.create({
        model: options.claudeModel ?? getPabloClaudeModel(),
        max_tokens: maxTokens,
        system: options.json
          ? `${system}\n\nReturn one valid JSON object only, with no markdown fence or surrounding prose.`
          : system,
        messages: turns,
      });
      const content = result.content
        .filter((block): block is Extract<(typeof result.content)[number], { type: "text" }> => block.type === "text")
        .map((block) => block.text)
        .join("")
        .trim();
      if (!content) throw new Error("empty response");
      return {
        content,
        provider,
        usage: result.usage
          ? { prompt_tokens: result.usage.input_tokens, completion_tokens: result.usage.output_tokens }
          : undefined,
      };
    } catch (err) {
      failures.push({ provider, detail: safeError(err) });
    }
  }

  throw new InternalAiUnavailableError(failures);
}

export async function selectClaudeTools(
  messages: InternalMessage[],
  tools: InternalToolDefinition[],
  maxTokens = 600,
): Promise<{
  content: string;
  toolCalls: InternalToolCall[];
  usage?: { prompt_tokens: number; completion_tokens: number };
}> {
  const { anthropic } = await import("@workspace/integrations-anthropic-ai");
  const system = messages.filter((message) => message.role === "system").map((message) => message.content).join("\n\n");
  const turns = toAnthropicTurns(messages);
  const result = await anthropic.messages.create({
    model: getPabloClaudeModel(),
    max_tokens: maxTokens,
    system,
    messages: turns,
    ...(tools.length ? {
      tools: tools.map((tool) => ({
        name: tool.name,
        description: tool.description,
        input_schema: { type: "object" as const, ...tool.inputSchema },
      })),
      tool_choice: { type: "auto" as const },
    } : {}),
  });
  return {
    content: result.content
      .filter((block): block is Extract<(typeof result.content)[number], { type: "text" }> => block.type === "text")
      .map((block) => block.text)
      .join("")
      .trim(),
    toolCalls: result.content
      .filter((block): block is Extract<(typeof result.content)[number], { type: "tool_use" }> => block.type === "tool_use")
      .map((block) => ({ id: block.id, name: block.name, arguments: JSON.stringify(block.input ?? {}) })),
    usage: result.usage
      ? { prompt_tokens: result.usage.input_tokens, completion_tokens: result.usage.output_tokens }
      : undefined,
  };
}

export async function probeInternalProvider(provider: InternalAiProvider): Promise<void> {
  await completeInternalText(
    [
      { role: "system", content: "Health check. Reply with OK only." },
      { role: "user", content: "ping" },
    ],
    // The probe checks the connection, not the big model: a fast, small model
    // with room for a short reply keeps it from flapping on slow answers.
    { maxTokens: provider === "gpt" ? 256 : 32, prefer: provider, fallback: false, claudeModel: "claude-haiku-5-5" },
  ).then((result) => {
    if (result.provider !== provider) throw new Error(`${provider} probe returned the wrong provider`);
  });
}
import { openai } from "@workspace/integrations-openai-ai-server";
import { anthropic } from "@workspace/integrations-anthropic-ai";
import WebSocket from "ws";
import { getOpenAiTextModel, OPENAI_FALLBACK_TEXT_MODEL } from "./openai-models";
import { validateOpenClawGatewayUrl } from "./openclaw-transport";

export type RequestType = "code" | "chat" | "analysis" | "creative" | "general";
export type ModelProvider = "claude" | "gpt" | "openclaw" | "grok";

export interface RouterResult {
  provider: ModelProvider;
  model: string;
  agentName: string;
  agentShort: string;
  requestType: RequestType;
}

const configuredOpenClawUrl = process.env.OPENCLAW_GATEWAY_URL?.trim();
const OPENCLAW_WS_URL = configuredOpenClawUrl
  ? validateOpenClawGatewayUrl(configuredOpenClawUrl)
  : process.env.OPENCLAW_GATEWAY_TOKEN
    ? validateOpenClawGatewayUrl("ws://127.0.0.1:18789")
    : "";

// Bounded retry helper — wraps a single provider attempt so a transient error
// gets one retry with a short back-off before the cascade falls to the next
// provider. Keeps the overall cascade identical (Openclaw → Claude → GPT);
// this is purely additive resilience, not a rewrite.
async function withRetry<T>(
  fn: () => Promise<T>,
  retries: number,
  delayMs: number,
  label: string
): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      if (attempt < retries) {
        console.warn(
          `[ai-router] ${label} attempt ${attempt + 1} failed, retrying in ${delayMs}ms…`
        );
        await new Promise((r) => setTimeout(r, delayMs));
      }
    }
  }
  throw lastErr;
}

const OPENCLAW_TOKEN = process.env.OPENCLAW_GATEWAY_TOKEN || "salaryman-gateway";

let openclawAlive = false;
let lastOpenclawCheck = 0;
const OPENCLAW_CHECK_INTERVAL = 30_000;

async function isOpenclawAvailable(): Promise<boolean> {
  if (!OPENCLAW_WS_URL) return false;
  const now = Date.now();
  if (now - lastOpenclawCheck < OPENCLAW_CHECK_INTERVAL) return openclawAlive;
  lastOpenclawCheck = now;

  return new Promise((resolve) => {
    const ws = new WebSocket(OPENCLAW_WS_URL);
    const timer = setTimeout(() => {
      ws.terminate();
      openclawAlive = false;
      resolve(false);
    }, 2000);

    ws.on("open", () => {
      clearTimeout(timer);
      openclawAlive = true;
      ws.close();
      resolve(true);
    });

    ws.on("error", () => {
      clearTimeout(timer);
      openclawAlive = false;
      resolve(false);
    });
  });
}

function classifyRequest(text: string): RequestType {
  const lower = text.toLowerCase();

  const codePatterns = [
    /\b(code|function|class|algorithm|debug|refactor|implement|typescript|javascript|python|java|sql|api|endpoint|bug|error|stack|loop|array|object|async|await|promise|regex|git|deploy|database|schema|query)\b/,
    /```/, /def |fn |let |const |var |import |export |return |public |private /,
  ];
  for (const p of codePatterns) {
    if (p.test(lower)) return "code";
  }

  const analysisPatterns = [
    /\b(analyze|architecture|design|pattern|trade.?off|system|scalab|complex|optim|performance|bottleneck|approach|strategy|compare|evaluat|assess|review|audit)\b/,
  ];
  for (const p of analysisPatterns) {
    if (p.test(lower)) return "analysis";
  }

  const chatPatterns = [
    /\b(translate|translation|hello|hi |hey |what is|tell me|explain|describe|what does|how do|summary|quick|fast)\b/,
  ];
  for (const p of chatPatterns) {
    if (p.test(lower)) return "chat";
  }

  const creativePatterns = [
    /\b(write|create|draft|generate|compose|story|email|message|presentation|slide|pitch|proposal|creative|copy|content)\b/,
  ];
  for (const p of creativePatterns) {
    if (p.test(lower)) return "creative";
  }

  return "general";
}

function selectModel(type: RequestType): RouterResult {
  switch (type) {
    case "code":
    case "analysis":
      return {
        provider: "claude",
        model: "claude-sonnet-4-6",
        agentName: "CORTEX-1",
        agentShort: "CORTEX-1",
        requestType: type,
      };
    case "chat":
    case "general":
    default:
      return {
        provider: "gpt",
        model: getOpenAiTextModel(),
        agentName: "SWIFT-3",
        agentShort: "SWIFT-3",
        requestType: type,
      };
    case "creative":
      return {
        provider: "gpt",
        model: getOpenAiTextModel(),
        agentName: "SWIFT-3",
        agentShort: "SWIFT-3",
        requestType: type,
      };
  }
}

const GROK_SEARCH_MODEL = "grok-4.7";
const XAI_API_BASE_URL = "https://api.x.ai/v1";

export function isLiveSearchRequest(text: string): boolean {
  const liveSearchPatterns = [
    /\b(?:search|look up|find|check)\b.{0,80}\b(?:web|internet|online|x|twitter|tweets?|posts?)\b/i,
    /\b(?:web|internet|online|x|twitter)\b.{0,60}\b(?:search|posts?|tweets?|latest|current|live)\b/i,
    /\b(?:latest|current|today|right now|breaking|live)\b.{0,60}\b(?:news|prices?|events?|updates?|releases?|polic(?:y|ies)|posts?|tweets?|trends?)\b/i,
    /\b(?:news|prices?|events?|updates?|releases?|polic(?:y|ies)|posts?|tweets?|trends?)\b.{0,60}\b(?:latest|current|today|right now|breaking|live)\b/i,
  ];
  return liveSearchPatterns.some((pattern) => pattern.test(text));
}

function grokSearchRoute(type: RequestType): RouterResult {
  return {
    provider: "grok",
    model: GROK_SEARCH_MODEL,
    agentName: "PABLO PRIME",
    agentShort: "PABLO PRIME",
    requestType: type,
  };
}

function xaiConfigured(): boolean {
  return Boolean(process.env.XAI_API_KEY?.trim());
}

export function buildGrokLiveSearchRequestBody(
  userMessages: Array<{ role: "user" | "assistant" | "system"; content: string }>,
  systemPrompt: string,
) {
  return {
    model: GROK_SEARCH_MODEL,
    input: [
      ...(systemPrompt ? [{ role: "system", content: systemPrompt }] : []),
      ...userMessages.map(({ role, content }) => ({ role, content })),
    ],
    tools: [{ type: "web_search" }, { type: "x_search" }],
    stream: true,
  };
}

export function routeRequest(userText: string): RouterResult {
  const type = classifyRequest(userText);
  if (xaiConfigured() && isLiveSearchRequest(userText)) {
    return grokSearchRoute(type);
  }
  return selectModel(type);
}

type StreamChunk = { content?: string; done?: boolean; error?: string; agent?: RouterResult };

async function tryGrokLiveSearchStream(
  userMessages: Array<{ role: "user" | "assistant" | "system"; content: string }>,
  systemPrompt: string,
  onChunk: (chunk: StreamChunk) => void,
): Promise<void> {
  const apiKey = process.env.XAI_API_KEY?.trim();
  if (!apiKey) throw new Error("Grok live search is not configured");

  const response = await fetch(`${XAI_API_BASE_URL}/responses`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(buildGrokLiveSearchRequestBody(userMessages, systemPrompt)),
  });
  if (!response.ok || !response.body) {
    throw new Error("Grok live search request failed");
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  const processBlock = (block: string) => {
    const payload = block.split(/\r?\n/)
      .filter((line) => line.startsWith("data:"))
      .map((line) => line.slice(5).trim())
      .join("\n");
    if (!payload || payload === "[DONE]") return;
    let event: { type?: string; delta?: unknown };
    try {
      event = JSON.parse(payload) as { type?: string; delta?: unknown };
    } catch {
      return;
    }
    if (event.type === "response.failed" || event.type === "error") {
      throw new Error("Grok live search failed");
    }
    if (event.type === "response.output_text.delta" && typeof event.delta === "string") {
      onChunk({ content: event.delta });
    }
  };

  try {
    for (;;) {
      const { value, done } = await reader.read();
      buffer += decoder.decode(value, { stream: !done });
      const blocks = buffer.split(/\r?\n\r?\n/);
      buffer = blocks.pop() ?? "";
      for (const block of blocks) processBlock(block);
      if (done) break;
    }
    if (buffer.trim()) processBlock(buffer);
  } finally {
    reader.releaseLock();
  }
  onChunk({ done: true });
}

async function tryOpenclawStream(
  userMessages: Array<{ role: "user" | "assistant" | "system"; content: string }>,
  systemPrompt: string,
  maxTokens: number,
  onChunk: (chunk: StreamChunk) => void
): Promise<void> {
  if (!OPENCLAW_WS_URL) {
    throw new Error("OpenClaw gateway is not configured");
  }
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(OPENCLAW_WS_URL);
    let connected = false;
    let responded = false;

    const timer = setTimeout(() => {
      if (!responded) {
        ws.terminate();
        reject(new Error("OpenClaw gateway timeout"));
      }
    }, 30_000);

    ws.on("error", (err) => {
      clearTimeout(timer);
      if (!responded) {
        responded = true;
        reject(err);
      }
    });

    ws.on("close", () => {
      clearTimeout(timer);
      if (!responded) {
        responded = true;
        resolve();
      }
    });

    ws.on("message", (data: WebSocket.Data) => {
      try {
        const msg = JSON.parse(data.toString());

        if (msg.event === "connect.challenge" && !connected) {
          ws.send(JSON.stringify({
            type: "req",
            id: "connect-1",
            method: "connect",
            params: {
              minProtocol: 3,
              maxProtocol: 3,
              client: { id: "salaryman-api", version: "1.0.0", platform: "node", mode: "operator" },
              role: "operator",
              auth: { token: OPENCLAW_TOKEN },
            },
          }));
          return;
        }

        if (msg.type === "res" && msg.id === "connect-1") {
          connected = true;
          const lastUser = userMessages.filter(m => m.role === "user").pop()?.content ?? "";
          ws.send(JSON.stringify({
            type: "req",
            id: "chat-1",
            method: "agent.message",
            params: {
              text: lastUser,
              systemPrompt,
              sessionId: "salaryman-" + Date.now(),
            },
          }));
          return;
        }

        if (msg.event === "agent.text" || msg.event === "agent.delta") {
          const text = msg.payload?.text || msg.payload?.delta || "";
          if (text) onChunk({ content: text });
        }

        if (msg.event === "agent.done" || (msg.type === "res" && msg.id === "chat-1")) {
          responded = true;
          clearTimeout(timer);
          onChunk({ done: true });
          ws.close();
          resolve();
        }
      } catch {}
    });
  });
}

export async function streamWithRouter(
  userMessages: Array<{ role: "user" | "assistant" | "system"; content: string }>,
  systemPrompt: string,
  options: { maxTokens?: number; preferProvider?: ModelProvider } = {},
  onChunk: (chunk: StreamChunk) => void
): Promise<void> {
  const lastUserMsg = userMessages.filter(m => m.role === "user").pop()?.content ?? "";
  const route = routeRequest(lastUserMsg);

  if (options.preferProvider) {
    if (options.preferProvider === "grok") {
      if (xaiConfigured() && isLiveSearchRequest(lastUserMsg)) {
        Object.assign(route, grokSearchRoute(route.requestType));
      }
    } else {
      route.provider = options.preferProvider;
    }
    if (route.provider === "claude") {
      route.model = "claude-sonnet-4-6";
      route.agentName = "CORTEX-1";
      route.agentShort = "CORTEX-1";
    } else if (route.provider === "openclaw") {
      route.model = "openclaw-gateway";
      route.agentName = "CLAW-7";
      route.agentShort = "CLAW-7";
    } else if (route.provider === "gpt") {
      route.model = getOpenAiTextModel();
      route.agentName = "SWIFT-3";
      route.agentShort = "SWIFT-3";
    }
  }

  const maxTokens = options.maxTokens ?? 8192;

  const openclawUp = await isOpenclawAvailable();
  if (openclawUp && route.provider !== "openclaw" && route.provider !== "grok") {
    route.provider = "openclaw";
    route.model = "openclaw-gateway";
    route.agentName = "CLAW-7";
    route.agentShort = "CLAW-7";
  }

  onChunk({ agent: route });

  const tryClaudeStream = async () => {
    const claudeMessages = userMessages
      .filter(m => m.role !== "system")
      .map(m => ({ role: m.role as "user" | "assistant", content: m.content }));

    const stream = anthropic.messages.stream({
      model: "claude-sonnet-4-6",
      max_tokens: maxTokens,
      system: systemPrompt,
      messages: claudeMessages,
    });

    for await (const event of stream) {
      if (event.type === "content_block_delta" && event.delta.type === "text_delta") {
        onChunk({ content: event.delta.text });
      }
    }
    onChunk({ done: true });
  };

  const tryGptStream = async () => {
    const gptMessages: Array<{ role: "system" | "user" | "assistant"; content: string }> = [
      { role: "system", content: systemPrompt },
      ...userMessages.filter(m => m.role !== "system").map(m => ({
        role: m.role as "user" | "assistant",
        content: m.content,
      })),
    ];

    const createStream = (model: string) => openai.chat.completions.create({
      model,
      max_completion_tokens: maxTokens,
      messages: gptMessages,
      stream: true,
    });

    let model = getOpenAiTextModel();
    let stream;
    try {
      stream = await createStream(model);
    } catch (error) {
      if (model === OPENAI_FALLBACK_TEXT_MODEL) throw error;
      console.warn(`[ai-router] ${model} unavailable; falling back to ${OPENAI_FALLBACK_TEXT_MODEL}`);
      model = OPENAI_FALLBACK_TEXT_MODEL;
      route.model = model;
      route.agentName = "SWIFT-3";
      route.agentShort = "SWIFT-3";
      onChunk({ agent: route });
      stream = await createStream(model);
    }

    for await (const chunk of stream) {
      const content = chunk.choices[0]?.delta?.content;
      if (content) onChunk({ content });
    }
    onChunk({ done: true });
  };

  // Each provider gets one retry (500ms delay) before cascading to the next.
  // This absorbs transient hiccups without blocking the user for long.
  const RETRY_COUNT = 1;
  const RETRY_DELAY_MS = 500;

  if (route.provider === "grok") {
    try {
      await withRetry(
        () => tryGrokLiveSearchStream(userMessages, systemPrompt, onChunk),
        RETRY_COUNT, RETRY_DELAY_MS, "Grok live search",
      );
    } catch {
      console.error("Grok live search failed after retry.");
      onChunk({ error: "Live web and X search is temporarily unavailable. Please try again in a moment." });
    }
  } else if (route.provider === "openclaw") {
    try {
      await withRetry(
        () => tryOpenclawStream(userMessages, systemPrompt, maxTokens, onChunk),
        RETRY_COUNT, RETRY_DELAY_MS, "OpenClaw"
      );
    } catch (err) {
      console.error("OpenClaw gateway failed after retry; falling back to Claude.");
      route.provider = "claude";
      route.model = "claude-sonnet-4-6";
      route.agentName = "CORTEX-1";
      route.agentShort = "CORTEX-1";
      onChunk({ agent: route });
      try {
        await withRetry(tryClaudeStream, RETRY_COUNT, RETRY_DELAY_MS, "Claude");
      } catch (claudeErr) {
        console.error("Claude failed after retry; falling back to GPT.");
        route.provider = "gpt";
        route.model = getOpenAiTextModel();
        route.agentName = "SWIFT-3";
        route.agentShort = "SWIFT-3";
        onChunk({ agent: route });
        try {
          await withRetry(tryGptStream, RETRY_COUNT, RETRY_DELAY_MS, "GPT");
        } catch (gptErr) {
          console.error("All AI providers failed after retries.");
          onChunk({ error: "All AI services are temporarily unavailable. Please try again in a moment." });
        }
      }
    }
  } else if (route.provider === "claude") {
    try {
      await withRetry(tryClaudeStream, RETRY_COUNT, RETRY_DELAY_MS, "Claude");
    } catch (err) {
      console.error("Claude failed after retry; falling back to GPT.");
      route.provider = "gpt";
      route.model = getOpenAiTextModel();
      route.agentName = "SWIFT-3";
      route.agentShort = "SWIFT-3";
      onChunk({ agent: route });
      try {
        await withRetry(tryGptStream, RETRY_COUNT, RETRY_DELAY_MS, "GPT");
      } catch (fallbackErr) {
        console.error("GPT fallback failed after retry.");
        onChunk({ error: "All AI services are temporarily unavailable. Please try again in a moment." });
      }
    }
  } else {
    try {
      await withRetry(tryGptStream, RETRY_COUNT, RETRY_DELAY_MS, "GPT");
    } catch (err) {
      console.error("GPT failed after retry; falling back to Claude.");
      route.provider = "claude";
      route.model = "claude-sonnet-4-6";
      route.agentName = "CORTEX-1";
      route.agentShort = "CORTEX-1";
      onChunk({ agent: route });
      try {
        await withRetry(tryClaudeStream, RETRY_COUNT, RETRY_DELAY_MS, "Claude");
      } catch (fallbackErr) {
        console.error("Claude fallback failed after retry.");
        onChunk({ error: "All AI services are temporarily unavailable. Please try again in a moment." });
      }
    }
  }
}

export async function checkProviderHealth(): Promise<{
  claude: boolean;
  gpt: boolean;
  openclaw: boolean;
}> {
  const results = { claude: false, gpt: false, openclaw: false };

  await Promise.allSettled([
    (async () => {
      try {
        const msg = await anthropic.messages.create({
          model: "claude-haiku-4-5",
          max_tokens: 10,
          messages: [{ role: "user", content: "ping" }],
        });
        results.claude = msg.content.length > 0;
      } catch {
        results.claude = false;
      }
    })(),
    (async () => {
      try {
        const completion = await openai.chat.completions.create({
          model: getOpenAiTextModel(),
          max_completion_tokens: 64,
          messages: [{ role: "user", content: "ping" }],
          stream: false,
        });
        results.gpt = !!completion.choices[0]?.message?.content;
      } catch {
        results.gpt = false;
      }
    })(),
    (async () => {
      results.openclaw = await isOpenclawAvailable();
    })(),
  ]);

  return results;
}

export const PABLO_COMMAND_RESPONSE_FALLBACK =
  "I couldn't form a clear reply. Please try again.";

export type PabloMemoryCandidate = {
  kind: "lesson" | "preference" | "fact" | "decision";
  content: string;
  weight: number;
};

const MEMORY_KINDS = new Set<PabloMemoryCandidate["kind"]>([
  "lesson",
  "preference",
  "fact",
  "decision",
]);
const WRITTEN_CONTENT_INTENT =
  /\b(?:write|draft|compose|rewrite|summari[sz]e|create|make|generate|prepare|put together|give me|show me)\b/i;
const BARE_CONFIRMATION = /^(?:here(?: it is| you go)|sure(?: thing)?|done|okay|all set)[.!…:,\s]*$/i;

function parseMemoryCandidates(value: unknown): PabloMemoryCandidate[] {
  if (!Array.isArray(value)) return [];
  return value.slice(0, 3).flatMap((item) => {
    if (!item || typeof item !== "object") return [];
    const candidate = item as Record<string, unknown>;
    if (
      typeof candidate.kind !== "string" ||
      !MEMORY_KINDS.has(candidate.kind as PabloMemoryCandidate["kind"]) ||
      typeof candidate.content !== "string" ||
      !candidate.content.trim()
    ) return [];
    const weight = Number(candidate.weight);
    return [{
      kind: candidate.kind as PabloMemoryCandidate["kind"],
      content: candidate.content.trim().slice(0, 500),
      weight: Number.isFinite(weight) ? Math.max(1, Math.min(10, Math.round(weight))) : 3,
    }];
  });
}

function parseObject(candidate: string): {
  say: string;
  action: unknown;
  memories?: PabloMemoryCandidate[];
} | null {
  try {
    const parsed: unknown = JSON.parse(candidate);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    const response = parsed as { say?: unknown; action?: unknown };
    if (typeof response.say !== "string" || !response.say.trim()) return null;
    const say = response.say.trim();
    const memories = parseMemoryCandidates((parsed as { memories?: unknown }).memories);
    return {
      say,
      action: response.action ?? null,
      ...(memories.length ? { memories } : {}),
    };
  } catch {
    return null;
  }
}

/**
 * Find complete JSON objects embedded in provider formatting. This accepts
 * fenced JSON and short preambles/postambles, but never treats arbitrary model
 * prose as a command or exposes it as a reply.
 */
function extractResponse(raw: string): {
  say: string;
  action: unknown;
  memories?: PabloMemoryCandidate[];
} | null {
  const text = raw.trim();
  const candidates = [text];

  for (const match of text.matchAll(/```(?:json)?\s*([\s\S]*?)```/gi)) {
    if (match[1]) candidates.push(match[1].trim());
  }

  for (let start = 0; start < text.length; start += 1) {
    if (text[start] !== "{") continue;
    let depth = 0;
    let inString = false;
    let escaped = false;
    for (let end = start; end < text.length; end += 1) {
      const char = text[end];
      if (inString) {
        if (escaped) escaped = false;
        else if (char === "\\") escaped = true;
        else if (char === "\"") inString = false;
        continue;
      }
      if (char === "\"") inString = true;
      else if (char === "{") depth += 1;
      else if (char === "}") {
        depth -= 1;
        if (depth === 0) {
          candidates.push(text.slice(start, end + 1));
          break;
        }
      }
    }
  }

  for (const candidate of candidates) {
    const result = parseObject(candidate);
    if (result) return result;
  }
  return null;
}

/**
 * Parse terminal-mode output without ever exposing malformed raw model text.
 */
export function parsePabloCommandResponse(raw: string): {
  say: string;
  action: unknown;
  memories?: PabloMemoryCandidate[];
  recovered?: boolean;
} {
  const parsed = extractResponse(raw);
  if (parsed) return parsed;

  // Providers occasionally return a valid JSON string for "say" but break
  // the surrounding object or action. Preserve only the safe user-facing
  // sentence; never salvage or execute a possibly malformed action.
  const sayLiteral = /"say"\s*:\s*("(?:\\.|[^"\\])*")/s.exec(raw)?.[1];
  if (sayLiteral) {
    try {
      const say: unknown = JSON.parse(sayLiteral);
      if (typeof say === "string" && say.trim()) {
        return { say: say.trim().slice(0, 12000), action: null, recovered: true };
      }
    } catch {
      // Fall through to the neutral response when the string itself is invalid.
    }
  }

  return {
    say: PABLO_COMMAND_RESPONSE_FALLBACK,
    action: null,
  };
}

/** Retry when strict command formatting failed or content generation got only an acknowledgment. */
export function shouldRetryPabloCommandResponse(
  say: string,
  transcript: string,
  hasAction = false,
): boolean {
  if (say === PABLO_COMMAND_RESPONSE_FALLBACK) return true;
  return !hasAction
    && WRITTEN_CONTENT_INTENT.test(transcript)
    && BARE_CONFIRMATION.test(say.trim());
}

/**
 * Validate a plain-text recovery response. Actions are never recovered from
 * free text; malformed JSON, provider analysis, and patch/diff output stay hidden.
 */
export function parsePabloPlainReply(raw: string): string | null {
  const text = raw.trim();
  if (!text || text.length > 12000 || text === PABLO_COMMAND_RESPONSE_FALLBACK) return null;
  if (/^(?:analysis|reasoning|assistant|system|developer)\s*:/i.test(text)) return null;
  if (/^```(?:json|diff|patch)\b/i.test(text)) return null;
  if (/^(?:diff --git|index [0-9a-f]{6,}|--- a\/|\+\+\+ b\/)/m.test(text)) return null;
  if (/^\s*\{\s*"say"\s*:/s.test(text)) return null;
  return text;
}

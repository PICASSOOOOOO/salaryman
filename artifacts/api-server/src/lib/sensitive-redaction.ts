const REDACTED = "[REDACTED]";
type RedactionPattern = readonly [RegExp, string | ((match: string) => string)];

const SECRET_PATTERNS: RedactionPattern[] = [
  // Authorization / Bearer headers
  [/\b(Bearer\s+)[A-Za-z0-9._~+/-]+=*/gi, `$1${REDACTED}`],
  [/\b(Basic\s+)[A-Za-z0-9+/=]{8,}/gi, `$1${REDACTED}`],
  // Provider API keys and tokens
  [/\b(sk-(?:proj-|ant-|live-|test-)?[A-Za-z0-9_-]{12,})\b/g, REDACTED],
  [/\b(xai-[A-Za-z0-9_-]{12,})\b/g, REDACTED],
  [/\b(re_[A-Za-z0-9_-]{12,})\b/g, REDACTED],
  [/\b(gh[pousr]_[A-Za-z0-9_]{16,})\b/g, REDACTED],
  [/\b(rk_(?:live|test)_[A-Za-z0-9]{12,})\b/g, REDACTED],
  [/\b(pk_(?:live|test)_[A-Za-z0-9]{12,})\b/g, REDACTED],
  [/\b(whsec_[A-Za-z0-9_-]{12,})\b/g, REDACTED],
  [/\b(AKIA[0-9A-Z]{16})\b/g, REDACTED],
  [/\b(eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,})\b/g, REDACTED],
  // Encrypted app-data envelopes
  [/\bapp:v2:[A-Za-z0-9_-]{1,32}:[A-Za-z0-9_-]{16}:[A-Za-z0-9_-]{22}:[A-Za-z0-9_-]*/g, REDACTED],
  // Key-value secret assignments (JSON, query strings, env-style)
  [
    /((?:"|')?(?:password|passwd|secret|api[_-]?key|access[_-]?token|refresh[_-]?token|auth[_-]?token|private[_-]?key|client[_-]?secret|session[_-]?secret|cookie|authorization)(?:"|')?\s*[:=]\s*(?:"|')?)([^\s"',;}\]]{4,})/gi,
    `$1${REDACTED}`,
  ],
];

const PII_PATTERNS: RedactionPattern[] = [
  // Email addresses
  [/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, "[REDACTED_EMAIL]"],
  // US Social Security Numbers
  [/\b\d{3}-\d{2}-\d{4}\b/g, "[REDACTED_SSN]"],
  // Payment card numbers (13-19 digits with optional spaces or dashes)
  [/\b(?:\d[ -]*?){13,19}\b/g, (match: string) => {
    const digits = match.replace(/\D/g, "");
    return digits.length >= 13 && digits.length <= 19 ? "[REDACTED_CARD]" : match;
  }],
  // E.164 and formatted phone numbers (at least 10 digits)
  [/(\+\d{1,3}[\s.-]?\(?\d{2,4}\)?[\s.-]?\d{3,4}[\s.-]?\d{3,4}|\(\d{3}\)\s*\d{3}[\s.-]\d{4}|\b\d{3}[\s.-]\d{3}[\s.-]\d{4}\b)/g, "[REDACTED_PHONE]"],
];

function applyPatterns(input: string, patterns: RedactionPattern[]): string {
  let result = input;
  for (const [pattern, replacement] of patterns) {
    result = typeof replacement === "function"
      ? result.replace(pattern, (match) => replacement(match))
      : result.replace(pattern, replacement);
  }
  return result;
}

/**
 * Redact secrets and personal identifiers (emails, phone numbers, SSNs, cards)
 * before emitting logs or error reports.
 */
export function redactSensitiveText(input: string): string {
  if (!input) return input;
  return applyPatterns(
    applyPatterns(input, SECRET_PATTERNS),
    PII_PATTERNS,
  );
}

/**
 * Redact secrets, tokens, passwords, SSNs, and payment card numbers before
 * inserting recalled user data into AI prompts.
 */
export function sanitizePromptContext(input: string): string {
  if (!input) return input;
  const promptPatterns: RedactionPattern[] = [
    ...SECRET_PATTERNS,
    ...PII_PATTERNS,
  ];
  return applyPatterns(input, promptPatterns);
}

/**
 * Produce a safe, single-line error summary suitable for server logs.
 * Never returns raw request/response objects, headers, cookies, or secret text.
 */
export function sanitizeErrorForLog(error: unknown): string {
  if (error instanceof Error) {
    const status = (error as { status?: unknown; statusCode?: unknown }).status
      ?? (error as { statusCode?: unknown }).statusCode;
    return typeof status === "number" ? `Error (status=${status})` : "Error details redacted";
  }
  return "Unknown error";
}

const SENSITIVE_LOG_KEY = /(?:password|passwd|secret|token|api[_-]?key|credential|authorization|cookie|email|phone|address|ssn|card|prompt|messages|content|body|query|user.?text|private.?key|(?:^|[._-])name$|birth|salary|balance|account.?number|financial|trade.?symbol|position)/i;

export function sanitizeLogValue(value: unknown, key = "", depth = 0): unknown {
  if (SENSITIVE_LOG_KEY.test(key)) return REDACTED;
  if (depth > 8) return REDACTED;
  if (value instanceof Error) {
    return { type: "Error", message: sanitizeErrorForLog(value) };
  }
  if (typeof value === "string") return redactSensitiveText(value);
  if (Array.isArray(value)) {
    return value.slice(0, 100).map((item) => sanitizeLogValue(item, "", depth + 1));
  }
  if (value && typeof value === "object") {
    const result: Record<string, unknown> = {};
    for (const [childKey, childValue] of Object.entries(value)) {
      result[childKey] = sanitizeLogValue(childValue, childKey, depth + 1);
    }
    return result;
  }
  return value;
}

export function sanitizeLogFields(value: Record<string, unknown>): Record<string, unknown> {
  return sanitizeLogValue(value) as Record<string, unknown>;
}

export const PINO_REDACT_PATHS = [
  "req.headers.authorization",
  "req.headers.cookie",
  "req.headers['x-api-key']",
  "req.headers['x-auth-token']",
  "req.body",
  "req.query",
  "req.url",
  "res.headers['set-cookie']",
  "*.prompt",
  "*.messages",
  "*.content",
  "*.body",
  "*.query",
  "*.password",
  "*.apiKey",
  "*.api_key",
  "*.secret",
  "*.token",
  "*.accessToken",
  "*.refreshToken",
  "*.access_token",
  "*.refresh_token",
  "*.authorization",
  "*.cookie",
  "*.email",
  "*.phone",
  "*.credentials",
];

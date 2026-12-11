export interface PublicBaseUrlRequest {
  protocol: string;
  get(name: string): string | undefined;
}

export function getConfiguredPublicBaseUrl(): string | null {
  const configured = resolveConfiguredBaseUrl();
  return configured ? normalizeBaseUrl(configured) : null;
}

export function getPublicBaseUrl(request?: PublicBaseUrlRequest): string {
  const configured = getConfiguredPublicBaseUrl();
  if (configured) return configured;

  if (process.env.NODE_ENV === "production") {
    throw new Error("PUBLIC_BASE_URL must be set to the public HTTPS origin.");
  }
  if (process.env.NODE_ENV === "test" && !request) return "";

  if (request) {
    const host = (request.get("x-forwarded-host") || request.get("host") || "")
      .split(",")[0]
      .trim();
    const protocol = (request.get("x-forwarded-proto") || request.protocol || "http")
      .split(",")[0]
      .trim()
      .toLowerCase();
    if (host && (protocol === "http" || protocol === "https")) {
      return normalizeBaseUrl(`${protocol}://${host}`);
    }
  }

  const port = process.env.PORT?.trim() || "3000";
  return `http://localhost:${port}`;
}

function resolveConfiguredBaseUrl(): string | undefined {
  const direct =
    process.env.PUBLIC_BASE_URL?.trim() ||
    process.env.APP_BASE_URL?.trim() ||
    process.env.REPLIT_DEPLOYMENT_URL?.trim();
  if (direct) return ensureProtocol(direct);

  const hostOnly =
    process.env.APP_DOMAIN?.trim() ||
    process.env.REPLIT_DOMAINS?.split(",")[0]?.trim() ||
    process.env.REPLIT_DEV_DOMAIN?.trim();
  if (hostOnly) return ensureProtocol(hostOnly);

  return undefined;
}

function ensureProtocol(value: string): string {
  if (/^https?:\/\//i.test(value)) return value;
  return `https://${value}`;
}

export function getPublicHost(request?: PublicBaseUrlRequest): string {
  const baseUrl = getPublicBaseUrl(request);
  return baseUrl ? new URL(baseUrl).host : "";
}

function normalizeBaseUrl(value: string): string {
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    throw new Error("PUBLIC_BASE_URL must be a valid absolute HTTP(S) URL.");
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    throw new Error("PUBLIC_BASE_URL must use HTTPS (HTTP is allowed only for local development).");
  }
  if (parsed.username || parsed.password || parsed.search || parsed.hash || (parsed.pathname !== "/" && parsed.pathname !== "")) {
    throw new Error("PUBLIC_BASE_URL must contain only the public origin, without credentials, path, query, or fragment.");
  }
  if (parsed.protocol === "http:" && !["localhost", "127.0.0.1", "[::1]"].includes(parsed.hostname)) {
    throw new Error("PUBLIC_BASE_URL must use HTTPS outside localhost.");
  }
  return parsed.origin;
}

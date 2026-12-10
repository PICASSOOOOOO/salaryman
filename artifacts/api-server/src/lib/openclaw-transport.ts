import { isIP } from "node:net";

function isLoopbackHost(hostname: string): boolean {
  const normalized = hostname.toLowerCase().replace(/\.$/, "").replace(/^\[|\]$/g, "");
  if (normalized === "localhost" || normalized === "::1") return true;
  if (isIP(normalized) !== 4) return false;
  return Number(normalized.split(".")[0]) === 127;
}

export function validateOpenClawGatewayUrl(
  rawUrl: string,
  nodeEnv = process.env.NODE_ENV,
): string {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    throw new Error("OPENCLAW_GATEWAY_URL must be a valid ws:// or wss:// URL");
  }
  if (url.username || url.password) {
    throw new Error("OPENCLAW_GATEWAY_URL must not embed credentials");
  }
  if (url.protocol === "wss:") return url.toString();
  const isLocalDevelopment = nodeEnv === "development" || nodeEnv === "test";
  if (url.protocol === "ws:" && isLocalDevelopment && isLoopbackHost(url.hostname)) {
    return url.toString();
  }
  throw new Error(
    "OpenClaw gateways require wss:// outside loopback development; production never allows ws://",
  );
}

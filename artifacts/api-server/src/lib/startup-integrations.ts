import { tryResolveAnthropicClientConfig } from "@workspace/integrations-anthropic-ai/config";
import { tryResolveOpenAIClientConfig } from "@workspace/integrations-openai-ai-server/config";
import { validateAppDataKeyring } from "./app-data-crypto";
import { isClerkAuthConfigured, resolveAuthProvider } from "./clerk-auth";
import { getObjectStorageStatus } from "./object-storage-backends";

export interface IntegrationStatusSummary {
  auth: string;
  openai: string;
  anthropic: string;
  xai: string;
  objectStorage: string;
  stripe: string;
  twilio: string;
  resend: string;
  githubFeedback: string;
  elevenlabs: string;
  replicate: string;
  replitAuth: string;
  appDataKeyring: string;
}

let xaiDisabledWarningLogged = false;

export function getIntegrationStatusSummary(): IntegrationStatusSummary {
  const openaiConfig = tryResolveOpenAIClientConfig();
  const anthropicConfig = tryResolveAnthropicClientConfig();
  const xaiEnabled = Boolean(process.env.XAI_API_KEY?.trim());
  const storage = getObjectStorageStatus();

  const stripeEnabled = Boolean(process.env.STRIPE_SECRET_KEY?.trim());
  const twilioEnabled = Boolean(
    process.env.TWILIO_ACCOUNT_SID?.trim() && process.env.TWILIO_AUTH_TOKEN?.trim(),
  );
  const hasDirectResendKey = Boolean(process.env.RESEND_API_KEY?.trim());
  const hasDirectResendSender = Boolean(process.env.RESEND_FROM_EMAIL?.trim());
  const hasReplitResendConnector = Boolean(
    process.env.REPLIT_CONNECTORS_HOSTNAME?.trim() &&
      (process.env.REPL_IDENTITY?.trim() || process.env.WEB_REPL_RENEWAL?.trim()),
  );
  const resendProvider = hasDirectResendKey
    ? hasDirectResendSender ? "direct" : "misconfigured"
    : hasReplitResendConnector ? "replit" : "";
  const githubFeedbackEnabled = Boolean(
    process.env.GITHUB_TOKEN?.trim() || process.env.GITHUB_PUSH_TOKEN?.trim(),
  );
  const elevenlabsEnabled = Boolean(process.env.ELEVENLABS_API_KEY?.trim());
  const replicateEnabled = Boolean(process.env.REPLICATE_API_TOKEN?.trim());
  const replitAuthEnabled = Boolean(process.env.REPL_ID?.trim());

  let authStatus = "disabled";
  try {
    const provider = resolveAuthProvider();
    if (provider === "clerk") {
      authStatus = isClerkAuthConfigured() ? "enabled(clerk)" : "disabled";
    } else {
      authStatus = replitAuthEnabled ? "enabled(replit)" : "disabled";
    }
  } catch {
    authStatus = "disabled";
  }

  let keyringEnabled = false;
  try {
    validateAppDataKeyring();
    keyringEnabled = true;
  } catch {
    keyringEnabled = false;
  }

  return {
    auth: authStatus,
    openai: openaiConfig ? `enabled(${openaiConfig.source})` : "disabled",
    anthropic: anthropicConfig ? `enabled(${anthropicConfig.source})` : "disabled",
    xai: xaiEnabled ? "enabled" : "disabled",
    objectStorage: storage.enabled ? `enabled(${storage.provider})` : "disabled",
    stripe: stripeEnabled ? "enabled" : "disabled",
    twilio: twilioEnabled ? "enabled" : "disabled",
    resend: resendProvider === "misconfigured"
      ? "misconfigured"
      : resendProvider ? `enabled(${resendProvider})` : "disabled",
    githubFeedback: githubFeedbackEnabled ? "enabled" : "disabled",
    elevenlabs: elevenlabsEnabled ? "enabled" : "disabled",
    replicate: replicateEnabled ? "enabled" : "disabled",
    replitAuth: replitAuthEnabled ? "enabled" : "disabled",
    appDataKeyring: keyringEnabled ? "enabled" : "disabled",
  };
}

export function formatStartupIntegrationsLine(
  summary: IntegrationStatusSummary = getIntegrationStatusSummary(),
): string {
  const entries = Object.entries(summary).map(([key, value]) => `${key}=${value}`);
  return `[Startup] Integrations: ${entries.join(" ")}`;
}

export function logStartupIntegrations(): IntegrationStatusSummary {
  const summary = getIntegrationStatusSummary();
  console.log(formatStartupIntegrationsLine(summary));

  if (summary.openai === "disabled") {
    console.warn("[Startup] OpenAI disabled — set OPENAI_API_KEY (or AI_INTEGRATIONS_OPENAI_API_KEY + BASE_URL) to enable.");
  }
  if (summary.anthropic === "disabled") {
    console.warn("[Startup] Anthropic disabled — set ANTHROPIC_API_KEY (or AI_INTEGRATIONS_ANTHROPIC_API_KEY + BASE_URL) to enable.");
  }
  if (summary.xai === "disabled" && !xaiDisabledWarningLogged) {
    xaiDisabledWarningLogged = true;
    console.warn("[Startup] xAI disabled — set XAI_API_KEY to enable live web/X search in PABLO PRIME.");
  }
  if (summary.resend === "enabled(misconfigured)") {
    console.warn("[Startup] Direct Resend requires RESEND_FROM_EMAIL when RESEND_API_KEY is set.");
  }
  if (summary.objectStorage === "disabled") {
    console.warn("[Startup] Object storage disabled — set R2_ACCOUNT_ID/R2_ACCESS_KEY_ID/R2_SECRET_ACCESS_KEY/R2_BUCKET_NAME or PRIVATE_OBJECT_DIR to enable.");
  }
  if (summary.appDataKeyring === "disabled") {
    console.warn("[Startup] APP_DATA_ENCRYPTION_KEYRING is missing or invalid — encrypted user-data routes will fail until configured.");
  }

  return summary;
}

export function platformWebhookSecretContext(orgId: string, webhookId: number): string {
  return `platform-webhook:${orgId}:${webhookId}:secret`;
}

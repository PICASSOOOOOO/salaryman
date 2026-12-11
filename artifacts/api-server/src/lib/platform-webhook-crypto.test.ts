import { describe, expect, it } from "vitest";
import { platformWebhookSecretContext } from "./platform-webhook-crypto";

describe("platform webhook secret context", () => {
  it("binds signing secrets to their organization and webhook row", () => {
    expect(platformWebhookSecretContext("org-1", 12)).toBe("platform-webhook:org-1:12:secret");
  });
});

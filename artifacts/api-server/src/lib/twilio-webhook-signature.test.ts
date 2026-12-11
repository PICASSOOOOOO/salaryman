import { afterEach, describe, expect, it, vi } from "vitest";
import type { Request } from "express";

const mocks = vi.hoisted(() => ({
  validateRequest: vi.fn(),
  getPublicHost: vi.fn(() => "public.example"),
}));

vi.mock("twilio", () => ({ default: { validateRequest: mocks.validateRequest } }));
vi.mock("./public-base-url", () => ({ getPublicHost: mocks.getPublicHost }));

import { validateTwilioWebhook } from "./twilio-webhook-signature";

function makeRequest(signature?: string): Request {
  return {
    headers: {
      host: "internal.example",
      "x-forwarded-proto": "https",
      ...(signature ? { "x-twilio-signature": signature } : {}),
    },
    originalUrl: "/sms/webhook/inbound",
    body: { Body: "hello" },
  } as unknown as Request;
}

describe("Twilio webhook signatures", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    mocks.validateRequest.mockReset();
  });

  it("rejects requests without a configured secret or signature", () => {
    vi.stubEnv("TWILIO_AUTH_TOKEN", "");
    expect(validateTwilioWebhook(makeRequest("signed"))).toBe(false);
    vi.stubEnv("TWILIO_AUTH_TOKEN", "test-secret");
    expect(validateTwilioWebhook(makeRequest())).toBe(false);
    expect(mocks.validateRequest).not.toHaveBeenCalled();
  });

  it("validates the request URL and configured public-host fallback", () => {
    vi.stubEnv("TWILIO_AUTH_TOKEN", "test-secret");
    mocks.validateRequest.mockReturnValueOnce(false).mockReturnValueOnce(true);

    expect(validateTwilioWebhook(makeRequest("signature"))).toBe(true);
    expect(mocks.validateRequest).toHaveBeenNthCalledWith(
      1,
      "test-secret",
      "signature",
      "https://internal.example/sms/webhook/inbound",
      { Body: "hello" },
    );
    expect(mocks.validateRequest).toHaveBeenNthCalledWith(
      2,
      "test-secret",
      "signature",
      "https://public.example/sms/webhook/inbound",
      { Body: "hello" },
    );
  });
});

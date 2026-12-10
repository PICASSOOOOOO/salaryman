import { describe, expect, it } from "vitest";
import { validateOpenClawGatewayUrl } from "./openclaw-transport";

describe("OpenClaw gateway transport", () => {
  it("accepts secure remote gateways and loopback development gateways", () => {
    expect(validateOpenClawGatewayUrl("wss://gateway.example.test/socket")).toBe("wss://gateway.example.test/socket");
    expect(validateOpenClawGatewayUrl("ws://127.0.0.1:18789", "development")).toBe("ws://127.0.0.1:18789/");
    expect(validateOpenClawGatewayUrl("ws://[::1]:18789", "development")).toBe("ws://[::1]:18789/");
  });

  it("rejects remote cleartext gateways, production loopback cleartext, other schemes, and embedded credentials", () => {
    expect(() => validateOpenClawGatewayUrl("ws://gateway.example.test/socket")).toThrow(/require wss/i);
    expect(() => validateOpenClawGatewayUrl("ws://127.0.0.1:18789", "production")).toThrow(/production never allows ws/i);
    expect(() => validateOpenClawGatewayUrl("ws://127.0.0.1:18789", "staging")).toThrow(/loopback development/i);
    expect(() => validateOpenClawGatewayUrl("http://gateway.example.test")).toThrow();
    expect(() => validateOpenClawGatewayUrl("wss://user:pass@gateway.example.test")).toThrow(/credentials/i);
  });
});

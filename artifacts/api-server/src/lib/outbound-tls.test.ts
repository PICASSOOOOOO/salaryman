import https from "node:https";
import tls from "node:tls";
import { describe, expect, it } from "vitest";
import {
  CLASSICAL_OUTBOUND_TLS_CURVES,
  HYBRID_OUTBOUND_TLS_CURVES,
  OUTBOUND_TLS_CURVES,
  chooseOutboundTlsCurves,
} from "./outbound-tls";

describe("outbound TLS curve preference", () => {
  it("prefers the hybrid group before X25519 when the runtime supports it", () => {
    const attempted: string[] = [];
    const curves = chooseOutboundTlsCurves((value) => attempted.push(value));

    expect(curves).toBe(HYBRID_OUTBOUND_TLS_CURVES);
    expect(attempted).toEqual([HYBRID_OUTBOUND_TLS_CURVES]);
  });

  it("falls back to X25519 when the hybrid group is unavailable", () => {
    const attempted: string[] = [];
    const curves = chooseOutboundTlsCurves((value) => {
      attempted.push(value);
      if (value === HYBRID_OUTBOUND_TLS_CURVES) throw new Error("unsupported curve list");
    });

    expect(curves).toBe(CLASSICAL_OUTBOUND_TLS_CURVES);
    expect(attempted).toEqual([HYBRID_OUTBOUND_TLS_CURVES, CLASSICAL_OUTBOUND_TLS_CURVES]);
  });

  it("sets the Node HTTPS and TLS defaults to the validated preference", () => {
    expect(OUTBOUND_TLS_CURVES).toBe(HYBRID_OUTBOUND_TLS_CURVES);
    expect(tls.DEFAULT_ECDH_CURVE).toBe(OUTBOUND_TLS_CURVES);
    expect(https.globalAgent.options.ecdhCurve).toBe(OUTBOUND_TLS_CURVES);
  });
});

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
  it("includes prime curves after the preferred hybrid and classical groups", () => {
    expect(HYBRID_OUTBOUND_TLS_CURVES).toBe("X25519MLKEM768:X25519:P-256:P-384");
    expect(CLASSICAL_OUTBOUND_TLS_CURVES).toBe("X25519:P-256:P-384");
  });

  it("prefers the hybrid group before classical curves when supported", () => {
    const attempted: string[] = [];
    const curves = chooseOutboundTlsCurves((value) => attempted.push(value));

    expect(curves).toBe(HYBRID_OUTBOUND_TLS_CURVES);
    expect(attempted).toEqual([HYBRID_OUTBOUND_TLS_CURVES]);
  });

  it("falls back to X25519 and prime curves when the hybrid group is unavailable", () => {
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

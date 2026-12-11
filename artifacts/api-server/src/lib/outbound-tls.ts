import https from "node:https";
import tls from "node:tls";

export const HYBRID_OUTBOUND_TLS_CURVES = "X25519MLKEM768:X25519:P-256:P-384";
export const CLASSICAL_OUTBOUND_TLS_CURVES = "X25519:P-256:P-384";

export function chooseOutboundTlsCurves(
  validate: (curves: string) => void,
): string {
  try {
    validate(HYBRID_OUTBOUND_TLS_CURVES);
    return HYBRID_OUTBOUND_TLS_CURVES;
  } catch {
    validate(CLASSICAL_OUTBOUND_TLS_CURVES);
    return CLASSICAL_OUTBOUND_TLS_CURVES;
  }
}

export const OUTBOUND_TLS_CURVES = chooseOutboundTlsCurves((curves) => {
  tls.createSecureContext({ ecdhCurve: curves });
});

// Apply the preference to Node HTTPS clients. Node's built-in fetch/Undici also
// uses the TLS default; custom Undici dispatchers receive the same curve list.
tls.DEFAULT_ECDH_CURVE = OUTBOUND_TLS_CURVES;
https.globalAgent.options.ecdhCurve = OUTBOUND_TLS_CURVES;

console.info(`[TLS] Outbound key exchange curve preference: ${OUTBOUND_TLS_CURVES}`);

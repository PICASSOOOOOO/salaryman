// Small helpers for the sign-in form: tidy what people type or autofill, and turn the
// browser's raw passkey errors into plain sentences with a next step.

/**
 * Trim, lowercase and repair the common doubled domain that autofill and suggestion bars
 * produce ("a@gmail.com@gmail.com" becomes "a@gmail.com"). Anything else is left for the
 * server to accept or reject.
 */
export function cleanEmail(value: string): string {
  const compact = value.replace(/\s+/g, "").toLowerCase();
  const parts = compact.split("@");
  if (parts.length > 2 && parts.slice(2).every((part) => part === parts[1])) {
    return `${parts[0]}@${parts[1]}`;
  }
  return compact;
}

export const EMAIL_CODE_NEXT_STEP = "Use the email code below instead: type your email and tap EMAIL ME A CODE.";

/** A passkey step failed in the browser. Say what happened and where to go next. */
export function describePasskeyError(error: unknown, action: "sign-in" | "setup"): string {
  const name = typeof error === "object" && error !== null && "name" in error
    ? String((error as { name?: unknown }).name)
    : "";
  const message = error instanceof Error ? error.message : "";
  const next = action === "sign-in" ? ` ${EMAIL_CODE_NEXT_STEP}` : " You can continue without a passkey and add one later.";

  if (name === "NotAllowedError" || name === "AbortError" || /timed out|not allowed|cancel/i.test(message)) {
    return `The passkey step was cancelled, timed out, or no passkey is saved on this device.${next}`;
  }
  if (name === "InvalidStateError") {
    return "A passkey for this account is already saved on this device. You can continue.";
  }
  if (name === "NotSupportedError" || name === "SecurityError" || /webauthn|publickey/i.test(message)) {
    return `This browser can't use a passkey here.${next}`;
  }
  // Server messages are already written for people; browser internals and links are not.
  if (message && !/https?:\/\//i.test(message)) return message;
  return `The passkey step didn't finish.${next}`;
}

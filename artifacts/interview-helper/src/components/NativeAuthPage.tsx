import { startAuthentication, startRegistration } from "@simplewebauthn/browser";
import { cleanEmail, describePasskeyError } from "../lib/auth-input";
import type {
  PublicKeyCredentialCreationOptionsJSON as BrowserCreationOptions,
  PublicKeyCredentialRequestOptionsJSON as BrowserRequestOptions,
} from "@simplewebauthn/browser";
import { useEffect, useMemo, useState } from "react";
import { useLocation } from "wouter";
import { useAuth } from "@/hooks/use-auth";
import { apiUrl } from "@/lib/api-client";
import { sanitizeReturnPath } from "@/lib/safe-path";

const basePath = import.meta.env.BASE_URL.replace(/\/+$/, "");

type AuthConfig = {
  replitFallbackEnabled: boolean;
  googleEnabled: boolean;
};

async function postJson<T>(path: string, body?: unknown): Promise<T> {
  const response = await fetch(apiUrl(path), {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body ?? {}),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "Sign-in could not be completed.");
  return data as T;
}

export function NativeAuthPage() {
  const { isAuthenticated, isLoading, logout } = useAuth();
  const [location] = useLocation();
  const pathname = location.split("?")[0];
  const params = useMemo(() => new URLSearchParams(window.location.search), [location]);
  const returnTo = sanitizeReturnPath(params.get("returnTo")) ?? "/";
  const isSignOut = pathname === "/sign-out";
  const wantsPasskeySetup = params.get("setupPasskey") === "1";
  const [config, setConfig] = useState<AuthConfig>({ replitFallbackEnabled: false, googleEnabled: false });
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const [passkeys, setPasskeys] = useState<Array<{ id: string; name: string | null }>>([]);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (isSignOut) {
      logout(returnTo);
      return;
    }
    let cancelled = false;
    fetch(apiUrl("/api/auth/config"), { credentials: "include" })
      .then((response) => response.json())
      .then((data) => {
        if (!cancelled) {
          setConfig({
            replitFallbackEnabled: data.replitFallbackEnabled === true,
            googleEnabled: data.googleEnabled === true,
          });
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [isSignOut, logout, returnTo]);

  useEffect(() => {
    if (isLoading || !isAuthenticated || isSignOut) return;
    if (!wantsPasskeySetup) {
      window.location.replace(returnTo);
      return;
    }
    fetch(apiUrl("/api/auth/native/passkey"), { credentials: "include" })
      .then((response) => response.json())
      .then((data) => {
        const current = Array.isArray(data.passkeys) ? data.passkeys : [];
        setPasskeys(current);
        if (current.length > 0) window.location.replace(returnTo);
      })
      .catch(() => setMessage("Passkey setup is unavailable right now."));
  }, [isAuthenticated, isLoading, isSignOut, returnTo, wantsPasskeySetup]);

  async function requestCode(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      const tidy = cleanEmail(email);
      setEmail(tidy);
      await postJson("/api/auth/native/email/request", { email: tidy, returnTo });
      setSent(true);
      setMessage("Check your inbox for your six-digit sign-in code.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Sign-in email could not be sent.");
    } finally {
      setBusy(false);
    }
  }

  async function verifyCode(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      await postJson("/api/auth/native/email/verify", { email: cleanEmail(email), code: code.replace(/\s+/g, ""), returnTo });
      const destination = wantsPasskeySetup ? returnTo : `${basePath}/sign-in?setupPasskey=1&returnTo=${encodeURIComponent(returnTo)}`;
      window.location.replace(destination);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "The code could not be verified.");
    } finally {
      setBusy(false);
    }
  }

  async function signInWithPasskey() {
    setBusy(true);
    setMessage("");
    try {
      const options = await postJson<BrowserRequestOptions>(
        "/api/auth/native/passkey/login/options",
      );
      const response = await startAuthentication({ optionsJSON: options });
      await postJson("/api/auth/native/passkey/login/verify", {
        response,
        challenge: options.challenge,
        returnTo,
      });
      window.location.replace(returnTo);
    } catch (error) {
      setMessage(describePasskeyError(error, "sign-in"));
      // Guide the person to the way that works: put the cursor in the email box.
      window.setTimeout(() => document.getElementById("auth-email")?.focus(), 0);
    } finally {
      setBusy(false);
    }
  }

  async function addPasskey() {
    setBusy(true);
    setMessage("");
    try {
      const result = await postJson<{ options: BrowserCreationOptions }>(
        "/api/auth/native/passkey/register/options",
      );
      const response = await startRegistration({ optionsJSON: result.options });
      await postJson("/api/auth/native/passkey/register/verify", {
        response,
        challenge: result.options.challenge,
      });
      window.location.replace(returnTo);
    } catch (error) {
      setMessage(describePasskeyError(error, "setup"));
    } finally {
      setBusy(false);
    }
  }

  if (isLoading || (isAuthenticated && !wantsPasskeySetup)) {
    return <main className="grid min-h-[100dvh] place-items-center bg-[#FFFAF0] px-5 text-sm text-black/60">Loading SALARYMAN sign-in…</main>;
  }

  if (isAuthenticated && wantsPasskeySetup) {
    return (
      <main className="grid min-h-[100dvh] place-items-center bg-[#FFFAF0] px-4 py-8 text-black">
        <section className="w-full max-w-md border border-black/15 bg-[#FFFCF5] p-6 sm:p-8">
          <p className="mb-2 text-xs font-bold uppercase tracking-[0.2em]">SALARYMAN ACCESS</p>
          <h1 className="text-2xl font-semibold">Add a passkey?</h1>
          <p className="mt-3 text-sm leading-6 text-black/65">Use your device’s fingerprint, face, or screen lock for faster sign-in.</p>
          {message && <p role="status" className="mt-4 text-sm text-red-700">{message}</p>}
          <button disabled={busy} onClick={() => void addPasskey()} className="mt-6 w-full border border-black bg-black px-4 py-3 text-sm font-semibold text-white disabled:opacity-50">
            {busy ? "WORKING…" : "ADD PASSKEY"}
          </button>
          <button onClick={() => window.location.replace(returnTo)} className="mt-3 w-full px-4 py-2 text-sm underline underline-offset-4">Continue without a passkey</button>
        </section>
      </main>
    );
  }

  const googleHref = `${apiUrl("/api/auth/native/google/start")}?returnTo=${encodeURIComponent(returnTo)}`;
  const replitHref = `${apiUrl("/api/login")}?provider=replit&returnTo=${encodeURIComponent(returnTo)}`;
  return (
    <main
      className="grid min-h-[100dvh] place-items-center bg-[#FFFAF0] px-4 text-black"
      style={{ paddingTop: "max(2rem, calc(env(safe-area-inset-top, 0px) + 1rem))", paddingBottom: "max(2rem, calc(env(safe-area-inset-bottom, 0px) + 1rem))" }}
    >
      {/* Keeps page content from sliding under the iPhone status bar when the keyboard scrolls the page. */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-x-0 top-0 z-50 bg-[#FFFAF0]" style={{ height: "env(safe-area-inset-top, 0px)" }} />
      <section className="w-full max-w-md border border-black/15 bg-[#FFFCF5] p-6 sm:p-8">
        <a href={`${basePath}/`} className="font-mono text-xs tracking-[0.2em]">SALARYMAN</a>
        <h1 className="mt-7 text-2xl font-semibold">Sign in</h1>
        <p className="mt-2 text-sm text-black/65">Use your email or a passkey. Your existing account stays the same.</p>

        {config.googleEnabled && (
          <a href={googleHref} className="mt-6 block w-full border border-black px-4 py-3 text-center text-sm font-semibold">Continue with Google</a>
        )}
        <button type="button" disabled={busy} onClick={() => void signInWithPasskey()} className="mt-3 w-full border border-black px-4 py-3 text-sm font-semibold disabled:opacity-50">
          Sign in with a passkey
        </button>

        <div className="my-6 flex items-center gap-3 text-xs text-black/45"><span className="h-px flex-1 bg-black/15" />OR EMAIL<span className="h-px flex-1 bg-black/15" /></div>
        <form onSubmit={sent ? verifyCode : requestCode} className="space-y-3">
          <label className="block text-xs font-semibold uppercase tracking-wide" htmlFor="auth-email">Email address</label>
          <input id="auth-email" type="email" inputMode="email" autoComplete="email" autoCapitalize="none" autoCorrect="off" spellCheck={false} required value={email} onChange={(event) => setEmail(event.target.value)} onBlur={() => setEmail((current) => cleanEmail(current))} className="w-full border border-black/25 bg-white px-3 py-3 text-base" />
          {sent && (
            <>
              <label className="block pt-2 text-xs font-semibold uppercase tracking-wide" htmlFor="auth-code">Six-digit sign-in code</label>
              <input id="auth-code" autoFocus inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required value={code} onChange={(event) => setCode(event.target.value)} className="w-full border border-black/25 bg-white px-3 py-3 text-base tracking-[0.35em]" />
              <button
                type="button"
                data-testid="button-paste-code"
                onClick={async () => {
                  try {
                    const text = await navigator.clipboard.readText();
                    const match = text.match(/\b(\d{6})\b/);
                    if (match) setCode(match[1]);
                    else setMessage("No six-digit code found on your clipboard. Copy the code from your email first.");
                  } catch {
                    setMessage("Couldn't read your clipboard. Type the code instead.");
                  }
                }}
                className="w-full border border-black/25 px-4 py-2 text-xs font-semibold uppercase tracking-wide"
              >
                Paste code from clipboard
              </button>
            </>
          )}
          {message && <p role="status" className="text-sm text-black/70">{message}</p>}
          <button disabled={busy} type="submit" className="w-full border border-black bg-black px-4 py-3 text-sm font-semibold text-white disabled:opacity-50">
            {busy ? "WORKING…" : sent ? "VERIFY CODE" : "EMAIL ME A CODE"}
          </button>
          {sent && <button type="button" onClick={() => { setSent(false); setCode(""); setMessage(""); }} className="w-full py-2 text-sm underline underline-offset-4">Use another email</button>}
        </form>
        {config.replitFallbackEnabled && (
          <p className="mt-6 text-center text-xs text-black/55">Having trouble? <a className="underline underline-offset-4" href={replitHref}>Use alternate sign-in</a></p>
        )}
      </section>
    </main>
  );
}

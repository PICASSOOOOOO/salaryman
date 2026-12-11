import { useEffect, useRef, useState } from "react";
import { ClerkProvider, SignIn, SignUp, useAuth as useClerkAuth } from "@clerk/react";

const basePath = (import.meta.env.BASE_URL || "/").replace(/\/+$/, "");

interface ClerkAuthBridgeProps {
  mode: "sign-in" | "sign-up" | "sign-out";
  publishableKey: string;
  returnTo: string;
}

function ClerkSessionExchange({
  mode,
  returnTo,
}: {
  mode: "sign-in" | "sign-up" | "sign-out";
  returnTo: string;
}) {
  const { isLoaded, isSignedIn, getToken, signOut } = useClerkAuth();
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const startedRef = useRef(false);

  useEffect(() => {
    if (!isLoaded || startedRef.current) return;

    if (mode === "sign-out") {
      startedRef.current = true;
      setStatusMessage("Signing out…");
      Promise.resolve(isSignedIn ? signOut() : undefined)
        .catch(() => {})
        .finally(() => {
          window.location.replace(returnTo);
        });
      return;
    }

    if (!isSignedIn) return;
    startedRef.current = true;
    setStatusMessage("Completing sign-in…");
    setErrorMessage(null);

    (async () => {
      try {
        const token = await getToken();
        if (!token) {
          throw new Error("Could not obtain a Clerk session token.");
        }
        const res = await fetch(`${basePath}/api/auth/clerk/exchange`, {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ token, returnTo }),
        });
        const data = (await res.json().catch(() => ({}))) as {
          error?: string;
          returnTo?: string;
        };
        if (!res.ok) {
          throw new Error(data.error || `Sign-in failed (HTTP ${res.status}).`);
        }
        window.location.replace(data.returnTo || returnTo);
      } catch (err) {
        startedRef.current = false;
        setStatusMessage(null);
        setErrorMessage(err instanceof Error ? err.message : "Unable to complete sign-in.");
      }
    })();
  }, [getToken, isLoaded, isSignedIn, mode, returnTo, signOut]);

  if (mode === "sign-out") {
    return (
      <div className="w-full max-w-md border border-black/10 bg-[#FFFCF5] p-8 text-center">
        <p className="mb-2 text-sm font-bold uppercase tracking-[0.2em]">SALARYMAN ACCESS</p>
        <p className="text-sm text-black/60">{statusMessage || "Signing out…"}</p>
      </div>
    );
  }

  if (statusMessage) {
    return (
      <div className="w-full max-w-md border border-black/10 bg-[#FFFCF5] p-8 text-center">
        <p className="mb-2 text-sm font-bold uppercase tracking-[0.2em]">SALARYMAN ACCESS</p>
        <p className="text-sm text-black/60">{statusMessage}</p>
      </div>
    );
  }

  if (errorMessage) {
    return (
      <div className="w-full max-w-md border border-black/10 bg-[#FFFCF5] p-8 text-center">
        <p className="mb-2 text-sm font-bold uppercase tracking-[0.2em]">SIGN-IN ERROR</p>
        <p className="mb-5 text-sm text-black/70">{errorMessage}</p>
        <button
          type="button"
          onClick={() => {
            setErrorMessage(null);
            window.location.reload();
          }}
          className="inline-block border border-black bg-black px-6 py-3 text-xs font-bold uppercase tracking-widest text-white"
        >
          TRY AGAIN
        </button>
      </div>
    );
  }

  const signInPath = `${basePath}/sign-in`;
  const signUpPath = `${basePath}/sign-up`;

  return (
    <div className="flex w-full justify-center">
      {mode === "sign-up" ? (
        <SignUp routing="path" path={signUpPath} signInUrl={signInPath} />
      ) : (
        <SignIn routing="path" path={signInPath} signUpUrl={signUpPath} />
      )}
    </div>
  );
}

export default function ClerkAuthBridge({
  mode,
  publishableKey,
  returnTo,
}: ClerkAuthBridgeProps) {
  return (
    <ClerkProvider publishableKey={publishableKey}>
      <ClerkSessionExchange mode={mode} returnTo={returnTo} />
    </ClerkProvider>
  );
}

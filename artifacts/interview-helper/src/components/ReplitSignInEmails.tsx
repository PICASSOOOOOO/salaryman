import { useCallback, useEffect, useMemo, useState } from "react";
import { Link2, Loader2, Trash2 } from "lucide-react";
import { apiFetch, apiUrl } from "@/lib/api-client";

interface LinkedSignInEmail {
  id: string;
  email: string;
}

interface SignInEmailsResponse {
  primaryEmail: string | null;
  linkedEmails: LinkedSignInEmail[];
  maxEmails: number;
  remainingSlots: number;
}

const LINK_ERROR_MESSAGES: Record<string, string> = {
  account_unavailable: "Your primary sign-in email could not be loaded.",
  email_unverified: "That Replit account did not provide a verified email.",
  email_already_linked: "That email is already linked to this account.",
  email_in_use: "That email is already attached to another SALARYMAN account.",
  identity_in_use: "That Replit account is linked to another SALARYMAN account.",
  limit_reached: "This account already has three sign-in emails.",
  login_required: "Sign in again before linking another account.",
  same_identity: "Sign in with a different Replit account to add another email.",
  session_expired: "Your SALARYMAN session expired. Sign in again and retry.",
};

function initialNotice(): { kind: "success" | "error"; text: string } | null {
  const params = new URLSearchParams(window.location.search);
  if (params.has("replit_email_linked")) {
    return { kind: "success", text: "The Replit sign-in was linked." };
  }
  const error = params.get("replit_email_error");
  return error
    ? { kind: "error", text: LINK_ERROR_MESSAGES[error] ?? "Could not link that Replit account." }
    : null;
}

export default function ReplitSignInEmails() {
  const [data, setData] = useState<SignInEmailsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [notice, setNotice] = useState(initialNotice);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const response = await apiFetch("/api/auth/replit/emails", {
        skipSessionExpiryRedirect: true,
      });
      if (!response.ok) throw new Error("Unable to load sign-in emails");
      setData((await response.json()) as SignInEmailsResponse);
    } catch {
      setNotice({ kind: "error", text: "Could not load sign-in email settings." });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const connectHref = useMemo(
    () => apiUrl("/api/auth/replit/connect?returnTo=%2Fprofile"),
    [],
  );

  const removeEmail = async (email: LinkedSignInEmail) => {
    if (!window.confirm(`Remove ${email.email} as a SALARYMAN sign-in?`)) return;
    setRemovingId(email.id);
    setNotice(null);
    try {
      const response = await apiFetch(
        `/api/auth/replit/emails/${encodeURIComponent(email.id)}`,
        { method: "DELETE" },
      );
      if (!response.ok) {
        setNotice({ kind: "error", text: "Could not remove that sign-in." });
        return;
      }
      const result = await response.json() as { sessionEnded?: boolean };
      if (result.sessionEnded) {
        window.location.assign(apiUrl("/api/logout?returnTo=%2Fprofile"));
        return;
      }
      setNotice({ kind: "success", text: "The sign-in was removed." });
      await load();
    } catch {
      setNotice({ kind: "error", text: "Could not remove that sign-in." });
    } finally {
      setRemovingId(null);
    }
  };

  return (
    <section
      aria-label="Sign-in emails"
      className="mt-3 border-t border-black/20 pt-3 text-black"
    >
      <div className="mb-2 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h4 className="text-[10px] font-bold uppercase tracking-widest">Sign-in emails</h4>
          <p className="mt-1 text-[10px] leading-4 text-black/60">
            Link up to three verified Replit sign-ins to this account.
          </p>
        </div>
        {!loading && data && (
          <span
            aria-label={`${data.remainingSlots} sign-in slots remaining`}
            className="shrink-0 border border-black/30 px-1.5 py-1 font-mono text-[9px]"
          >
            {data.remainingSlots} LEFT
          </span>
        )}
      </div>

      {loading ? (
        <div className="flex items-center gap-2 py-2 text-[10px] text-black/60">
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
          Loading sign-in emails…
        </div>
      ) : data ? (
        <>
          <div className="space-y-1.5">
            {data.primaryEmail && (
              <div className="flex min-w-0 items-center justify-between gap-2 border border-black/20 bg-white px-2 py-2">
                <span className="min-w-0 break-all text-[11px]">{data.primaryEmail}</span>
                <span className="shrink-0 font-mono text-[8px] font-bold tracking-widest text-black/55">
                  PRIMARY
                </span>
              </div>
            )}
            {data.linkedEmails.map((email) => (
              <div
                key={email.id}
                className="flex min-w-0 items-center justify-between gap-2 border border-black/20 bg-white px-2 py-2"
              >
                <span className="min-w-0 break-all text-[11px]">{email.email}</span>
                <button
                  type="button"
                  aria-label={`Remove ${email.email}`}
                  disabled={removingId === email.id}
                  onClick={() => void removeEmail(email)}
                  className="flex min-h-8 shrink-0 items-center gap-1 border border-black/30 px-2 text-[9px] font-bold uppercase tracking-wide disabled:opacity-50"
                >
                  {removingId === email.id
                    ? <Loader2 className="h-3 w-3 animate-spin" />
                    : <Trash2 className="h-3 w-3" />}
                  Remove
                </button>
              </div>
            ))}
          </div>

          {data.remainingSlots > 0 && (
            <a
              href={connectHref}
              target="_top"
              rel="noreferrer"
              className="mt-2 inline-flex min-h-10 items-center gap-2 border border-black bg-[#fffaf0] px-3 text-[10px] font-bold uppercase tracking-widest hover:bg-black/5"
            >
              <Link2 className="h-3.5 w-3.5" />
              Add sign-in
            </a>
          )}
          <p className="mt-2 text-[9px] leading-4 text-black/55">
            Add another Replit account, not a mailbox alias. All linked sign-ins open this same SALARYMAN account.
          </p>
        </>
      ) : (
        <p className="text-[10px] text-black/60">Sign-in email settings are unavailable.</p>
      )}

      {notice && (
        <p
          role="status"
          className={`mt-2 text-[10px] leading-4 ${notice.kind === "error" ? "text-red-700" : "text-emerald-800"}`}
        >
          {notice.text}
        </p>
      )}
    </section>
  );
}

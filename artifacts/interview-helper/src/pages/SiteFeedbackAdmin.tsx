import { useEffect, useState } from "react";
import { Redirect } from "wouter";
import { Loader2, MessageSquare, Star } from "lucide-react";
import { apiFetch } from "@/lib/api-client";
import { SignInPage } from "@/components/SignInPrompt";
import { useAuth } from "@/hooks/use-auth";
import { usePlan } from "@/hooks/use-plan";

interface Entry {
  id: number;
  uses: string;
  rating: number | null;
  message: string;
  name: string | null;
  email: string | null;
  version: string | null;
  pageUrl: string | null;
  createdAt: string;
}

const USES: Record<string, string> = { regularly: "Uses regularly", once: "Tried it once", looking: "Just looking" };

// Read-only list of public /feedback submissions, newest first. Owner only.
// Every field renders as plain text: React escapes it, nothing goes through innerHTML.
export default function SiteFeedbackAdmin() {
  const { isAuthenticated } = useAuth();
  const { isOwner, loading: planLoading } = usePlan();
  const [entries, setEntries] = useState<Entry[] | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!isOwner) return;
    apiFetch("/api/site-feedback")
      .then(async (r) => { if (!r.ok) throw new Error("Could not load feedback."); return r.json(); })
      .then((body) => setEntries(body.feedback ?? []))
      .catch((e: Error) => setError(e.message));
  }, [isOwner]);

  if (!isAuthenticated) return <SignInPage context="Sign in to read feedback." />;
  if (planLoading) return <div className="flex justify-center py-16"><Loader2 className="h-5 w-5 animate-spin" /></div>;
  if (!isOwner) return <Redirect to="/profile" />;

  return (
    <main className="min-h-[100dvh] bg-[#FAFAF7] px-4 py-8 text-black sm:px-8">
      <div className="mx-auto max-w-4xl">
        <header className="mb-6 flex items-center gap-3 border-b border-black pb-4">
          <MessageSquare className="h-5 w-5" />
          <div>
            <h1 className="font-mono text-lg font-bold uppercase tracking-[0.14em]">Site feedback</h1>
            <p className="font-mono text-[10px] uppercase tracking-widest text-black/55">From the public feedback page, newest first</p>
          </div>
        </header>

        {error ? (
          <p className="border border-black p-8 text-center text-sm">{error}</p>
        ) : !entries ? (
          <div className="flex justify-center py-16"><Loader2 className="h-5 w-5 animate-spin" /></div>
        ) : entries.length === 0 ? (
          <p className="border border-black p-8 text-center font-mono text-xs uppercase tracking-widest text-black/55">No feedback yet.</p>
        ) : (
          <div className="space-y-2">
            {entries.map((entry) => (
              <article key={entry.id} className="border border-black bg-white p-4">
                <div className="mb-2 flex flex-wrap items-center gap-2 font-mono text-[9px] font-bold uppercase tracking-widest">
                  <span className="border border-black px-1.5 py-0.5">{USES[entry.uses] ?? entry.uses}</span>
                  {entry.rating && (
                    <span className="flex items-center gap-0.5" aria-label={`${entry.rating} of 5 stars`}>
                      {Array.from({ length: entry.rating }, (_, i) => <Star key={i} className="h-3 w-3 fill-black" />)}
                    </span>
                  )}
                  <span className="text-black/45">{new Date(entry.createdAt).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" })}</span>
                  {entry.version && <span className="text-black/45">{entry.version}</span>}
                </div>
                <p className="whitespace-pre-wrap text-sm leading-relaxed text-black/80">{entry.message}</p>
                {(entry.name || entry.email || entry.pageUrl) && (
                  <p className="mt-3 border-t border-black/15 pt-2 font-mono text-[10px] text-black/60">
                    {[entry.name, entry.email, entry.pageUrl].filter(Boolean).join(" · ")}
                  </p>
                )}
              </article>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}

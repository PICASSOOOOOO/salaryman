import { useState, type FormEvent } from "react";
import { Star } from "lucide-react";
import { AppBrand } from "@/components/AppBrand";
import { apiFetch } from "@/lib/api-client";
import { GOOGLE_PLACE_ID } from "./release";

const USES = [
  { value: "regularly", label: "Yes, regularly" },
  { value: "once", label: "Tried it once" },
  { value: "looking", label: "Just looking" },
];
const MAX_MESSAGE = 2000;
const VERSION = `ALPHA ${typeof __BUILD_LABEL__ !== "undefined" ? __BUILD_LABEL__ : "DEV"}`;

const label = "mb-2 block font-mono text-[10px] font-bold uppercase tracking-widest";
const input = "w-full border border-black bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-black/30";
const button = "inline-flex items-center gap-2 border border-black px-4 py-2 font-mono text-[10px] font-bold uppercase tracking-widest hover:bg-black/5";

export default function FeedbackPage() {
  const [uses, setUses] = useState("");
  const [rating, setRating] = useState(0);
  const [message, setMessage] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [website, setWebsite] = useState(""); // honeypot
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setSending(true);
    setError("");
    try {
      const response = await apiFetch("/api/site-feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          uses, rating: rating || null, message, name, email, website,
          version: VERSION, pageUrl: window.location.href, submittedAt: new Date().toISOString(),
        }),
        skipSessionExpiryRedirect: true,
      });
      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        throw new Error(body.error || "Something went wrong. Try again.");
      }
      setSent(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong. Try again.");
    } finally {
      setSending(false);
    }
  };

  return (
    <main className="min-h-[100dvh] bg-[#FAFAF7] px-4 py-8 text-black sm:px-8">
      <div className="mx-auto max-w-xl">
        <header className="mb-8 border-b border-black pb-4"><AppBrand /></header>

        <h1 className="font-mono text-lg font-bold uppercase tracking-[0.14em]">Tell us what you think</h1>
        <p className="mt-3 text-sm leading-relaxed text-black/75">
          salaryman is in alpha. We're still building and testing, and things will break. Honestly, we just want to know:
          does anyone actually use this thing? And do you like it? Good, bad or weird, tell us.
        </p>

        {sent ? (
          <p role="status" className="mt-8 border border-black bg-white p-6 text-center font-mono text-sm font-bold uppercase tracking-widest">
            Thanks, we read every one.
          </p>
        ) : (
          <form onSubmit={submit} className="mt-8 space-y-6">
            <fieldset>
              <legend className={label}>Do you use salaryman?</legend>
              <div className="flex flex-wrap gap-2">
                {USES.map((option) => (
                  <label key={option.value} className={`${button} cursor-pointer ${uses === option.value ? "bg-black text-white hover:bg-black" : ""}`}>
                    <input type="radio" name="uses" value={option.value} checked={uses === option.value} onChange={() => setUses(option.value)} required className="sr-only" />
                    {option.label}
                  </label>
                ))}
              </div>
            </fieldset>

            <fieldset>
              <legend className={label}>Do you like it? <span className="font-normal normal-case tracking-normal text-black/50">(optional)</span></legend>
              <div className="flex gap-1">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button key={n} type="button" aria-label={`${n} star${n > 1 ? "s" : ""}`} aria-pressed={rating === n}
                    onClick={() => setRating(rating === n ? 0 : n)} className="p-1">
                    <Star className={`h-6 w-6 ${n <= rating ? "fill-black" : "text-black/30"}`} />
                  </button>
                ))}
              </div>
            </fieldset>

            <div>
              <label htmlFor="fb-message" className={label}>What should we fix or add?</label>
              <textarea id="fb-message" required maxLength={MAX_MESSAGE} rows={6} value={message}
                onChange={(e) => setMessage(e.target.value)} className={input} />
              <p className="mt-1 text-right font-mono text-[10px] text-black/50">{message.length}/{MAX_MESSAGE}</p>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="fb-name" className={label}>Name <span className="font-normal normal-case tracking-normal text-black/50">(optional)</span></label>
                <input id="fb-name" maxLength={200} value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" className={input} />
              </div>
              <div>
                <label htmlFor="fb-email" className={label}>Email <span className="font-normal normal-case tracking-normal text-black/50">(optional)</span></label>
                <input id="fb-email" type="email" maxLength={320} value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" className={input} />
              </div>
            </div>
            <p className="-mt-3 text-xs text-black/50">Only used if we reply to you.</p>

            {/* Honeypot: hidden from people, filled in by bots. */}
            <div aria-hidden="true" className="absolute -left-[9999px] h-px w-px overflow-hidden">
              <label htmlFor="fb-website">Website</label>
              <input id="fb-website" tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} />
            </div>

            {error && <p role="alert" className="text-sm text-red-700">{error}</p>}

            <button type="submit" disabled={sending || !uses || !message.trim()} className={`${button} bg-black text-white hover:bg-black/85 disabled:opacity-40`}>
              {sending ? "Sending…" : "Send feedback"}
            </button>
          </form>
        )}

        <section className="mt-10 border-t border-black/20 pt-6">
          <h2 className={label}>Want to say it publicly?</h2>
          <div className="flex flex-wrap gap-2">
            <a href="https://www.trustpilot.com/evaluate/salaryman.io" target="_blank" rel="noopener" className={button}>Trustpilot</a>
            {GOOGLE_PLACE_ID && (
              <a href={`https://search.google.com/local/writereview?placeid=${encodeURIComponent(GOOGLE_PLACE_ID)}`} target="_blank" rel="noopener" className={button}>Google</a>
            )}
          </div>
        </section>
      </div>
    </main>
  );
}

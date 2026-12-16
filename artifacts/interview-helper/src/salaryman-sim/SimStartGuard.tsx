import { useEffect, useState, type ReactNode } from "react";

const SIM_ROOT = ['salaryman-sim-widget', 'salaryman-sim-character-select', 'salaryman-sim-intro', 'salaryman-sim-kit', 'salaryman-sim-work'].map((id) => `[data-testid="${id}"]`).join(",");

/** Collects the last few startup errors so the fallback can show a real reason. */
export function describeStartProblem(errors: string[], hasWebGL: boolean): string {
  const lines = errors.slice(-3);
  if (!hasWebGL) lines.push("Graphics (WebGL) is not available in this browser window.");
  return lines.length > 0 ? lines.join("\n") : "The sim did not appear and no error was reported.";
}

/**
 * Safety net: if the sim has not appeared a few seconds after opening,
 * show a clear message with the reason and a way forward instead of a blank page.
 */
export function SimStartGuard({ children }: { children: ReactNode }) {
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    const errors: string[] = [];
    const onError = (e: ErrorEvent) => errors.push(e.message || "Script error");
    const onRejection = (e: PromiseRejectionEvent) => {
      const reason = e.reason as { message?: string } | string | undefined;
      errors.push(typeof reason === "string" ? reason : reason?.message ?? "Unhandled rejection");
    };
    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onRejection);

    const started = Date.now();
    const timer = window.setInterval(() => {
      const present = Boolean(document.querySelector(SIM_ROOT));
      if (present) {
        setProblem(null);
      } else if (Date.now() - started > 5000) {
        let hasWebGL = false;
        try {
          hasWebGL = Boolean(document.createElement("canvas").getContext("webgl2") ?? document.createElement("canvas").getContext("webgl"));
        } catch {
          hasWebGL = false;
        }
        setProblem(describeStartProblem(errors, hasWebGL));
      }
    }, 1000);

    return () => {
      window.clearInterval(timer);
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onRejection);
    };
  }, []);

  return (
    <>
      {children}
      {problem && (
        <main
          data-testid="salaryman-sim-problem"
          className="salaryman-sim fixed inset-0 z-[90] flex flex-col items-center justify-center gap-4 bg-black px-6 text-center font-mono text-[#ffb347]"
        >
          <div className="text-lg tracking-widest">THE SIM COULD NOT START</div>
          <pre className="max-w-md whitespace-pre-wrap break-words text-xs text-[#53b96d]">{problem}</pre>
          <div className="flex gap-3">
            <button type="button" className="border border-[#ffb347] px-4 py-2" onClick={() => window.location.reload()}>
              RELOAD
            </button>
            <button type="button" className="border border-[#ffb347] px-4 py-2" onClick={() => { window.location.href = "/"; }}>
              BACK TO THE OFFICE
            </button>
          </div>
          <div className="text-[10px] opacity-60">Still stuck? Screenshot this screen and send it over.</div>
        </main>
      )}
    </>
  );
}

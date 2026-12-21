/**
 * [SIMPLE] Stealing as a turn (user, Dec 21: "fighting and stealing ... more like a turn based classic RPG" on phones).
 * Sneak up to someone and the choice is laid out with its odds: LIFT, DISTRACT FIRST (once), or WALK AWAY.
 * The same rules as desktop decide what happens (notice odds, witnesses, security).
 */
export type LiftMove = "lift" | "distract" | "leave";
export function LiftPanel(props: { name: string; cleanPct: number; witnesses: number; distracted: boolean; log: string | null; onMove: (m: LiftMove) => void }) {
  const dark = { background: "#0b0906", border: "1px solid #6b4f24" } as const;
  const moves: Array<[LiftMove, string, boolean]> = [
    ["lift", `LIFT · ${props.cleanPct}% CLEAN`, true],
    ["distract", props.distracted ? "DISTRACTED" : "DISTRACT FIRST", !props.distracted],
    ["leave", "WALK AWAY", true],
  ];
  return (
    <div data-testid="panel-lift" className="absolute inset-x-2 bottom-3 z-50 mx-auto max-w-md rounded-xl p-3 font-mono text-[#ffb347]" style={{ background: "#050403", border: "1px solid #b48cff" }}>
      <div className="flex items-baseline justify-between text-[12px] tracking-[0.25em]"><span className="text-[#b48cff]">{props.name.toUpperCase()}</span><span className="text-[10px] text-[#7d6a4a]">{props.witnesses ? `${props.witnesses} COULD SEE` : "NOBODY WATCHING"}</span></div>
      <div className="mt-2 min-h-[20px] text-[11px] leading-4 text-[#d6be8c]">{props.log ?? "Their pocket is right there."}</div>
      <div className="mt-2 grid grid-cols-2 gap-1.5">
        {moves.map(([m, label, on]) => (
          <button key={m} type="button" data-testid={`lift-${m}`} disabled={!on} onClick={() => props.onMove(m)}
            className={`rounded px-2 py-2.5 text-left text-[12px] tracking-[0.15em] ${m === "lift" ? "col-span-2" : ""}`} style={{ ...dark, opacity: on ? 1 : 0.45 }}>
            ▸ {label}
          </button>
        ))}
      </div>
    </div>
  );
}

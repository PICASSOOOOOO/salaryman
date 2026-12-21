/**
 * [SIMPLE] The turn-based fight screen (user, Dec 21: a classic RPG's battle menu on phones, live action on desktop).
 * The map stays behind it; you pick one move a turn, then the other side takes theirs.
 */
export type BattleMove = "fight" | "guard" | "talk" | "item" | "run";
export function TurnBattle(props: {
  foe: string; foeHp: number; foeMax: number; foeWind: number; you: number; youMax: number;
  log: readonly string[]; theirTurn: boolean; talkPct: number; runPct: number; item: string | null;
  onMove: (m: BattleMove) => void;
}) {
  const bar = (v: number, max: number, color: string) => (
    <div className="h-2 w-full rounded" style={{ background: "#1a140c" }}><div className="h-2 rounded" style={{ width: `${Math.max(0, Math.min(1, v / Math.max(1, max))) * 100}%`, background: color }} /></div>
  );
  const dark = { background: "#0b0906", border: "1px solid #6b4f24" } as const;
  const moves: Array<[BattleMove, string]> = [["fight", "FIGHT"], ["guard", "GUARD"], ["talk", `TALK · ${props.talkPct}%`], ["item", props.item ? `ITEM · ${props.item}` : "ITEM · EMPTY HAND"], ["run", `RUN · ${props.runPct}%`]];
  return (
    <div data-testid="panel-turn-battle" className="absolute inset-x-2 bottom-3 z-50 mx-auto max-w-md rounded-xl p-3 font-mono text-[#ffb347]" style={{ background: "#050403", border: "1px solid #ff6a6a" }}>
      <div className="flex items-baseline justify-between text-[12px] tracking-[0.25em]"><span className="text-[#ff6a6a]">{props.foe.toUpperCase()}</span><span className="text-[10px] text-[#7d6a4a]">{props.foeWind > 0.7 ? "WINDED" : ""}</span></div>
      {bar(props.foeHp, props.foeMax, "#ff6a6a")}
      <div className="mt-2 flex items-baseline justify-between text-[12px] tracking-[0.25em]"><span>YOU</span><span className="text-[10px] text-[#7d6a4a]">♥ {props.you.toFixed(2).replace(/\.?0+$/, "")}</span></div>
      {bar(props.you, props.youMax, "#ffb347")}
      <div className="mt-2 min-h-[44px] text-[11px] leading-4 text-[#d6be8c]">{props.log.slice(-3).map((l, i) => <div key={i}>{l}</div>)}</div>
      <div className="mt-2 grid grid-cols-2 gap-1.5">
        {moves.map(([m, label]) => (
          <button key={m} type="button" data-testid={`battle-${m}`} disabled={props.theirTurn} onClick={() => props.onMove(m)}
            className={`rounded px-2 py-2.5 text-left text-[12px] tracking-[0.15em] ${m === "fight" ? "col-span-2" : ""}`} style={{ ...dark, opacity: props.theirTurn ? 0.45 : 1 }}>
            ▸ {label}
          </button>
        ))}
      </div>
      {props.theirTurn && <div className="mt-1.5 text-center text-[10px] tracking-[0.3em] text-[#7d6a4a]">THEIR TURN…</div>}
    </div>
  );
}

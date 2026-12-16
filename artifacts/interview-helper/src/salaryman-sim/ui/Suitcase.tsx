import { AsciiFrame } from "./AsciiFrame";
import { pocketIcon } from "./TerminalLink";

type Pockets = { primary: string | null; secondary: string | null };

/**
 * SUITCASE: everything you own that isn't in your hands. Pick an item and send it to POCKETS (the two quick slots);
 * whatever was in that slot goes back into the case. Opens from the case button by the POCKETS, or the I key.
 */
export function Suitcase({ bag, pockets, extra, briefcase, onEquip, onStow, onClose }: { bag: readonly string[]; pockets: Pockets; extra: readonly (string | null)[]; briefcase: boolean; onEquip: (index: number, slot: number) => void; onStow: (slot: number) => void; onClose: () => void }) {
  const amber = "#ffb347";
  const btn = { background: "#05060a", color: amber, border: "1px solid #6b5433" } as const;
  // slots 1 and 2 are the POCKETS you see; a briefcase adds 3 to 6, hidden from the HUD and reached by number keys
  const slots: (string | null)[] = [pockets.primary, pockets.secondary, ...(briefcase ? extra : [])];
  return (
    <AsciiFrame modal title="SUITCASE" onClose={onClose} testId="panel-suitcase" className="absolute bottom-28 right-3 z-30 max-h-[60vh] w-[min(320px,calc(100vw-24px))] overflow-y-auto text-left">
      <div className="space-y-3 font-mono text-xs">
        <div className="text-[10px] tracking-[0.3em] text-[#a8864f]">IN YOUR HANDS</div>
        {slots.map((item, n) => (
          <div key={n} className="flex items-center gap-2">
            <span className="grid h-9 w-9 place-items-center rounded-full" style={{ background: "#000", border: `1px solid ${n < 2 ? amber : "#6b5433"}`, color: amber }}>{pocketIcon(item)}</span>
            <span className="flex-1 tracking-[0.15em]">{n + 1} · {item ?? "EMPTY"}</span>
            {item && <button type="button" data-testid={`button-stow-${n}`} className="px-2 py-1 tracking-[0.15em]" style={btn} onClick={() => onStow(n)}>PUT AWAY</button>}
          </div>
        ))}
        {!briefcase && <div className="text-[#a8864f]">CARRY A BRIEFCASE FOR FOUR MORE SLOTS (KEYS 3-6).</div>}
        <div className="text-[10px] tracking-[0.3em] text-[#a8864f]">IN THE CASE</div>
        {bag.length === 0 && <div className="text-[#a8864f]">EMPTY. BUY THINGS FROM VEND KING AND THE SHOPS.</div>}
        {bag.map((item, i) => (
          <div key={`${item}-${i}`} className="flex items-center gap-2" data-testid={`suitcase-item-${i}`}>
            <span className="grid h-9 w-9 place-items-center rounded-full" style={{ background: "#000", border: "1px solid #6b5433", color: amber }}>{pocketIcon(item)}</span>
            <span className="flex-1 tracking-[0.15em]">{item}</span>
            {slots.map((_, n) => <button key={n} type="button" className="px-2 py-1" style={btn} onClick={() => onEquip(i, n)}>{n + 1}</button>)}
          </div>
        ))}
      </div>
    </AsciiFrame>
  );
}

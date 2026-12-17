import { CATALOG } from "../data/build";

/**
 * CUSTOMIZE mode for the suite you hold (user, Dec 17: "inside the suite I should be able to customize it with walls
 * and furniture; we need a customization mode"). A button shows while you are in your suite; open, it lists walls and
 * furniture: pick one, then tap or click tiles in the suite to place it. TAKE BACK returns what you tap to the B1
 * warehouse. Pieces waiting in the warehouse place free; anything else is bought at the shop price.
 */
export function CustomizeBar({ open, tool, warehouse, onOpen, onTool, onClose }: {
  open: boolean; tool: string | null; warehouse: Partial<Record<string, number>>;
  onOpen: () => void; onTool: (t: string | null) => void; onClose: () => void;
}) {
  const amber = "#ffb347";
  const chip = (on: boolean, color = amber) => ({ background: on ? "#2a1d08" : "#05060a", color, border: `1px solid ${on ? color : "#6b5433"}` });
  if (!open) {
    return (
      <button type="button" data-testid="button-customize" onClick={onOpen} className="pointer-events-auto absolute bottom-36 left-1/2 z-20 -translate-x-1/2 px-3 py-1.5 font-mono text-[11px] tracking-[0.25em]" style={chip(false)}>
        ✎ CUSTOMIZE
      </button>
    );
  }
  const groups: Array<[string, typeof CATALOG]> = [["WALLS", CATALOG.filter((c) => c.type === "wall" || c.type === "door")], ["FURNITURE", CATALOG.filter((c) => c.type !== "wall" && c.type !== "door")]];
  return (
    <div data-testid="panel-customize" className="pointer-events-auto absolute bottom-28 left-1/2 z-20 w-[min(560px,calc(100vw-24px))] -translate-x-1/2 space-y-1.5 p-2 font-mono text-[10px]" style={{ background: "#000", border: `1px solid ${amber}` }}>
      <div className="flex items-center justify-between tracking-[0.25em]" style={{ color: amber }}>
        <span>CUSTOMIZE YOUR SUITE</span>
        <button type="button" data-testid="button-customize-done" onClick={onClose} className="px-2 py-1" style={chip(false)}>DONE</button>
      </div>
      {groups.map(([label, items]) => (
        <div key={label} className="flex flex-wrap items-center gap-1">
          <span className="w-20 shrink-0 tracking-[0.2em] text-[#a8864f]">{label}</span>
          {items.map((c) => {
            const n = warehouse[c.type] ?? 0;
            return (
              <button key={c.type} type="button" data-testid={`button-customize-${c.type}`} onClick={() => onTool(tool === c.type ? null : c.type)} className="min-h-8 px-2" style={chip(tool === c.type)}>
                {c.label} <span className="text-[#a8864f]">{n > 0 ? `· ${n} STORED` : `ƒ${c.priceFiat.toLocaleString()}`}</span>
              </button>
            );
          })}
        </div>
      ))}
      <div className="flex items-center gap-1">
        <span className="w-20 shrink-0" />
        <button type="button" data-testid="button-customize-remove" onClick={() => onTool(tool === "remove" ? null : "remove")} className="min-h-8 px-2" style={chip(tool === "remove", "#ff6b5a")}>TAKE BACK</button>
        <span className="ml-2 text-[#a8864f]">{tool ? (tool === "remove" ? "TAP A PIECE TO SEND IT TO THE WAREHOUSE" : "TAP INSIDE YOUR SUITE TO PLACE") : "PICK A PIECE"}</span>
      </div>
    </div>
  );
}

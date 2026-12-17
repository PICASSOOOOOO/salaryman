import { brandOf } from "../data/brands";
import { PLATE, suitesFor } from "../data/tower-floors";
import { SHADOW_TOWER } from "../data/shadow-tower";
import { floorBusinessNames } from "../data/tower-floors";


/** The building directory: every floor, who is on it, and how many suites stand empty. Basements are staff only. */
export function DirectoryPanel({ here, onGo, own }: { here: string; /** tap a lobby business to mark it on the map */ onGo?: (tradeName: string) => void; /** the player's own business: listed like any other */ own?: { floorId: string; name: string } }) {
  const floors = SHADOW_TOWER.floors.map((f) => {
    const names = f.id === "01"
      ? floorBusinessNames("01").map((n) => brandOf(n).name)
      : floorBusinessNames(f.id).map((n) => brandOf(n).name);
    const mine = own && own.floorId === f.id ? [`★ ${own.name}`] : [];
    return { id: f.id, label: f.label, names: [...names, ...mine], mine, vacant: suitesFor(PLATE.upperEdges) - names.length - mine.length };
  }).reverse();
  return (
    <div data-testid="panel-directory" className="space-y-2 font-mono text-xs">
      {floors.map((f) => (
        <div key={f.id} className="border-b border-[#3a2e1c] pb-1.5" style={{ color: f.id === here ? "#fff0c6" : "#ffb347" }}>
          <div className="flex justify-between tracking-[0.2em]">
            <span>{f.id} · {f.label.toUpperCase()}{f.id === here ? " · YOU ARE HERE" : ""}</span>
            {f.vacant > 0 && <span style={{ color: "#82db93" }}>{f.vacant} FOR RENT</span>}
          </div>
          {f.id === "01" && onGo ? (
            <div className="mt-1 flex flex-wrap gap-1">
              {floorBusinessNames("01").map((n) => (
                <button key={n} type="button" data-testid={`directory-go-${n}`} onClick={() => onGo(n)} className="px-1.5 py-0.5 tracking-[0.1em]" style={{ background: "#05060a", border: "1px solid #3a2e1c", color: "#c9a46a" }}>{brandOf(n).name.toUpperCase()}</button>
              ))}
              {f.mine.map((n) => <span key={n} className="px-1.5 py-0.5 tracking-[0.1em]" style={{ background: "#05060a", border: "1px solid #ffb347", color: "#ffb347" }}>{n}</span>)}
            </div>
          ) : f.names.length > 0 && <div className="mt-0.5 leading-5 text-[#c9a46a]">{f.names.map((n) => n.toUpperCase()).join(" · ")}</div>}
        </div>
      ))}
      {onGo && <div className="tracking-[0.2em] text-[#82db93]">TAP A NAME TO MARK IT ON YOUR MAP</div>}
      <div className="tracking-[0.2em] text-[#7a6a50]">B1–B4 · STAFF ONLY · SERVICE ELEVATOR</div>
    </div>
  );
}

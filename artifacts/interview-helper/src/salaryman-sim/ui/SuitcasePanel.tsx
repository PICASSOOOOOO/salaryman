import { useMemo, useState } from "react";
import { LOOKS, type Look } from "../render/LobbyScene3D";
import { PersonPreview3D } from "../render/PersonPreview3D";

/** Garment slots and presets ported from godot/office-client/characters/voxel_avatar.gd. */
type Slot = "jacket" | "shirt" | "tie" | "pants" | "shoe";
type Wardrobe = Partial<Record<Slot, number>> & { hide?: Partial<Record<"jacket" | "tie", boolean>> };

const SLOTS: Slot[] = ["jacket", "shirt", "tie", "pants", "shoe"];
const PRESETS: Record<string, Wardrobe> = {
  reference: {},
  "open collar": { hide: { tie: true } },
  "shirt only": { hide: { jacket: true, tie: true } },
  charcoal: { jacket: 0x303944, tie: 0x732f36, pants: 0x25272a },
};
// worn, ordinary cloth: grays, browns, navy, black, cream, one faded olive and one brick red
const SWATCHES = [0x4c4f55, 0x303944, 0x25272a, 0x5b5148, 0x6e6858, 0x3a4058, 0x732f36, 0x5f675c, 0xd8d4c4, 0x0c0d12];

const hex = (n: number) => `#${n.toString(16).padStart(6, "0")}`;

export function toLook(base: Look, w: Wardrobe): Look {
  return {
    ...base,
    suit: w.jacket ?? base.suit,
    shirt: w.shirt ?? base.shirt,
    tie: w.tie ?? base.tie ?? 0x3a4058,
    pants: w.pants,
    shoe: w.shoe,
    noJacket: !!w.hide?.jacket,
    noTie: !!w.hide?.tie,
  };
}

type Props = { identity?: "boy" | "girl"; onClose: () => void };

export function SuitcasePanel({ identity = "boy", onClose }: Props) {
  const base = LOOKS[identity] ?? LOOKS.boy;
  const [wardrobe, setWardrobe] = useState<Wardrobe>({});
  const [slot, setSlot] = useState<Slot>("jacket");
  const [walking, setWalking] = useState(false);
  const look = useMemo(() => toLook(base, wardrobe), [base, wardrobe]);
  const current = wardrobe[slot] ?? (slot === "jacket" ? base.suit : slot === "shirt" ? base.shirt : slot === "tie" ? base.tie : undefined);
  const hideKey = slot === "jacket" ? "jacket" : slot === "tie" ? "tie" : null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 font-mono text-[12px] text-amber-200" data-testid="panel-suitcase">
      <div className="relative flex h-full max-h-[640px] w-full max-w-[920px] flex-col border border-amber-500/50 bg-black">
        {/* case handle and latches */}
        <div className="absolute -top-3 left-1/2 h-3 w-24 -translate-x-1/2 border border-b-0 border-amber-500/50" />
        <div className="absolute -bottom-2 left-10 h-2 w-8 border border-t-0 border-amber-500/50" />
        <div className="absolute -bottom-2 right-10 h-2 w-8 border border-t-0 border-amber-500/50" />
        <div className="flex items-center justify-between border-b border-amber-500/30 px-3 py-1.5 tracking-[0.3em]">
          <span>SUITCASE</span>
          <button onClick={onClose} className="px-2 text-amber-300/80 hover:text-amber-100" data-testid="button-suitcase-close">X</button>
        </div>
        <div className="flex min-h-0 flex-1 flex-col sm:flex-row">
          <div className="relative min-h-[260px] flex-1 border-b border-amber-500/30 sm:border-b-0 sm:border-r">
            <PersonPreview3D look={look} walking={walking} className="absolute inset-0" />
            <div className="absolute bottom-2 left-2 flex gap-1">
              <button onClick={() => setWalking((v) => !v)} className={`border px-2 py-0.5 ${walking ? "border-cyan-300 text-cyan-200" : "border-amber-500/40"}`} data-testid="button-suitcase-walk">~</button>
            </div>
          </div>
          <div className="flex w-full flex-col gap-3 p-3 sm:w-[300px]">
            <div className="flex flex-wrap gap-1">
              {SLOTS.map((s) => (
                <button key={s} onClick={() => setSlot(s)} className={`border px-2 py-0.5 uppercase ${slot === s ? "border-amber-300 bg-amber-300/10 text-amber-100" : "border-amber-500/30"}`} data-testid={`tab-suitcase-${s}`}>{s === "shoe" ? "shoes" : s}</button>
              ))}
            </div>
            <div className="grid grid-cols-5 gap-1.5">
              {SWATCHES.map((c) => (
                <button key={c} onClick={() => setWardrobe((w) => ({ ...w, [slot]: c }))} className={`h-8 border ${current === c ? "border-amber-200" : "border-amber-500/30"}`} style={{ background: hex(c) }} data-testid={`swatch-${hex(c)}`} aria-label={hex(c)} />
              ))}
            </div>
            {hideKey && (
              <button onClick={() => setWardrobe((w) => ({ ...w, hide: { ...w.hide, [hideKey]: !w.hide?.[hideKey] } }))} className="self-start border border-amber-500/30 px-2 py-0.5" data-testid="button-suitcase-hide">
                [{wardrobe.hide?.[hideKey] ? " " : "x"}] {hideKey}
              </button>
            )}
            <div className="mt-auto flex flex-wrap gap-1 border-t border-amber-500/30 pt-3">
              {Object.keys(PRESETS).map((p) => (
                <button key={p} onClick={() => setWardrobe(PRESETS[p])} className="border border-amber-500/30 px-2 py-0.5 uppercase hover:border-amber-300" data-testid={`preset-${p.replace(" ", "-")}`}>{p}</button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

import { useState } from "react";
import { conditions, ORGAN_LABEL, type Body, type OrganId, type PartId } from "../data/body";
import { AsciiFrame } from "./AsciiFrame";
import { pocketIcon } from "./TerminalLink";

type Pockets = { primary: string | null; secondary: string | null };

/**
 * SUITCASE: everything you own that isn't in your hands. Pick an item and send it to POCKETS (the two quick slots);
 * whatever was in that slot goes back into the case. Opens from the case button by the POCKETS, or the I key.
 */
export function Suitcase({ initialTab = "case", onUse, hearts, xp, onBuyHeart, body, bodyTick, stamina, maxStamina, bag, pockets, extra, briefcase, onEquip, onStow, onDrop, onClose }: { onDrop?: (where: "hand" | "case", index: number) => void; initialTab?: "case" | "body"; onUse?: (index: number) => void; hearts?: { blue: number; red: number }; xp?: { level: number; into: number; need: number }; onBuyHeart?: () => void; body: Body; bodyTick: number; stamina: number; maxStamina: number; bag: readonly string[]; pockets: Pockets; extra: readonly (string | null)[]; briefcase: boolean; onEquip: (index: number, slot: number) => void; onStow: (slot: number) => void; onClose: () => void }) {
  const amber = "#ffb347";
  const btn = { background: "#05060a", color: amber, border: "1px solid #6b5433" } as const;
  // slots 1 and 2 are the POCKETS you see; a briefcase adds 3 to 6, hidden from the HUD and reached by number keys
  const slots: (string | null)[] = [pockets.primary, pockets.secondary, ...(briefcase ? extra : [])];
  const [tab, setTab] = useState<"case" | "body">(initialTab);
  return (
    // opened for BODY & STATS it is just the body (titled BODY, no tabs); from the case button it is the SUITCASE
    <AsciiFrame modal title={initialTab === "body" ? "BODY" : "SUITCASE"} onClose={onClose} testId="panel-suitcase" className="absolute bottom-28 right-3 z-30 max-h-[60vh] w-[min(320px,calc(100vw-24px))] overflow-y-auto text-left">
      <div className="space-y-3 font-mono text-xs">
        {initialTab !== "body" && <div className="flex gap-2">
          {(["case", "body"] as const).map((t) => (
            <button key={t} type="button" data-testid={`tab-${t}`} className="flex-1 py-1 tracking-[0.25em]" style={{ ...btn, borderColor: tab === t ? amber : "#3a2c18" }} onClick={() => setTab(t)}>{t === "case" ? "CASE" : "BODY"}</button>
          ))}
        </div>}
        {tab === "body" ? <>
          {xp && (
            <div className="space-y-1" data-testid="panel-level">
              <div className="flex justify-between tracking-[0.2em]"><span>LEVEL {xp.level}</span><span className="text-[#a8864f]">{xp.into} / {xp.need} XP</span></div>
              <div className="h-1.5 w-full bg-[#2a1d0a]"><div className="h-full bg-[#ffb347]" style={{ width: `${Math.round((xp.into / xp.need) * 100)}%` }} /></div>
              <div className="text-[10px] tracking-[0.15em] text-[#a8864f]">ONE HEART PER LEVEL · {hearts ? hearts.blue * 10 + hearts.red : 5} HEARTS</div>
            </div>
          )}
          {hearts && hearts.red >= 10 && onBuyHeart && (
            <button type="button" data-testid="button-buy-heart" className="w-full px-2 py-2 text-left tracking-[0.12em]" style={{ ...btn, color: "#3ec8ff", borderColor: "#3ec8ff" }} onClick={onBuyHeart}>
              ♥ REPLICANT MECHANIC · PACK 10 HEARTS INTO 1 · ƒ100,000
            </button>
          )}
          <BodyStatus key={bodyTick} body={body} stamina={stamina} maxStamina={maxStamina} />
        </> : <>
        <div className="text-[10px] tracking-[0.3em] text-[#a8864f]">IN YOUR HANDS</div>
        {slots.map((item, n) => (
          <div key={n} className="flex items-center gap-2">
            <span className="grid h-9 w-9 place-items-center rounded-full" style={{ background: "#000", border: `1px solid ${n < 2 ? amber : "#6b5433"}`, color: amber }}>{pocketIcon(item)}</span>
            <span className="flex-1 tracking-[0.15em]">{n + 1} · {item ?? "EMPTY"}</span>
            {item && <button type="button" data-testid={`button-stow-${n}`} className="px-2 py-1 tracking-[0.15em]" style={btn} onClick={() => onStow(n)}>PUT AWAY</button>}
            {item && onDrop && <button type="button" data-testid={`button-drop-hand-${n}`} className="px-2 py-1 tracking-[0.15em]" style={{ ...btn, color: "#ff6b5a" }} onClick={() => onDrop("hand", n)}>DROP</button>}
          </div>
        ))}
        {!briefcase && <div className="text-[#a8864f]">CARRY A BRIEFCASE FOR FOUR MORE SLOTS (KEYS 3-6).</div>}
        <div className="text-[10px] tracking-[0.3em] text-[#a8864f]">IN THE CASE · ✕ DROPS IT · A BIN TAKES WHAT YOU HOLD</div>
        {bag.length === 0 && <div className="text-[#a8864f]">EMPTY. BUY THINGS FROM VEND KING AND THE SHOPS.</div>}
        {bag.map((item, i) => (
          <div key={`${item}-${i}`} className="flex items-center gap-2" data-testid={`suitcase-item-${i}`}>
            <span className="grid h-9 w-9 place-items-center rounded-full" style={{ background: "#000", border: "1px solid #6b5433", color: amber }}>{pocketIcon(item)}</span>
            <span className="flex-1 tracking-[0.15em]">{item}</span>
            {/^(WATER BOTTLE|TEA|SNACK)$/.test(item) && onUse && <button type="button" data-testid={`button-use-${i}`} className="px-2 py-1 tracking-[0.15em]" style={btn} onClick={() => onUse(i)}>USE</button>}
            {slots.map((_, n) => <button key={n} type="button" className="px-2 py-1" style={btn} onClick={() => onEquip(i, n)}>{n + 1}</button>)}
            {onDrop && <button type="button" data-testid={`button-drop-case-${i}`} className="px-2 py-1" style={{ ...btn, color: "#ff6b5a" }} onClick={() => onDrop("case", i)} aria-label={`Drop ${item}`}>✕</button>}
          </div>
        ))}
        </>}
      </div>
    </AsciiFrame>
  );
}

/** Health as a color: green when fine, amber when hurt, red when it is failing. */
const tone = (v: number) => (v >= 75 ? "#6fdc8c" : v >= 40 ? "#ffb347" : v > 0 ? "#ff3b6b" : "#6b6b6b");

/** The body screen: an ASCII figure colored part by part, the organs, blood, and the plain-word conditions. */
function BodyStatus({ body, stamina, maxStamina }: { body: Body; stamina: number; maxStamina: number }) {
  const p = body.parts;
  const c = (id: PartId, ch: string) => <span style={{ color: tone(p[id]) }}>{ch}</span>;
  const list = conditions(body, Date.now(), { stamina, maxStamina, hour: new Date().getHours() });
  return (
    <div className="space-y-3">
      <pre className="mx-auto w-max text-[13px] leading-[1.05]">
        {"   "}{c("head", "( )")}{"\n"}
        {"    "}{c("neck", "|")}{"\n"}
        {" "}{c("rightArm", "/")}{c("torso", "[###]")}{c("leftArm", "\\")}{"\n"}
        {c("rightHand", "o")}{" "}{c("torso", "[###]")}{" "}{c("leftHand", "o")}{"\n"}
        {"  "}{c("rightLeg", "/")}{"   "}{c("leftLeg", "\\")}{"\n"}
        {"  "}{c("rightLeg", "|")}{"   "}{c("leftLeg", "|")}{"\n"}
        {" "}{c("rightFoot", "_|")}{"   "}{c("leftFoot", "|_")}
      </pre>
      <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-[11px]">
        <span>BLOOD</span><span style={{ color: tone(body.blood) }}>{(body.blood * 0.05).toFixed(1)} L</span>
        {(Object.keys(ORGAN_LABEL) as OrganId[]).map((o) => [<span key={o}>{ORGAN_LABEL[o]}</span>, <span key={o + "v"} style={{ color: tone(body.organs[o]) }}>{Math.round(body.organs[o])}%</span>])}
      </div>
      <div className="space-y-0.5">
        {list.length === 0 ? <div style={{ color: "#6fdc8c" }}>FEELING FINE</div> : list.map((t) => <div key={t} style={{ color: /FAILING|HEAVILY|BADLY|BROKEN|STARVING|PARCHED|LOST/.test(t) ? "#ff3b6b" : "#ffb347" }}>· {t}</div>)}
      </div>
    </div>
  );
}

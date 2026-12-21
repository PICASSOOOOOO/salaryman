import { loadOf, weightOf } from "../data/cargo";
import type React from "react";
import { useState } from "react";
import { conditions, ORGAN_LABEL, type Body, type OrganId, type PartId } from "../data/body";
import { AsciiFrame } from "./AsciiFrame";
import { boardsFor, fitsBoard, packCarry, shapeOf, loadPins, savePins, type Board, type CarryPin } from "../data/item-shapes";
import { ItemSprite, hasSprite } from "./ItemSprite";
import { KIND_COLOR, consumable, itemKind, stacksOf, type ItemKind } from "../data/item-kinds";

type Pockets = { primary: string | null; secondary: string | null };

/**
 * SUITCASE: everything you own that isn't in your hands. Pick an item and send it to POCKETS (the two quick slots);
 * whatever was in that slot goes back into the case. Opens from the case button by the POCKETS, or the I key.
 */
export function Suitcase({ initialTab = "case", onUse, hearts, xp, onBuyHeart, heartCost, body, bodyTick, stamina, maxStamina, bag, pockets, extra, briefcase, onEquip, onStow, onDrop, onClose, warehouse = 0, ride, onLoad, onUnload }: { ride?: { name: string; load: number; cap: number; cargo: readonly string[] }; onLoad?: (where: "hand" | "case", index: number) => void; onUnload?: (index: number) => void; heartCost?: number; warehouse?: number; onDrop?: (where: "hand" | "case", index: number) => void; initialTab?: "case" | "body"; onUse?: (index: number) => void; hearts?: { blue: number; red: number }; xp?: { level: number; into: number; need: number }; onBuyHeart?: () => void; body: Body; bodyTick: number; stamina: number; maxStamina: number; bag: readonly string[]; pockets: Pockets; extra: readonly (string | null)[]; briefcase: boolean; onEquip: (index: number, slot: number) => void; onStow: (slot: number) => void; onClose: () => void }) {
  const amber = "#ffb347";
  const btn = { background: "#05060a", color: amber, border: "1px solid #6b5433" } as const;
  // slots 1 and 2 are the POCKETS you see; a briefcase adds 3 to 6, hidden from the HUD and reached by number keys
  // three hands (user, Dec 22: "hands should be 1-3 items"): POCKETS 1-2 and a third
  const slots: (string | null)[] = [pockets.primary, pockets.secondary, extra[0] ?? null];
  const [tab, setTab] = useState<"case" | "body">(initialTab);
  return (
    // opened for BODY & STATS it is just the body (titled BODY, no tabs); from the case button it is the SUITCASE
    <AsciiFrame modal title={initialTab === "body" ? "BODY" : "SUITCASE"} onClose={onClose} testId="panel-suitcase" className="absolute bottom-28 right-3 z-30 max-h-[min(60vh,calc(100dvh-340px))] w-[min(320px,calc(100vw-24px))] overflow-y-auto text-left">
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
              <div className="text-[10px] tracking-[0.15em] text-[#a8864f]">♥ {hearts ? hearts.blue * 10 + hearts.red : 5}</div>
            </div>
          )}
          {hearts && hearts.red >= 10 && onBuyHeart && (
            <button type="button" data-testid="button-buy-heart" className="w-full px-2 py-2 text-left tracking-[0.12em]" style={{ ...btn, color: "#ff2a45", borderColor: "#ff2a45" }} onClick={onBuyHeart}>
              ♥ RUNNERS · 10 HEARTS INTO 1 RED · <s>ƒ80,000</s> ƒ{(heartCost ?? 50_000).toLocaleString()}
            </button>
          )}
          <BodyStatus key={bodyTick} body={body} stamina={stamina} maxStamina={maxStamina} />
        </> : <>
        <CaseGrid bag={bag} slots={slots} warehouse={warehouse} onUse={onUse} onEquip={onEquip} onStow={onStow} onDrop={onDrop} briefcase={briefcase} ride={ride} onLoad={onLoad} onUnload={onUnload} />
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

const S = { fill: "none", stroke: "currentColor", strokeWidth: 1.5, strokeLinecap: "round", strokeLinejoin: "round" } as const;
/** A small picture of the item, by kind (user, Dec 17: "a visualization of the item placed in those slots"). */
function ItemGlyph({ name, size = 26 }: { name: string; size?: number }) {
  const sp = shapeOf(name).sprite;
  if (hasSprite(sp)) return <ItemSprite sprite={sp} width={size} height={size} />;
  const k: ItemKind = itemKind(name);
  const n = name.toLowerCase();
  const art: Record<ItemKind, React.ReactElement> = {
    drink: /coffee|espresso|drip|tea|matcha|chamomile|jasmine/.test(n)
      ? <><path d="M6 9h10v7a4 4 0 0 1-4 4h-2a4 4 0 0 1-4-4z" /><path d="M16 11h2a2 2 0 0 1 0 4h-2M9 4c0 1.500 1 1.500 1 3M12 4c0 1.500 1 1.500 1 3" /></>
      : /cola|soda|lager|beer|juice|iced/.test(n)
        ? <><rect x="8" y="4" width="8" height="16" rx="2" /><path d="M8 8h8M8 16h8" /></>
        : <path d="M10 3h4v3l1.500 2.500V20a1 1 0 0 1-1 1h-5a1 1 0 0 1-1-1V8.500L10 6zM8.500 13h7" />,
    food: /cracker|croissant|pastry|snack/.test(n)
      ? <><path d="M4 15c2-6 14-6 16 0-3 3-13 3-16 0z" /><path d="M9 13l1 2M13 12l1 2" /></>
      : <><path d="M3 11h18a9 9 0 0 1-18 0z" /><path d="M8 7c0-2 2-2 2-4M13 7c0-2 2-2 2-4" /></>,
    medicine: <><rect x="4" y="9" width="16" height="7" rx="3.500" /><path d="M12 9v7" /></>,
    tool: /bat|pipe|crowbar/.test(n) ? <path d="M5 19l11-11M14 5l3-1 3 3-1 3-2-1" /> : <><path d="M14 4l6 6-9 9-6-6z" /><path d="M5 19l2-2" /></>,
    tech: /flashlight/.test(n) ? <><path d="M8 3h8l-1 6H9z" /><rect x="9.500" y="9" width="5" height="12" rx="1" /></> : /radio/.test(n)
      ? <><rect x="3" y="8" width="18" height="11" rx="2" /><circle cx="8.500" cy="13.500" r="2.500" /><path d="M14 12h4M14 15h4M7 8l9-4" /></>
      : <><rect x="7" y="3" width="10" height="18" rx="2" /><path d="M11 18h2" /></>,
    book: <><path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z" /><path d="M5 17a3 3 0 0 1 3-3h11" /></>,
    bag: <><rect x="3" y="8" width="18" height="12" rx="1.500" /><path d="M9 8V5h6v3" /></>,
    valuable: <><path d="M6 9l3-4h6l3 4-6 11z" /><path d="M6 9h12" /></>,
    trash: <><path d="M5 7h14l-1 13H6z" /><path d="M9 7V4h6v3" /></>,
    other: <><rect x="4" y="6" width="16" height="12" rx="2" /><path d="M4 10h16" /></>,
  };
  return <svg viewBox="0 0 24 24" width={size} height={size} {...S} style={{ color: KIND_COLOR[k] }}>{art[k]}</svg>;
}

/**
 * The case as a survival-game grid (user, Dec 17: "an inventory grid like in survival games, maybe 24 slots"): your
 * hands on top, then 24 slots with a picture of each item; identical items stack. Tap a slot, then USE, HAND 1-2 or DROP.
 */
function CaseGrid({ bag, slots, warehouse, onUse, onEquip, onStow, onDrop, briefcase, ride, onLoad, onUnload }: { ride?: { name: string; load: number; cap: number; cargo: readonly string[] }; onLoad?: (where: "hand" | "case", index: number) => void; onUnload?: (index: number) => void; bag: readonly string[]; slots: (string | null)[]; warehouse: number; onUse?: (index: number) => void; onEquip: (index: number, slot: number) => void; onStow: (slot: number) => void; onDrop?: (where: "hand" | "case", index: number) => void; briefcase: boolean }) {
  const amber = "#ffb347";
  const btn = { background: "#05060a", color: amber, border: "1px solid #6b5433" } as const;
  const [pick, setPick] = useState<{ where: "hand" | "case"; i: number } | null>(null);
  const [pins, setPins] = useState<Record<string, CarryPin>>(() => loadPins() as Record<string, CarryPin>);
  const boards = boardsFor([...bag, ...slots]);
  const carry = packCarry(bag, boards, pins);
  const pack = { placed: carry.boards.flatMap((bp) => bp.placed.map((p) => ({ ...p, board: bp.board }))), over: carry.over, used: carry.used };
  const pinTo = (name: string, pin: CarryPin | null) => setPins((old) => { const next = { ...old }; if (pin) next[name] = pin; else delete next[name]; savePins(next); return next; });
  // Room on a board for the picked item at x,y (w by h), ignoring the item itself.
  const roomAt = (bd: Board, skip: number, x: number, y: number, w: number, h: number) => fitsBoard(bd, w, h) && x >= 0 && y >= 0 && x + w <= bd.cols && y + h <= bd.rows && pack.placed.every((q, k) => k === skip || q.board.id !== bd.id || q.x >= x + w || q.x + q.w <= x || q.y >= y + h || q.y + q.h <= y);
  const stacks = [...pack.placed, ...pack.over];
  const cell = (name: string | null, selected: boolean, onClick: () => void, key: string, count = 1, hand?: number) => (
    <button key={key} type="button" data-testid={`slot-${key}`} onClick={onClick} className="relative grid aspect-square place-items-center" style={{ background: "#05060a", border: `1px solid ${selected ? amber : name ? "#6b5433" : "#2a2014"}` }} aria-label={name ?? "empty slot"}>
      {name ? <ItemGlyph name={name} /> : null}
      {hand !== undefined && <span className="absolute left-0.5 top-0 text-[9px]" style={{ color: hand < 2 ? amber : "#8a6c3e" }}>{hand + 1}</span>}
      {count > 1 && <span className="absolute bottom-0 right-0.5 text-[9px]" style={{ color: amber }}>×{count}</span>}
    </button>
  );
  const sel = pick?.where === "hand" ? slots[pick.i] : pick ? stacks[pick.i]?.name : null;
  const selIndex = pick?.where === "case" ? stacks[pick.i]?.first ?? -1 : -1;
  return (
    <div className="space-y-2">
      <div className="text-[10px] tracking-[0.3em] text-[#a8864f]">IN YOUR HANDS</div>
      <div className="grid grid-cols-6 gap-1" style={{ display: "grid", gridTemplateColumns: "repeat(6, minmax(0, 1fr))", gap: 4 }}>
        {slots.map((item, n) => cell(item, pick?.where === "hand" && pick.i === n, () => setPick(item ? { where: "hand", i: n } : null), `hand-${n}`, 1, n))}
      </div>
      <div className="flex justify-between text-[10px] tracking-[0.3em] text-[#a8864f]"><span>CARRYING</span><span data-testid="text-case-weight">{pack.used}/{carry.total} · {loadOf([...bag, ...slots.filter((x): x is string => !!x)])} UNITS</span></div>
      {boards.map((bd) => (
      <div key={bd.id} className="space-y-1">
      <div className="flex justify-between text-[10px] tracking-[0.3em] text-[#a8864f]"><span>{bd.label}{bd.maxSide ? " · UP TO A PISTOL" : ""}</span><span>{pack.placed.filter((q) => q.board.id === bd.id).reduce((a2, q) => a2 + q.w * q.h, 0)}/{bd.cols * bd.rows}</span></div>
      <div className="relative w-full" data-testid={bd.id === "pockets" ? "case-pockets" : `case-grid-${bd.id}`} style={{ position: "relative", width: `${Math.min(100, (bd.cols / 12) * 100)}%`, aspectRatio: `${bd.cols} / ${bd.rows}`, background: "#07080b", border: "1px solid #3a2e1c", boxShadow: "inset 0 0 0 3px #07080b, inset 0 0 18px rgba(0,0,0,.8)", borderRadius: 3 }}>
        {Array.from({ length: bd.cols * bd.rows }, (_, c) => (
          <div key={`cell-${c}`} aria-hidden className="pointer-events-none absolute" style={{ position: "absolute", pointerEvents: "none", left: `calc(${((c % bd.cols) / bd.cols) * 100}% + 1.5px)`, top: `calc(${(Math.floor(c / bd.cols) / bd.rows) * 100}% + 1.5px)`, width: `calc(${100 / bd.cols}% - 3px)`, height: `calc(${100 / bd.rows}% - 3px)`, background: "linear-gradient(180deg, #11141b, #0c0e13)", boxShadow: "inset 0 1px 0 rgba(255,255,255,.04), inset 0 -1px 0 rgba(0,0,0,.6)", borderRadius: 2 }} />
        ))}
        {pick?.where === "case" && Array.from({ length: bd.cols * bd.rows }, (_, c) => {
          const x = c % bd.cols, y = Math.floor(c / bd.cols);
          const it = stacks[pick.i]; if (!it) return null;
          const sh = shapeOf(it.name); const placedNow = pick.i < pack.placed.length ? pack.placed[pick.i] : null;
          const turn = placedNow ? placedNow.w !== sh.w : false;
          const [w, h] = turn ? [sh.h, sh.w] : [sh.w, sh.h];
          if (!roomAt(bd, pick.i, x, y, w, h)) return null;
          return <button key={`t-${c}`} type="button" data-testid={`case-target-${bd.id}-${x}-${y}`} aria-label={`move here ${x + 1},${y + 1}`} onClick={() => { pinTo(it.name, { board: bd.id, x, y, turn }); setPick(null); }}
            className="absolute" style={{ position: "absolute", left: `${(x / bd.cols) * 100}%`, top: `${(y / bd.rows) * 100}%`, width: `${100 / bd.cols}%`, height: `${100 / bd.rows}%`, background: "rgba(122,214,192,.07)", outline: "1px dashed rgba(122,214,192,.25)", outlineOffset: -2 }} />;
        })}
        {pack.placed.map((p, i) => {
          if (p.board.id !== bd.id) return null;
          const on = pick?.where === "case" && pick.i === i;
          const turned = shapeOf(p.name).w !== p.w;
          return (
            <button key={`case-${i}`} type="button" data-testid={`slot-case-${i}`} aria-label={p.name} onClick={() => setPick(on ? null : { where: "case", i })}
              className="absolute grid place-items-center" style={{ position: "absolute", display: "grid", placeItems: "center", left: `${(p.x / bd.cols) * 100}%`, top: `${(p.y / bd.rows) * 100}%`, width: `${(p.w / bd.cols) * 100}%`, height: `${(p.h / bd.rows) * 100}%`, padding: 4, background: on ? "linear-gradient(180deg, #4a3a22, #2e2416)" : "linear-gradient(180deg, #2c261d, #1a1712)", boxShadow: on ? `inset 0 0 0 1px ${amber}, 0 0 8px rgba(255,179,71,.35)` : "inset 0 0 0 1px #4a3e2c, inset 0 1px 0 rgba(255,255,255,.06)", borderRadius: 3, boxSizing: "border-box", clipPath: "inset(1.5px round 3px)" }}>
              {hasSprite(p.sprite) ? <ItemSprite sprite={p.sprite} width="100%" height="100%" turned={turned} /> : <ItemGlyph name={p.name} />}
              {p.count > 1 && <span className="absolute bottom-0 right-0.5 text-[9px]" style={{ color: amber, textShadow: "0 0 2px #000" }}>×{p.count}</span>}
            </button>
          );
        })}
      </div>
      </div>
      ))}
      {boards.length < 3 && <div className="text-[10px] text-[#a8864f]" data-testid="text-carry-more">{boards.length === 1 ? "BUY A BRIEFCASE (+35) OR A SUITCASE (+72) AT LAST & LEATHER TO CARRY MORE." : boards.some((x) => x.id === "suitcase") ? "A BRIEFCASE (+35) FROM LAST & LEATHER CARRIES MORE." : "A SUITCASE (+72) FROM LAST & LEATHER CARRIES MORE."}</div>}
      {pack.over.length > 0 && (
        <div className="space-y-1" data-testid="case-over">
          <div className="text-[10px] tracking-[0.2em] text-[#ff6b5a]">TOO MUCH TO CARRY · {pack.over.length} MORE · YOU WALK SLOWER</div>
          <div className="flex flex-wrap gap-1">{pack.over.map((st, j) => { const i = pack.placed.length + j; return <div key={`ov-${j}`} className="w-9">{cell(st.name, pick?.where === "case" && pick.i === i, () => setPick({ where: "case", i }), `over-${j}`, st.count)}</div>; })}</div>
        </div>
      )}
      {sel && (
        <div className="space-y-1 border p-2" style={{ borderColor: "#6b5433" }} data-testid="slot-actions">
          <div className="flex items-center gap-2"><ItemGlyph name={sel} size={20} /><span className="tracking-[0.12em]">{sel}</span><span className="ml-auto text-[10px] text-[#a8864f]">WEIGHT {weightOf(sel)}</span></div>
          {pick?.where === "case" && <div className="text-[10px] text-[#7ad6c0]">TAP A FREE SPOT ON THE BOARD TO MOVE IT.</div>}
          <div className="flex flex-wrap gap-1">
            {pick?.where === "case" && consumable(sel) && onUse && <button type="button" data-testid="button-use" className="px-2 py-1" style={btn} onClick={() => { onUse(selIndex); setPick(null); }}>USE</button>}
            {pick?.where === "case" && slots.map((_, n) => <button key={n} type="button" className="px-2 py-1" style={btn} onClick={() => { onEquip(selIndex, n); setPick(null); }}>HAND {n + 1}</button>)}
            {pick?.where === "hand" && <button type="button" className="px-2 py-1" style={btn} onClick={() => { onStow(pick.i); setPick(null); }}>PUT AWAY</button>}
            {pick?.where === "case" && pick.i < pack.placed.length && (() => { const p = pack.placed[pick.i]; const turnNow = p.w !== shapeOf(p.name).w; const ok = p.w !== p.h && roomAt(p.board, pick.i, p.x, p.y, p.h, p.w); return ok ? <button type="button" data-testid="button-turn" className="px-2 py-1" style={btn} onClick={() => pinTo(p.name, { board: p.board.id, x: p.x, y: p.y, turn: !turnNow })}>TURN</button> : null; })()}
            {pick?.where === "case" && pins[sel] && <button type="button" data-testid="button-unpin" className="px-2 py-1" style={btn} onClick={() => { pinTo(sel, null); setPick(null); }}>AUTO-PACK</button>}
            {ride && onLoad && !/^(150|golf cart|cargo truck)/i.test(sel) && <button type="button" data-testid="button-load" className="px-2 py-1" style={{ ...btn, color: "#7ad6c0" }} disabled={ride.load + weightOf(sel) > ride.cap} onClick={() => { onLoad(pick!.where, pick!.where === "hand" ? pick!.i : selIndex); setPick(null); }}>LOAD ON {ride.name}</button>}
            {onDrop && <button type="button" data-testid="button-drop" className="px-2 py-1" style={{ ...btn, color: "#ff6b5a" }} onClick={() => { onDrop(pick!.where, pick!.where === "hand" ? pick!.i : selIndex); setPick(null); }}>DROP</button>}
          </div>
        </div>
      )}
      {bag.length === 0 && <div className="text-[#a8864f]">EMPTY. BUY THINGS FROM VEND KING AND THE SHOPS.</div>}
      {ride && (
        <div className="space-y-1 border p-2" style={{ borderColor: "#2f5a50" }} data-testid="ride-cargo">
          <div className="flex justify-between text-[10px] tracking-[0.3em] text-[#7ad6c0]"><span>{ride.name}</span><span>{ride.load}/{ride.cap} UNITS</span></div>
          {ride.cargo.length === 0 ? <div className="text-[10px] text-[#a8864f]">NOTHING ON BOARD. PICK AN ITEM, THEN LOAD.</div> : (
            <div className="flex flex-wrap gap-1">{ride.cargo.map((c, i) => <button key={`${c}-${i}`} type="button" data-testid={`button-unload-${i}`} className="flex items-center gap-1 px-2 py-1" style={btn} onClick={() => onUnload?.(i)}><ItemGlyph name={c} size={14} /><span className="text-[10px]">{c} · TAKE</span></button>)}</div>
          )}
        </div>
      )}
      {warehouse > 0 && <div className="text-[10px] tracking-[0.15em] text-[#a8864f]">+ {warehouse} PIECE{warehouse === 1 ? "" : "S"} OF FURNITURE AND RADIOS AT THE CITY WAREHOUSE (B1). PLACE THEM WITH BUILD IN YOUR SUITE.</div>}
    </div>
  );
}

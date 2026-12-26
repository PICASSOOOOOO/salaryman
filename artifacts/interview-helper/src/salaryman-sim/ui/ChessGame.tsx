import { useEffect, useMemo, useRef, useState } from "react";
import { chessEnd, inCheck, movesFor, pickMove, play, startChess, type ChessState, type Move } from "../data/chess";
import { sfx } from "../audio/sfx";

/** The chess table, playable: you are ivory, THE HOUSE is oxblood. Tap a piece, tap where it goes. */
const INK = "#ffcf7a", BRASS = "#c8973f";
/** Each piece as an 11 x 11 stamp: # body, o light side. */
const ART: Record<string, string[]> = {
  p: ["...........", "...........", "....o#.....", "...o###....", "...o###....", "....o#.....", "....o#.....", "...o###....", "...o###....", "..o#####...", "..o#####..."],
  r: ["...........", "..o#.#.##..", "..o#.#.##..", "..o######..", "...o####...", "...o####...", "...o####...", "...o####...", "..o######..", ".o########.", ".o########."],
  n: ["...........", "....o#.....", "...o####...", "..o######..", ".o###o####.", ".o##.o####.", "....o####..", "...o####...", "..o#####...", ".o########.", ".o########."],
  b: [".....#.....", "....o#.....", "...o#.#....", "...o.###...", "...o####...", "....o##....", "....o##....", "...o####...", "...o####...", ".o########.", ".o########."],
  q: ["o....#....#", "o#..o#...##", ".o#.o##.##.", ".o########.", "..o######..", "...o####...", "....o##....", "...o####...", "..o######..", ".o########.", ".o########."],
  k: ["....o#.....", "...o###....", "....o#.....", ".o##o#.##..", ".o#######..", ".o#######..", "..o#####...", "...o###....", "..o#####...", ".o#######..", ".o#######.."],
};
function Piece({ p }: { p: string }) {
  const white = p === p.toUpperCase(), rows = ART[p.toLowerCase()];
  const [dark, body, light] = white ? ["#5a3a20", "#e8d3a4", "#fff6dc"] : ["#12060a", "#7a1f30", "#c4485a"];
  const cells: React.ReactElement[] = [];
  const on = (x: number, y: number) => (rows[y]?.[x] ?? ".") !== ".";
  for (let y = -1; y < 12; y++) for (let x = -1; x < 12; x++) {
    if (on(x, y)) cells.push(<rect key={`${x},${y}`} x={x} y={y} width={1.03} height={1.03} fill={rows[y][x] === "o" ? light : body} />);
    else if (on(x - 1, y) || on(x + 1, y) || on(x, y - 1) || on(x, y + 1)) cells.push(<rect key={`${x},${y}`} x={x} y={y} width={1.03} height={1.03} fill={dark} />);
  }
  return <svg viewBox="-1.5 -1.5 14 14" shapeRendering="crispEdges" style={{ width: "100%", height: "100%", display: "block", filter: "drop-shadow(1px 2px 0 rgba(0,0,0,.35))" }}>{cells}</svg>;
}
const NAMES: Record<string, string> = { p: "pawn", r: "rook", n: "knight", b: "bishop", q: "queen", k: "king" };

export function ChessGame({ onClose, onDone }: { onClose: () => void; onDone: (won: boolean, draw: boolean) => void }) {
  const [s, setS] = useState<ChessState>(startChess);
  const [picked, setPicked] = useState<number | null>(null);
  const [lastMove, setLast] = useState<Move | null>(null);
  const cbs = useRef({ onClose, onDone }); cbs.current = { onClose, onDone };
  const end = useMemo(() => chessEnd(s), [s]), legal = useMemo(() => (s.turn === "w" ? movesFor(s) : []), [s]), check = useMemo(() => inCheck(s), [s]);
  const told = useRef(false);
  useEffect(() => { if (!end || told.current) return; told.current = true; cbs.current.onDone(end === "mate" && s.turn === "b", end === "draw"); }, [end, s.turn]);
  useEffect(() => {
    if (s.turn !== "b" || end) return;
    const t = window.setTimeout(() => { const m = pickMove(s); if (m) { sfx.click(); setLast(m); setS(play(s, m)); } }, 550);
    return () => window.clearTimeout(t);
  }, [s, end]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Tab" || e.key === "Enter" || e.key === " ") { e.stopPropagation(); return; } e.stopPropagation(); if (e.key === "Escape") { e.preventDefault(); cbs.current.onClose(); } };
    window.addEventListener("keydown", k, true); return () => window.removeEventListener("keydown", k, true);
  }, []);
  const tap = (i: number) => {
    if (s.turn !== "w" || end) return;
    const m = picked === null ? undefined : legal.find((q) => q.from === picked && q.to === i);
    if (m) { sfx.click(); setLast(m); setPicked(null); setS(play(s, m)); return; }
    setPicked(legal.some((q) => q.from === i) && i !== picked ? i : null);
  };
  const lost = (mine: boolean) => { const start = "pppppppprrnnbbq", b = s.board.filter((p) => p !== "." && (p === p.toUpperCase()) === mine).map((p) => p.toLowerCase()); return [...start].filter((p) => { const i = b.indexOf(p); if (i < 0) return true; b.splice(i, 1); return false; }); };
  const Row = ({ mine }: { mine: boolean }) => <div style={{ display: "flex", height: 22, minWidth: 0, flexWrap: "nowrap" }}>{lost(mine).map((p, i) => <span key={i} style={{ width: 20, marginLeft: i ? -7 : 0 }}><Piece p={mine ? p.toUpperCase() : p} /></span>)}</div>;
  const word = end === "mate" ? "CHECKMATE" : end === "draw" ? "A DRAW" : check ? (s.turn === "w" ? "CHECK · SAVE YOUR KING" : "CHECK") : s.turn === "w" ? "YOUR MOVE" : "THE HOUSE THINKS";
  return (
    <div data-ui-panel="" data-ui-modal="" data-testid="chess-game" style={{ position: "absolute", inset: 0, zIndex: 62, background: "radial-gradient(ellipse at 50% 45%, #3a2413 0%, #150d12 62%, #08060c 100%)", color: INK, fontFamily: "ui-monospace, Menlo, monospace", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 8, padding: "calc(env(safe-area-inset-top) + 8px) 8px calc(env(safe-area-inset-bottom) + 8px)" }}>
      <div style={{ width: "min(94%, calc(100dvh - 270px))", minWidth: 240, maxWidth: 620 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 12, marginBottom: 6 }}><b style={{ opacity: s.turn === "b" ? 1 : 0.6 }}>THE HOUSE</b><Row mine={true} /></div>
        <div data-testid="chess-board" style={{ display: "grid", gridTemplateColumns: "repeat(8, 1fr)", border: "10px solid #5a2f1c", outline: `2px solid ${BRASS}`, boxShadow: "0 18px 40px rgba(0,0,0,.6)", position: "relative" }}>
          {s.board.map((p, i) => {
            const pale = ((i % 8) + (i >> 3)) % 2 === 0, can = picked !== null && legal.some((m) => m.from === picked && m.to === i), was = lastMove && (lastMove.from === i || lastMove.to === i), danger = check && p === (s.turn === "w" ? "K" : "k");
            const name = "abcdefgh"[i % 8] + (8 - (i >> 3));
            return <button type="button" key={i} data-testid={`sq-${name}`} aria-label={`${name}${p === "." ? "" : ` ${p === p.toUpperCase() ? "ivory" : "oxblood"} ${NAMES[p.toLowerCase()]}`}`} onClick={() => tap(i)}
              style={{ aspectRatio: "1", padding: "6%", border: 0, borderRadius: 0, position: "relative", cursor: s.turn === "w" ? "pointer" : "default", background: danger ? "#c43a2a" : picked === i ? "#d89a3a" : was ? (pale ? "#d2b070" : "#8f6438") : pale ? "#c9a878" : "#6d4a30", boxShadow: can ? `inset 0 0 0 3px ${INK}` : "none" }}>
              {p !== "." && <Piece p={p} />}
              {can && p === "." && <span style={{ position: "absolute", inset: "38%", background: INK }} />}
            </button>;
          })}
          {end && <div data-testid="chess-over" style={{ position: "absolute", left: "50%", top: "50%", transform: "translate(-50%,-50%)", background: "#0a0608", border: `2px solid ${BRASS}`, borderRadius: 12, padding: 16, textAlign: "center", width: 230 }}>
            <div style={{ fontSize: 20, letterSpacing: "0.1em", marginBottom: 12 }}>{end === "draw" ? "A DRAW" : s.turn === "b" ? "YOU WIN" : "THE HOUSE WINS"}</div>
            <button type="button" onClick={() => { told.current = false; setLast(null); setPicked(null); setS(startChess()); }} style={{ background: BRASS, color: "#1a0d06", border: 0, borderRadius: 8, font: "inherit", fontWeight: 700, minHeight: 44, width: "100%" }}>PLAY AGAIN</button>
          </div>}
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 12, marginTop: 6 }}><b style={{ opacity: s.turn === "w" ? 1 : 0.6 }}>YOU</b><Row mine={false} /></div>
      </div>
      <div data-testid="chess-note" style={{ fontSize: 13, letterSpacing: "0.08em", minHeight: 20 }}>{word}</div>
      <button type="button" data-testid="chess-close" onClick={onClose} style={{ background: "#000", color: INK, border: `1px solid ${BRASS}`, borderRadius: 8, font: "inherit", fontSize: 13, padding: "0 18px", minHeight: 44 }}>LEAVE THE TABLE</button>
    </div>
  );
}

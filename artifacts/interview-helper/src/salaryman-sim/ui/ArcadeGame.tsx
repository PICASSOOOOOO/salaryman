import { useEffect, useRef, useState } from "react";

/**
 * The arcade cabinet (user, Dec 18: floor models can't be used in the stores, "except arcade cabinet games"): one coin, one
 * 30-second game. COIN RUSH: coins (ƒ) and falling bricks (#) drop down the screen; slide left and right to catch coins
 * and dodge bricks. Three bricks and it's over. Working name; the user can rename it.
 */
const W = 15, H = 12, TICK = 130, GAME_MS = 30_000;
type Drop = { x: number; y: number; coin: boolean };
const HI_KEY = "salaryman.arcade.hi";

export function ArcadeGame({ onClose, onScore }: { onClose: () => void; onScore: (score: number) => void }) {
  const [x, setX] = useState(Math.floor(W / 2));
  const [drops, setDrops] = useState<Drop[]>([]);
  const [score, setScore] = useState(0);
  const [hits, setHits] = useState(0);
  const [left, setLeft] = useState(GAME_MS);
  const [over, setOver] = useState(false);
  const hi = useRef(Number(localStorage.getItem(HI_KEY) ?? 0) || 0);
  const st = useRef({ x, drops, score, hits, over });
  st.current = { x, drops, score, hits, over };
  const reported = useRef(false);
  useEffect(() => {
    const start = Date.now();
    const t = window.setInterval(() => {
      const s = st.current;
      if (s.over) return;
      const remain = GAME_MS - (Date.now() - start);
      setLeft(Math.max(0, remain));
      let sc = s.score, hit = s.hits;
      const moved = s.drops.map((d) => ({ ...d, y: d.y + 1 })).filter((d) => {
        if (d.y === H - 1 && d.x === s.x) { if (d.coin) sc += 10; else hit += 1; return false; }
        return d.y < H;
      });
      if (Math.random() < 0.55) moved.push({ x: Math.floor(Math.random() * W), y: 0, coin: Math.random() < 0.6 });
      setDrops(moved); setScore(sc); setHits(hit);
      if (hit >= 3 || remain <= 0) setOver(true);
    }, TICK);
    return () => window.clearInterval(t);
  }, []);
  useEffect(() => {
    if (!over || reported.current) return;
    reported.current = true;
    if (score > hi.current) { hi.current = score; try { localStorage.setItem(HI_KEY, String(score)); } catch { /* private mode */ } }
    onScore(score);
  }, [over, score, onScore]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === "Escape") { onClose(); e.preventDefault(); }
      else if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") { setX((v) => Math.max(0, v - 1)); e.preventDefault(); }
      else if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") { setX((v) => Math.min(W - 1, v + 1)); e.preventDefault(); }
      else return;
      e.stopPropagation();
    };
    window.addEventListener("keydown", k, true);
    return () => window.removeEventListener("keydown", k, true);
  }, [onClose]);
  const rows: string[] = [];
  for (let y = 0; y < H; y++) {
    let r = "";
    for (let c = 0; c < W; c++) {
      const d = drops.find((q) => q.x === c && q.y === y);
      r += y === H - 1 && c === x ? "▲" : d ? (d.coin ? "ƒ" : "#") : "·";
    }
    rows.push(`│${r}│`);
  }
  const pad = { background: "#05010a", color: "#ff5fd2", border: "1px solid #ff5fd2", borderRadius: 8, fontFamily: "inherit", fontSize: 22, width: 64, height: 48 } as const;
  return (
    <div data-ui-panel="" data-ui-modal="" data-testid="arcade-game" style={{ position: "absolute", left: "50%", top: "50%", transform: "translate(-50%,-50%)", zIndex: 62, background: "#05010a", color: "#ff5fd2", fontFamily: "ui-monospace, Menlo, monospace", border: "2px solid #ff5fd2", borderRadius: 16, padding: 16, boxShadow: "0 0 28px rgba(255,95,210,.45)", textShadow: "0 0 6px rgba(255,95,210,.5)", textAlign: "center" }}>
      <div style={{ letterSpacing: "0.2em", marginBottom: 6 }}>COIN RUSH</div>
      <div style={{ fontSize: 12, marginBottom: 6, color: "#5ff2ff" }}>{`SCORE ${score}  ·  ${"♥".repeat(Math.max(0, 3 - hits))}  ·  ${Math.ceil(left / 1000)}s  ·  HI ${Math.max(hi.current, score)}`}</div>
      <pre style={{ margin: 0, fontSize: 18, lineHeight: "20px" }}>{`┌${"─".repeat(W)}┐\n${rows.join("\n")}\n└${"─".repeat(W)}┘`}</pre>
      {over ? (
        <div style={{ marginTop: 10 }}>
          <div>{`GAME OVER · ${score}`}</div>
          <button type="button" onClick={onClose} style={{ ...pad, width: 120, fontSize: 14, marginTop: 8 }} data-testid="arcade-close">LEAVE</button>
        </div>
      ) : (
        <div style={{ display: "flex", gap: 12, justifyContent: "center", marginTop: 10 }}>
          <button type="button" onPointerDown={() => setX((v) => Math.max(0, v - 1))} style={pad}>◀</button>
          <button type="button" onPointerDown={() => setX((v) => Math.min(W - 1, v + 1))} style={pad}>▶</button>
        </div>
      )}
      <div style={{ fontSize: 10, opacity: 0.6, marginTop: 8 }}>CATCH ƒ · DODGE #</div>
    </div>
  );
}

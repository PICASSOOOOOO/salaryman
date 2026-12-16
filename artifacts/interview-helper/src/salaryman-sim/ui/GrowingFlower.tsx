import { useEffect, useRef } from "react";

/** A flower made of glowing dots that grows with `progress` (0..1). Black base, green stem, magenta to white petals. */
export function GrowingFlower({ progress, size = 220 }: { progress: number; size?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const prog = useRef(progress);
  prog.current = progress;
  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const ctx = cv.getContext("2d");
    if (!ctx) return;
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const stem = Array.from({ length: 260 }, () => ({ t: rnd(), j: (rnd() - 0.5) * 2 }));
    const petals = Array.from({ length: 900 }, () => ({ a: rnd() * 6.283, r: Math.sqrt(rnd()), h: rnd(), n: Math.floor(rnd() * 6) }));
    const motes = Array.from({ length: 30 }, () => ({ x: rnd(), y: rnd(), s: 0.3 + rnd() }));
    let raf = 0;
    const draw = (ms: number) => {
      const w = cv.width, h = cv.height, p = prog.current;
      ctx.fillStyle = "#000";
      ctx.fillRect(0, 0, w, h);
      const baseX = w / 2, baseY = h - 8;
      const stemLen = h * 0.52 * Math.min(1, p / 0.45);
      const sway = Math.sin(ms / 1800) * 3;
      const bx = (t: number) => baseX + Math.sin(t * 2.2) * 10 + sway * t;
      for (const s of stem) {
        if (s.t * stemLen > stemLen) continue;
        const y = baseY - s.t * stemLen;
        ctx.fillStyle = `rgba(80,${180 + s.t * 60 | 0},110,${0.5 + s.t * 0.4})`;
        ctx.fillRect(bx(s.t) + s.j * 1.2, y, 1.5, 1.5);
      }
      const open = Math.max(0, Math.min(1, (p - 0.35) / 0.65));
      const cx = bx(1), cy = baseY - stemLen;
      if (open > 0) {
        const R = h * 0.26 * open;
        for (const q of petals) {
          const lobe = Math.abs(Math.sin((q.n + 0.5) * 1.047 + q.a * 0.5));
          const rr = q.r * R * (0.35 + 0.65 * lobe);
          const x = cx + Math.cos(q.a) * rr * 1.1;
          const y = cy + Math.sin(q.a) * rr * 0.55 - rr * 0.35 * (1 - open * 0.4);
          const k = Math.min(1, q.r * 1.1);
          ctx.fillStyle = `rgba(${255},${(90 + k * 150) | 0},${(170 + k * 80) | 0},${0.35 + q.h * 0.55})`;
          ctx.fillRect(x, y, 1.6, 1.6);
        }
      }
      for (const m of motes) {
        const y = (m.y + ms / (30000 * m.s)) % 1;
        ctx.fillStyle = "rgba(255,179,71,0.5)";
        ctx.fillRect(m.x * w, h - y * h, 1.2, 1.2);
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, []);
  return <canvas ref={ref} width={size} height={size} aria-hidden style={{ backgroundColor: "#000", width: size, height: size }} />;
}

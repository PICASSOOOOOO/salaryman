import { useState } from "react";

/** SPELUNKR on the tower's TVs (user, Dec 21: "it's a free tv site to watch tv. embed it"): spelunkr.tv runs
 *  24/7 channels of Internet Archive video. A CRT TV opens it in a curved, dark screen inside the sim; if the
 *  site won't load in a frame, OPEN IN A NEW TAB still works. */
export const SPELUNKR_URL = "https://spelunkr.tv";

export function TvScreen({ onClose }: { onClose: () => void }) {
  const [loaded, setLoaded] = useState(false);
  return (
    <div data-testid="tv-screen" className="fixed inset-0 z-[80] flex items-center justify-center bg-black/85 p-3" onPointerDown={(e) => e.stopPropagation()}>
      <div className="flex w-full max-w-[880px] flex-col gap-2 rounded-[18px] border-[10px] border-[#3a2616] bg-[#1a120a] p-3 shadow-[0_0_40px_#00000080]">
        <div className="relative w-full overflow-hidden rounded-[28px] bg-black" style={{ aspectRatio: "4 / 3", boxShadow: "inset 0 0 60px #000, 0 0 24px #2b6cff55" }}>
          {!loaded && <p className="absolute inset-0 flex items-center justify-center font-mono text-xs tracking-[0.3em] text-[#5ae8ff]">TUNING IN · SPELUNKR</p>}
          <iframe title="SPELUNKR" src={SPELUNKR_URL} onLoad={() => setLoaded(true)} className="absolute inset-0 h-full w-full border-0" allow="autoplay; fullscreen; encrypted-media" referrerPolicy="no-referrer" />
          <div className="pointer-events-none absolute inset-0" style={{ background: "repeating-linear-gradient(0deg, #0000 0 2px, #0003 2px 3px)", borderRadius: 28 }} />
        </div>
        <div className="flex items-center gap-2 font-mono text-[11px] tracking-[0.2em]">
          <span className="text-[#a8864f]">SPELUNKR · OLD TV FROM THE INTERNET ARCHIVE</span>
          <a href={SPELUNKR_URL} target="_blank" rel="noopener noreferrer" className="ml-auto border border-[#5ae8ff] bg-black px-3 py-2 text-[#5ae8ff]" data-testid="link-tv-newtab">OPEN IN A NEW TAB ↗</a>
          <button type="button" onClick={onClose} className="border border-[#ffb347] bg-black px-3 py-2 text-[#ffb347]" data-testid="button-tv-close">TURN AWAY</button>
        </div>
      </div>
    </div>
  );
}

import { useState } from "react";
import type { SimSettings, PaintLevel } from "../settings";
import { Icon, StatusBoard, type Status } from "./TerminalLink";
import { BusinessPanel } from "./BusinessPanel";
import { AsciiFrame } from "./AsciiFrame";

type Props = {
  status: Status;
  settings: SimSettings;
  onChange: (next: SimSettings) => void;
  onResume: () => void;
  /** Show or hide the tower map (also the M key). */
  onMap: () => void;
  mapOpen: boolean;
};

const amber = "#ffb347";
type View = "main" | "settings" | "business";

/** TERMINAL LINK: the sim's own menu. Settings, with a sub-group for each kind, and the business view live here and nowhere else on the site. */
export function SimMenu({ status, settings, onChange, onResume, onMap, mapOpen }: Props) {
  const [view, setView] = useState<View>("main");
  const hasBusiness = /picasso|pablo/i.test(status.org ?? "");
  const btn = "flex min-h-10 items-center justify-start gap-2 border border-[#6b5433] px-3 font-mono text-xs tracking-[0.18em]";
  const dark = { background: "#05060a", color: amber } as const;
  const seg = (on: boolean) => ({ background: on ? "#3a2a10" : "#05060a", color: on ? "#fff0c6" : amber, borderColor: on ? "#fff0c6" : "#6b5433" });
  return (
    <div data-testid="panel-sim-menu" className="absolute inset-0 z-30" style={{ color: amber }} onClick={onResume}>
      {/* drops down under the terminal button like the fiat board; everything left-justified */}
      <AsciiFrame modal title="TERMINAL LINK" className="absolute right-3 max-h-[80vh] w-[min(260px,calc(100vw-24px))] space-y-2 overflow-y-auto text-left sm:right-6" style={{ top: 62 }}>
        <div onClick={(e) => e.stopPropagation()} className="space-y-2">
        <div className="flex items-center justify-start gap-2 font-mono" aria-label="Terminal link">
          <span className="flex items-center gap-2">{Icon.link}</span>
          {view !== "main" && <button type="button" data-testid="button-menu-back" aria-label="Back" className="h-9 w-9 border border-[#6b5433] text-lg" style={dark} onClick={() => setView("main")}>←</button>}
        </div>

        {view === "main" && (
          <>
            <StatusBoard s={status} />
            <div className="grid gap-1.5 pt-1">
              <button type="button" data-testid="button-menu-resume" className={btn} style={dark} onClick={onResume}>{Icon.play}<span>BACK TO WORK</span></button>
              <button type="button" data-testid="button-menu-map" className={btn} style={seg(mapOpen)} onClick={onMap}>{Icon.org}<span>TOWER MAP (M)</span></button>
              <button type="button" data-testid="button-menu-settings" className={btn} style={dark} onClick={() => setView("settings")}>{Icon.gear}<span>SETTINGS</span></button>
              {hasBusiness && <button type="button" data-testid="button-menu-business" className={btn} style={dark} onClick={() => setView("business")}>{Icon.org}<span>BUSINESS</span></button>}
            </div>
          </>
        )}

        {view === "settings" && (
          <div data-testid="panel-settings" className="space-y-3">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-[10px] tracking-[0.3em] text-[#a8864f]">{Icon.sound}<span>SOUND</span></div>
              <div className="grid grid-cols-2 gap-1.5">
                <button type="button" data-testid="button-menu-sound-on" className={btn} style={seg(!settings.muted)} onClick={() => onChange({ ...settings, muted: false })}>{Icon.sound}<span>ON</span></button>
                <button type="button" data-testid="button-menu-sound-off" className={btn} style={seg(settings.muted)} onClick={() => onChange({ ...settings, muted: true })}>{Icon.mute}<span>OFF</span></button>
              </div>
            </div>
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-[10px] tracking-[0.3em] text-[#a8864f]">{Icon.paint}<span>GRAPHICS</span></div>
              <div className="grid grid-cols-3 gap-1.5">
                {(["LETTERS", "SOFT", "PAINTED"] as const).map((label, i) => (
                  <button key={label} type="button" data-testid={`button-menu-gfx-${label.toLowerCase()}`} className={btn} style={seg(settings.paint === i)} onClick={() => onChange({ ...settings, paint: i as PaintLevel })}>{label}</button>
                ))}
              </div>
              <button type="button" data-testid="button-menu-fps" className={btn} style={seg(settings.fps)} onClick={() => onChange({ ...settings, fps: !settings.fps })}><span>FPS METER {settings.fps ? "ON" : "OFF"}</span></button>
            </div>
          </div>
        )}

        {view === "business" && <BusinessPanel orgName={status.org ?? ""} />}
        </div>
      </AsciiFrame>
    </div>
  );
}

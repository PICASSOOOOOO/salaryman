import { useState } from "react";
import type { SimSettings, PaintLevel } from "../settings";

type Props = {
  settings: SimSettings;
  onChange: (next: SimSettings) => void;
  onResume: () => void;
  onQuit: () => void;
  onNewGame: () => void;
};

const amber = "#ffb347";

/** SALARYMAN's own menu: its settings live here and nowhere else on the site. */
export function SimMenu({ settings, onChange, onResume, onQuit, onNewGame }: Props) {
  const [confirmNew, setConfirmNew] = useState(false);
  const row = "block w-full border border-[#6b5433] bg-black/70 px-4 py-3 text-left font-mono text-sm tracking-[0.18em] hover:bg-[#2a1f10]";
  return (
    <div data-testid="panel-sim-menu" className="absolute inset-0 z-30 flex items-center justify-center bg-black/70" style={{ color: amber }}>
      <div className="w-[min(320px,calc(100vw-32px))] space-y-2 border border-[#6b5433] bg-black/95 p-4">
        <h2 className="mb-2 font-mono text-sm tracking-[0.28em]">MENU</h2>
        <button type="button" data-testid="button-menu-resume" className={row} onClick={onResume}>RESUME</button>
        <button type="button" data-testid="button-menu-sound" className={row} onClick={() => onChange({ ...settings, muted: !settings.muted })}>
          SOUND · {settings.muted ? "OFF" : "ON"}
        </button>
        <button type="button" data-testid="button-menu-paint" className={row} onClick={() => onChange({ ...settings, paint: ((settings.paint + 1) % 3) as PaintLevel })}>
          PAINT · {["LETTERS", "SOFT", "PAINTED"][settings.paint]}
        </button>
        <button type="button" data-testid="button-menu-new-game" className={row} onClick={() => (confirmNew ? onNewGame() : setConfirmNew(true))}>
          {confirmNew ? "TAP AGAIN · ERASE SAVE" : "NEW GAME"}
        </button>
        <button type="button" data-testid="button-menu-quit" className={row} onClick={onQuit}>QUIT TO THE OFFICE</button>
      </div>
    </div>
  );
}

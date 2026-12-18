import { useEffect, useState } from "react";
import { KEY_ACTIONS, bindKey, captureNextKey, keyFor, keyName, onKeymapChange, resetKeys } from "../data/keymap";

/** SETTINGS > CONTROLS · KEYBOARD: tap an action, press a key. A key already in use swaps over. */
export function KeyboardMap() {
  const [, setTick] = useState(0);
  const [waiting, setWaiting] = useState<string | null>(null);
  useEffect(() => onKeymapChange(() => setTick((t) => t + 1)), []);
  useEffect(() => () => captureNextKey(null), []);
  const pick = (id: string) => {
    if (waiting === id) { captureNextKey(null); setWaiting(null); return; }
    setWaiting(id);
    captureNextKey((code) => { setWaiting(null); if (code) bindKey(id, code); });
  };
  const changed = KEY_ACTIONS.some((a) => keyFor(a.id) !== a.code);
  return (
    <div className="space-y-1" data-testid="panel-menu-keys">
      <div className="flex items-center justify-between text-[10px] tracking-[0.3em] text-[#a8864f]">
        <span>CONTROLS · KEYBOARD</span>
        {changed && <button type="button" data-testid="button-keys-reset" onClick={resetKeys} className="px-1.5 py-0.5 font-mono text-[9px] text-[#ffb347]" style={{ background: "#05060a", border: "1px solid #6b5433" }}>RESET</button>}
      </div>
      {KEY_ACTIONS.map((a) => {
        const code = keyFor(a.id), on = waiting === a.id;
        return (
          <div key={a.id} className="flex items-center justify-between gap-2 font-mono text-[10px]">
            <span className="text-[#a8864f]">{a.label}</span>
            <button type="button" data-testid={`button-key-${a.id}`} onClick={() => pick(a.id)} className="min-w-[64px] px-2 py-1 text-[#ffb347]" style={{ background: on ? "#2a1f10" : "#05060a", border: `1px solid ${on ? "#ffb347" : code !== a.code ? "#3fd7d7" : "#6b5433"}` }}>
              {on ? "PRESS A KEY" : keyName(code)}
            </button>
          </div>
        );
      })}
      <div className="font-mono text-[9px] text-[#6b5433]">ARROWS, ENTER AND CTRL ALSO WORK. ESC CANCELS.</div>
    </div>
  );
}

import type { CSSProperties, ReactNode } from "react";

const amber = "#ffb347";
const rule = (ch: string) => ch.repeat(160);

/**
 * The sim's panel style: black, monospace, framed in ASCII box-drawing characters like the world itself.
 * Every menu and board uses it, so nothing in the sim looks like a web page. Backgrounds are set inline.
 */
export function AsciiFrame({ title, onClose, children, className, style, testId, modal }: { title?: string; onClose?: () => void; children: ReactNode; className?: string; style?: CSSProperties; testId?: string; /** A menu that owns the arrows, Tab and Enter while it is open. */ modal?: boolean }) {
  const row: CSSProperties = { overflow: "hidden", whiteSpace: "pre", lineHeight: "12px", fontSize: 11, height: 12, color: "#8a6a35", display: "flex", alignItems: "center" };
  return (
    <div data-testid={testId} data-ui-panel="" data-ui-modal={modal ? "" : undefined} className={className} style={{ background: "#05060a", color: amber, fontFamily: "ui-monospace, Menlo, monospace", boxShadow: "0 0 18px rgba(0,0,0,.7)", ...style }}>
      <div style={row} aria-hidden="true">
        <span>╔═</span>
        {title && <span style={{ color: amber, letterSpacing: "0.16em", fontSize: 11 }}>{`[ ${title} ]`}</span>}
        <span style={{ overflow: "hidden", flex: 1 }}>{rule("═")}</span>
        {onClose ? <button type="button" data-testid="button-close-interaction" aria-label="Close" onClick={onClose} style={{ color: amber, background: "transparent", padding: "0 6px", fontSize: 13, lineHeight: "12px" }}>[×]</button> : null}
        <span>╗</span>
      </div>
      <div style={{ borderLeft: "1px solid #6b5433", borderRight: "1px solid #6b5433", padding: "8px 10px", margin: "0 3px" }}>{children}</div>
      <div style={row} aria-hidden="true"><span>╚</span><span style={{ overflow: "hidden", flex: 1 }}>{rule("═")}</span><span>╝</span></div>
    </div>
  );
}

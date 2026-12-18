/** True when a key press is going into a text box, so the game must leave it alone (user, Dec 18: "typing engages the game controls"). */
export function isTyping(e: Event): boolean {
  const t = e.target as HTMLElement | null;
  if (!t) return false;
  const tag = t.tagName;
  return tag === "TEXTAREA" || tag === "SELECT" || t.isContentEditable || (tag === "INPUT" && !/^(button|checkbox|radio|range|submit|reset|file|color)$/i.test((t as HTMLInputElement).type));
}

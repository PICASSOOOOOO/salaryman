/**
 * The payphone's numbers. A call reaches the tower's own lines for now; calling another player
 * (the real person, through CALLL HOME) comes with proximity comms.
 */
export type PhoneContext = { cash: number; bank: number; debt: number; credit: number; hour: number };
export type PhoneLine = { id: string; name: string; number: string; answer: (c: PhoneContext) => string };

const fmt = (v: number) => Math.floor(v * 100 + 1e-6) / 100;

export const PHONEBOOK: PhoneLine[] = [
  { id: "front-desk", name: "FRONT DESK", number: "100", answer: (c) => (c.hour >= 23 || c.hour < 6 ? "Night desk. Reception opens at six. CLASSIFIEDS are on the board by the door." : "Front desk, Shadow Tower. CLASSIFIEDS are on the board; hostel beds are assigned here.") },
  { id: "banco-ombra", name: "BANCO OMBRA", number: "200", answer: (c) => (c.debt > 0 ? `Banco Ombra. You owe ƒ${fmt(c.debt)}. Pay at any machine, or ask about a plan.` : `Banco Ombra. Balance ƒ${fmt(c.bank)}. Credit score ${Math.round(c.credit)}. Thank you for banking with Pablo Corp.`) },
  { id: "lumen-care", name: "LUMEN CARE CLINIC", number: "911", answer: () => "Lumen Care, Mezzanine. We never close. If you are bleeding, come in now; walk, do not run." },
  { id: "shadow-space", name: "SHADOW SPACE", number: "300", answer: () => "SHADOW SPACE real estate, lobby west. Tours are free; an agent meets you at the door." },
  { id: "security", name: "TOWER SECURITY", number: "400", answer: () => "Security desk. Report what you saw to an officer in person; we do not act on calls alone." },
  { id: "radio", name: "SHADOW TOWER RADIO", number: "777", answer: () => "Shadow Tower Radio request line. The station hears you. Keep listening." },
];

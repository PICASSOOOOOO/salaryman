import { describe, expect, it } from "vitest";
import { LOBBY_NPCS } from "./lobby";
import { LOBBY_JOBS, PUBLIC_EMPLOYER, incumbentName, turnovers } from "./npc-jobs";

describe("npc jobs", () => {
  it("every lobby NPC works for Pablo Corp with a duty", () => {
    for (const npc of LOBBY_NPCS.filter((n) => n.id !== "lobby-toru")) { // Toru lives on tips, not a Pablo Corp wage
      expect(LOBBY_JOBS[npc.id]?.employer).toBe(PUBLIC_EMPLOYER);
      expect(LOBBY_JOBS[npc.id]?.duty.length).toBeGreaterThan(5);
    }
  });
  it("turnover is deterministic and about 20% per month", () => {
    const later = Date.UTC(2036, 0, 1);
    expect(turnovers("x", later)).toBe(turnovers("x", later));
    let total = 0;
    for (let i = 0; i < 200; i++) total += turnovers(`npc-${i}`, later);
    const months = Math.floor((later - Date.UTC(2026, 0, 1)) / (30 * 24 * 3600 * 1000));
    expect(total / (200 * months)).toBeGreaterThan(0.15);
    expect(total / (200 * months)).toBeLessThan(0.25);
  });
  it("keeps the original name until the post turns over", () => {
    expect(incumbentName("lobby-receptionist", "Mara Chen", Date.UTC(2026, 0, 2))).toBe("Mara Chen");
    expect(incumbentName("lobby-receptionist", "Mara Chen", Date.UTC(2040, 0, 1))).not.toBe("");
  });
});

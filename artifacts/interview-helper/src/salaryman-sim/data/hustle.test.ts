import { describe, expect, it } from "vitest";
import {HUSTLE_MODELS, MAX_BACK_HOURS, agentHour, agentLevel, agentStatus, newAgent, sandboxesFor, settle, towerAgents} from "./hustle";

const H = 3_600_000, T = 500_000 * H;
describe("HUSTLE", () => {
  it("pays each whole hour once", () => {
    const a = newAgent("ledger", "ONLINE STORE", false, T);
    expect(settle([a], T + H / 2, 2).net).toBe(0);
    const r = settle([a], T + 3 * H, 2);
    expect(r.agents[0].hours).toBe(3);
    expect(r.agents[0].earned).toBe(r.net);
    expect(settle(r.agents, T + 3 * H, 2).net).toBe(0);
  });
  it("caps the time away, and pays nothing paused or without a sandbox", () => {
    const a = newAgent("oracle", "AD AGENCY", false, T);
    expect(settle([a], T + 100 * H, 2).agents[0].hours).toBe(MAX_BACK_HOURS);
    expect(settle([{ ...a, paused: true }], T + 5 * H, 2).net).toBe(0);
    expect(settle([a], T + 5 * H, 0).net).toBe(0);
  });
  it("every model makes money over time and pays back its hire in weeks, not hours", () => {
    for (const m of HUSTLE_MODELS) {
      let sum = 0;
      for (let h = 0; h < 2000; h++) sum += agentHour({ id: "x", model: m.id, hours: 0 }, h);
      const perHour = sum / 2000;
      expect(perHour).toBeGreaterThan(0);
      expect(m.hire / perHour).toBeGreaterThan(72);
    }
  });
  it("levels slowly, better terminals run more, and the shops run on the same agents", () => {
    expect(agentLevel(0)).toBe(1); expect(agentLevel(6)).toBe(2); expect(agentLevel(1e6)).toBe(10);
    expect(sandboxesFor(6500)).toBeLessThan(sandboxesFor(95000));
    expect(towerAgents(T).length).toBeGreaterThan(20);
    expect(towerAgents(T)).toEqual(towerAgents(T));
  });
  it("tells the MONITOR what each agent is doing", () => {
    const now = 1_800_000_000_000, a = newAgent("ledger", "AD AGENCY", false, now);
    expect(agentStatus(a, 0, 2, null, now).state).toBe("working");
    expect(agentStatus(a, 0, 2, a.id, now)).toEqual({ text: "ON A REAL TASK", state: "task" });
    expect(agentStatus(a, 2, 2, null, now).text).toContain("NO SANDBOX");
    expect(agentStatus({ ...a, paused: true }, 0, 2, null, now).text).toBe("PAUSED");
    // the figure shown is exactly what the next settlement pays
    const paid = settle([a], now + 3_600_000, 2).net;
    expect(agentStatus(a, 0, 2, null, now).text).toContain(Math.abs(paid).toLocaleString("en-US"));
  });
});

import { describe, expect, it } from "vitest";
import { newAgent, settle, type HustleAgent } from "./hustle";
import { bestToSteal, COPIED_MS, copyIt, ipDamages, ipTick, STOLEN_IP } from "./ip";
import { newCase, winOdds } from "./lawsuit";

const H = 3_600_000, T = 499_000 * H;
const agent = (id: string, more: Partial<HustleAgent> = {}): HustleAgent => ({ ...newAgent("ledger", "NEWSLETTER", false, T), id, hours: 60, earned: 9000, ...more });
const run = (a: HustleAgent, hours: number) => { let l = [a], copied = 0, sued = 0; for (let h = 0; h < hours; h++) { const r = ipTick(l, T + h * H); l = r.agents; copied += r.events.filter((e) => e.kind === "copied").length; sued += r.events.filter((e) => e.kind === "sued").length; } return { copied, sued }; };

describe("stolen ideas", () => {
  it("a business that works gets copied now and then, a registered one rarely, a new one never", () => {
    const n = (more: Partial<HustleAgent>) => Array.from({ length: 60 }, (_, i) => run(agent(`a${i}`, more), 24 * 7).copied).reduce((a, b) => a + b, 0) / 60;
    const plain = n({}), registered = n({ registered: true });
    expect(plain).toBeGreaterThan(0.8); expect(plain).toBeLessThan(2.6); expect(registered).toBeLessThan(plain * 0.4);
    expect(n({ hours: 3 })).toBe(0); expect(n({ paused: true })).toBe(0);
  });
  it("opening the game never lands one by itself", () => { for (let i = 0; i < 400; i++) expect(ipTick([agent(`z${i}`)], T + i * H).events).toEqual([]); });
  it("a copycat takes a cut of the hours that make money, and gives up after three days", () => {
    const a = agent("x"), hit = copyIt(a, "Cafe", T), net = (x: HustleAgent) => settle([x], T + 20 * H, 4).net;
    expect(net(hit)).toBeLessThan(net(a) * 0.75); expect(net(hit)).toBeGreaterThan(0);
    expect(net({ ...a, copying: { shop: "Cafe", until: T + 48 * H } })).toBeGreaterThan(net(a) * 1.2);
    const r = ipTick([hit], T + COPIED_MS); expect(r.events[0].kind).toBe("faded"); expect(r.agents[0].copied).toBeUndefined();
  });
  it("winning in court stops it; losing does not; registering makes the case stronger", () => {
    const hit = copyIt(agent("x"), "Cafe", T), c = newCase("plaintiff", "rival", ipDamages(hit), "01-20", T + H, new Set(), STOLEN_IP);
    expect(c.claim).toBe(STOLEN_IP);
    expect(ipTick([hit], T + 2 * H, [{ ...c, outcome: "lost" }]).agents[0].copied).toBeDefined();
    expect(ipTick([hit], T + 2 * H, [{ ...c, outcome: "won" }]).events[0].kind).toBe("stopped");
    const b = { brains: 2, suits: 0 }; expect(winOdds({ ...c, proof: true }, b)).toBeGreaterThan(winOdds(c, b) + 0.1);
  });
  it("copying a shop can end in court, once", () => {
    const caught = Array.from({ length: 80 }, (_, i) => run(agent(`c${i}`, { hours: 3, copying: { shop: "Cafe", until: T + 48 * H } }), 47).sued);
    expect(Math.max(...caught)).toBe(1); const k = caught.filter(Boolean).length; expect(k).toBeGreaterThan(30); expect(k).toBeLessThan(75);
  });
  it("a thief takes the best business nobody registered", () => { expect(bestToSteal([agent("a", { earned: 100 }), agent("b", { earned: 900 }), agent("c", { earned: 5000, registered: true })])?.id).toBe("b"); });
});

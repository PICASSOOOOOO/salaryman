import { describe, expect, it } from "vitest";
import { ROSTER } from "./roster";
import { answerKnock, mayEnter, officeDoorId, officeOwnerId } from "./access";

describe("private offices", () => {
  const manager = ROSTER.find((n) => n.id === officeOwnerId("03-tea"))!;
  const lead = ROSTER.find((n) => n.unitId === "03-tea" && n.rank === "shift-lead")!;
  const director = ROSTER.find((n) => n.rank === "director")!;
  it("lets the owner and their superiors in, never their staff", () => {
    expect(officeDoorId("03-tea")).toBe("office-03-tea");
    expect(mayEnter(manager.id, manager.id)).toBe(true);
    expect(mayEnter(director.id, manager.id)).toBe(true);
    expect(mayEnter(lead.id, manager.id)).toBe(false);
  });
  it("answers a knock by who is in, the hour and their temper", () => {
    expect(answerKnock(manager, 3).admit).toBe(false);
    const answers = new Set(ROSTER.filter((n) => n.rank === "manager").map((n) => answerKnock(n, 10).line.split(" ")[0]));
    expect(answers.size).toBeGreaterThan(2);
    const warm = ROSTER.find((n) => n.rank === "manager" && n.personality.temper === "warm")!;
    expect(answerKnock(warm, 10).admit).toBe(true);
  });
  it("keeps the crew together: the office is at the back of the shop and the shift lead sits right outside its door", async () => {
    const { buildTowerFloor } = await import("./tower-floors");
    const { data } = buildTowerFloor("02");
    const lead = data.props!.find((p) => p.id.startsWith("leaddesk-"))!;
    const door = data.props!.find((p) => p.id === `office-${lead.id.slice("leaddesk-".length)}`)!;
    expect(Math.abs(lead.y - door.y)).toBeLessThanOrEqual(1);
    expect(Math.abs(lead.x - door.x)).toBeLessThanOrEqual(6);
    expect(door.x < 60 || door.x > 168).toBe(true);
  });
});

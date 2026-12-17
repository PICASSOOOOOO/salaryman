import { describe, expect, it } from "vitest";
import { lookFor, lookForUnit } from "./role-looks";
describe("role looks", () => {
  it("dresses people by their unit", () => {
    expect(lookForUnit("02-banco-ombra")).toBe("banker");
    expect(lookForUnit("B5-power-station")).toBe("crew");
    expect(lookForUnit("02-lumen-care-clinic")).toBe("medic");
    expect(lookForUnit("04-cafe")).toBe("shopkeeper");
    expect(lookFor("thief-0", "visitor", () => undefined)).toBe("thief");
  });
});

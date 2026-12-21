import { describe, it, expect } from "vitest";
import { pickRescuer } from "./rescue";
describe("rescue", () => {
  it("family first, then nearest, never the busy", () => {
    const bond = (a: string) => (a === "mom" ? "family" : a === "pal" ? "friend" : null) as never;
    const r = pickRescuer({ id: "kid", x: 0, y: 0 }, [{ id: "pal", x: 1, y: 0, busy: false }, { id: "mom", x: 9, y: 0, busy: false }, { id: "x", x: 1, y: 1, busy: false, security: true }], bond);
    expect(r?.id).toBe("mom");
    expect(pickRescuer({ id: "kid", x: 0, y: 0 }, [{ id: "mom", x: 2, y: 0, busy: true }], bond)).toBeNull();
    expect(pickRescuer({ id: "kid", x: 0, y: 0 }, [{ id: "mom", x: 40, y: 0, busy: false }], bond)).toBeNull();
  });
});

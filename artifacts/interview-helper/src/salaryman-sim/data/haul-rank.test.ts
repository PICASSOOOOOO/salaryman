import { it, expect } from "vitest";
import { rankOf } from "./haul-rank";
it("ranks by crates", () => { expect(rankOf(0).name).toBe("ROOKIE"); expect(rankOf(30).name).toBe("FREIGHT HAND"); expect(rankOf(200).bonus).toBe(0.5); });

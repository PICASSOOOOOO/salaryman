import { atMarket } from "./pablo-corp";
import { describe, expect, it } from "vitest";
import { BOARD_SIZE, JOBS, jobsOnBoard, msLeft, parseActiveJob, wageDue } from "./jobs";

describe("work loop", () => {
  it("shows the same board to everyone within an hour, and rotates by the hour", () => {
    const t = Date.UTC(2026, 11, 16, 5, 10);
    expect(jobsOnBoard(t)).toHaveLength(BOARD_SIZE);
    expect(jobsOnBoard(t)).toEqual(jobsOnBoard(t + 20 * 60_000));
    expect(jobsOnBoard(t)).not.toEqual(jobsOnBoard(t + 3600_000));
  });
  it("pays only when the time is up, once", () => {
    const j = JOBS[0];
    const a = { id: j.id, startedAt: 1_000_000 };
    expect(wageDue(a, a.startedAt + 60_000)).toBe(0);
    expect(msLeft(a, a.startedAt)).toBe(j.minutes * 60_000);
    expect(wageDue(a, a.startedAt + j.minutes * 60_000)).toBe(atMarket(j.wageFiat));
    expect(wageDue(null, 1)).toBe(0);
  });
  it("parses saves defensively", () => {
    expect(parseActiveJob({ id: "bulbs", startedAt: 5 })).toEqual({ id: "bulbs", startedAt: 5 });
    expect(parseActiveJob({ id: "nope", startedAt: 5 })).toBeNull();
    expect(parseActiveJob("x")).toBeNull();
  });
});

import { jobTakenBy } from "./jobs";
describe("crew", () => {
  it("takes the first board jobs", () => {
    expect(jobTakenBy(0)).toBe("Ode");
    expect(jobTakenBy(2)).toBeNull();
  });
});

import { describe, it, expect } from "vitest";
import { levelOf, paceFactor, nextCourse, finishTraining, needsTraining } from "./training";
const day = 86_400_000;
const h = { rosterId: "x", name: "X", role: "RECEPTIONIST" as const, wage: 0, slotId: "01-a", hiredAt: 0, paidThrough: 0 };
describe("training", () => {
  it("new hires start green and need training", () => { expect(levelOf(h, 0)).toBe(15); expect(needsTraining(h, 0)).toBe(true); expect(paceFactor(15)).toBeCloseTo(1.85); });
  it("a course lands when it ends", () => {
    const t = finishTraining({ ...h, trainingUntil: 10, trainingCourse: "basics" }, 11);
    expect(levelOf(t, 11)).toBe(50); expect(nextCourse(50)?.id).toBe("pro"); expect(nextCourse(100)).toBeNull();
  });
  it("skills fade without a refresher", () => { expect(levelOf({ ...h, trained: 100, trainedAt: 0 }, 17 * day)).toBe(90); });
});
import { npcTrain, traineeOnShift } from "./training";
describe("npcs train and trainees", () => {
  it("an NPC trainer steps in after three days", () => { expect(levelOf(npcTrain(h, 3 * day), 3 * day)).toBe(50); expect(npcTrain(h, day)).toBe(h); });
  it("trainees work a short shift", () => { expect(traineeOnShift(11)).toBe(true); expect(traineeOnShift(15)).toBe(false); });
});

import { describe, expect, it } from "vitest";
import { shouldPull } from "./cloud-save";
describe("the save follows you between devices", () => {
  it("takes the account's save only when it is newer than this device's last sync", () => {
    expect(shouldPull(200, 0)).toBe(true);
    expect(shouldPull(200, 300)).toBe(false);
    expect(shouldPull(undefined, 0)).toBe(false);
  });
  it("a device syncing for the first time keeps its own save if it has come further", () => {
    expect(shouldPull(200, 0, 5, 1e9)).toBe(false);
    expect(shouldPull(200, 0, 1e9, 5)).toBe(true);
  });
});

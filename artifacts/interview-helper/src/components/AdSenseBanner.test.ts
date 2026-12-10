import { describe, expect, it } from "vitest";
import { isAdEligiblePath, readAdSlotFillStatus, shouldReloadToKeepPabloAdFree } from "./AdSenseBanner";

describe("AdSense route boundaries", () => {
  it("keeps Pablo's nebula and its subroutes ad-free", () => {
    expect(isAdEligiblePath("/pablo")).toBe(false);
    expect(isAdEligiblePath("/pablo/deck")).toBe(false);
    expect(isAdEligiblePath("/pablo/promo")).toBe(false);
  });

  it("keeps the existing public content pages eligible", () => {
    expect(isAdEligiblePath("/")).toBe(true);
    expect(isAdEligiblePath("/desktop")).toBe(true);
    expect(isAdEligiblePath("/legal/privacy")).toBe(true);
    expect(isAdEligiblePath("/comms")).toBe(false);
  });

  it("reloads into a clean document if the ad library was already loaded", () => {
    expect(shouldReloadToKeepPabloAdFree("/pablo", true)).toBe(true);
    expect(shouldReloadToKeepPabloAdFree("/pablo", false)).toBe(false);
    expect(shouldReloadToKeepPabloAdFree("/", true)).toBe(false);
  });

  it("keeps the banner hidden until Google marks the slot filled", () => {
    const makeSlot = (status: string | null) => ({
      getAttribute: (name: string) => (name === "data-ad-status" ? status : null),
      querySelector: () => null,
    }) as unknown as HTMLElement;

    expect(readAdSlotFillStatus(null)).toBe("pending");
    expect(readAdSlotFillStatus(makeSlot(null))).toBe("pending");
    expect(readAdSlotFillStatus(makeSlot("unfilled"))).toBe("unfilled");
    expect(readAdSlotFillStatus(makeSlot("filled"))).toBe("filled");
  });
});
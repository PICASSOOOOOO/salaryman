import { describe, expect, it } from "vitest";
import { SHADOW_TOWER } from "./shadow-tower";
import { validateTowerBuilding } from "../engine/tower-validation";

describe("Shadow Tower simulation data", () => {
  it("defines the requested floors, shared core, inventory, and initial occupancy", () => {
    expect(SHADOW_TOWER.floors.map(({ id, label }) => [id, label])).toEqual([
      ["B3", "Vault"],
      ["B2", "Generator"],
      ["B1", "Parking"],
      ["L", "Lobby"],
      ["01", "Mailroom"],
      ["02", "Sales"],
      ["03", "Call Center"],
      ["04", "Accounting"],
      ["05", "Marketing"],
      ["06", "Open Office"],
      ["07", "Trading"],
    ]);
    expect(SHADOW_TOWER.floorPlate.core.map(({ id }) => id)).toEqual([
      "E1",
      "E2",
      "E3",
      "service-elevator",
      "stairwell",
    ]);

    expect(SHADOW_TOWER.slots).toHaveLength(55);
    expect(SHADOW_TOWER.slots.filter(({ owner }) => owner.kind === "npc")).toHaveLength(39);
    expect(SHADOW_TOWER.slots.filter(({ owner }) => owner.kind === "vacant")).toHaveLength(16);
    expect(SHADOW_TOWER.floors.every(({ slotIds }) => slotIds.length >= 4 && slotIds.length <= 6)).toBe(true);
    expect(SHADOW_TOWER.floors.find(({ id }) => id === "06")?.playerStartSlotId).toBe("06-C");
    expect(SHADOW_TOWER.slots.find(({ id }) => id === "06-C")?.owner.kind).toBe("vacant");

    const lobbyBusinesses = SHADOW_TOWER.businesses.filter((business) => business.slotId.startsWith("L-"));
    expect(lobbyBusinesses.map(({ id }) => id)).toEqual([
      "kombini",
      "cafe",
      "payphone-booth",
      "real-estate-office",
      "computer-cafe",
    ]);
    expect(SHADOW_TOWER.businesses.find(({ id }) => id === "computer-cafe")?.type).toBe("shop");
    expect(SHADOW_TOWER.slots.find(({ id }) => id === "L-E")?.owner.kind).toBe("npc");
    expect(SHADOW_TOWER.businesses.some(({ id }) => id === "bot-agency")).toBe(false);
    expect(SHADOW_TOWER.businesses.some(({ name }) => /RECRUIT-8|INK-9|RESOLVE-7|CLOSER-X/.test(name))).toBe(false);
    expect(SHADOW_TOWER.businesses.some(({ widgetId }) => widgetId === "PABLO PRIME")).toBe(false);
    expect(SHADOW_TOWER.planOffers).toEqual([
      {
        planId: "CALLL HOME",
        includesPlanIds: [],
        purchaseSurfaces: [
          { id: "lobby-pablo-prime-counter", kind: "counter", floorId: "L", fixtureId: "pablo-prime-counter" },
          { id: "any-in-game-terminal", kind: "terminal", scope: "any" },
        ],
      },
      {
        planId: "PABLO PRIME",
        includesPlanIds: ["CALLL HOME"],
        purchaseSurfaces: [
          { id: "lobby-pablo-prime-counter", kind: "counter", floorId: "L", fixtureId: "pablo-prime-counter" },
          { id: "any-in-game-terminal", kind: "terminal", scope: "any" },
        ],
      },
    ]);
    expect(SHADOW_TOWER.floors.find(({ id }) => id === "L")?.publicFixtures).toEqual([
      { id: "pablo-prime-counter", kind: "counter", hallwayCellId: "hallway-entry", editable: false, ownable: false },
    ]);
    expect(SHADOW_TOWER.floors.find(({ id }) => id === "06")?.publicFixtures).toBeUndefined();
    expect(SHADOW_TOWER.businesses.every(({ inventory }) => inventory.length > 0 && inventory.every(({ priceFiat }) => priceFiat > 0))).toBe(true);
    expect(validateTowerBuilding(SHADOW_TOWER)).toEqual([]);
  });

  it("rejects duplicate names, units outside the hallway network, and ownable public/core space", () => {
    const duplicateName = structuredClone(SHADOW_TOWER);
    duplicateName.businesses[1].name = duplicateName.businesses[0].name;
    expect(validateTowerBuilding(duplicateName)).toContain(
      `Duplicate business name "${duplicateName.businesses[0].name.toLocaleLowerCase("en-US")}"`,
    );

    const blockedAccess = structuredClone(SHADOW_TOWER);
    blockedAccess.slots[0].hallwayAccess.cellId = "wall-north";
    expect(validateTowerBuilding(blockedAccess).some((error) => error.includes("not reachable from the public hallway"))).toBe(true);

    const mutablePublicSpace = structuredClone(SHADOW_TOWER);
    (mutablePublicSpace.floorPlate.core[0] as { ownable: boolean }).ownable = true;
    (mutablePublicSpace.floorPlate.publicCells[0] as { ownable: boolean }).ownable = true;
    const errors = validateTowerBuilding(mutablePublicSpace);
    expect(errors.some((error) => error.includes('Core element "E1" must not be ownable'))).toBe(true);
    expect(errors.some((error) => error.includes('Public cell "hallway-entry" must not be ownable'))).toBe(true);
  });

  it("keeps CALLL HOME only as a plan and links Floor 03 businesses to Customers", () => {
    expect(SHADOW_TOWER.businesses.some(({ widgetId }) => widgetId === "CALLL HOME")).toBe(false);
    expect(SHADOW_TOWER.businesses.filter(({ slotId }) => slotId.startsWith("03-")).every(({ widgetId }) => widgetId === "Customers")).toBe(true);
    expect(SHADOW_TOWER.phoneEndpoints).toEqual([
      { id: "lobby-payphone", floorId: "L", kind: "payphone", requiredPlanId: "CALLL HOME" },
      { id: "call-center-desk-phone", floorId: "03", kind: "desk_phone", requiredPlanId: "CALLL HOME" },
    ]);
  });

  it("models organization-first progression and paid, timed public workspaces", () => {
    expect(SHADOW_TOWER.progression).toEqual([
      {
        id: "organization",
        order: 1,
        actions: ["found", "join"],
        priority: "foundation-and-management",
      },
      {
        id: "office",
        order: 2,
        actions: ["rent", "buy"],
        priority: "workspace",
        prerequisiteStepId: "organization",
      },
    ]);
    expect(SHADOW_TOWER.officeOnlyPerks).toEqual({
      requiresOwnedOrRentedOffice: true,
      perks: ["private-desk-phone", "private-calls", "team-desks"],
    });

    const publicWorkspaces = SHADOW_TOWER.publicWorkspaces;
    expect(publicWorkspaces.some(({ id }) => id === "lobby-cafe-seats")).toBe(true);
    expect(publicWorkspaces.some(({ id }) => id === "lobby-computer-cafe-terminals")).toBe(true);
    expect(new Set(publicWorkspaces.map(({ floorId }) => floorId))).toEqual(
      new Set(["L", "01", "02", "03", "04", "05", "06", "07"]),
    );
    for (const workspace of publicWorkspaces) {
      expect(workspace.access).toBe("public");
      expect(workspace.activities).toEqual(["sit", "work"]);
      expect(workspace.privacy).toBe("low");
      expect(workspace.furniturePlacementAllowed).toBe(false);
      expect(workspace.rental).toEqual({
        requiresHourlyRental: true,
        billingUnit: "hour",
        priceFiatPerUnitPerHour: expect.any(Number),
        rateShownBeforeRental: true,
        countdownEnabled: true,
        autoReleaseAtExpiry: true,
      });
      expect(workspace.rental.priceFiatPerUnitPerHour).toBeGreaterThan(0);
    }
  });
});

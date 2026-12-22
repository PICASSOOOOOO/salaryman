import { describe, expect, it } from "vitest";
import { validateTowerBuilding } from "../engine/tower-validation";
import { SHADOW_TOWER } from "./shadow-tower";

const TENANTS_BY_FLOOR: Record<string, string[]> = {
  "02": [
    "Common Table 67",
    "Lumen Care Clinic",
    "Third Shift Pharmacy",
    "Banco Ombra",
    "Pablo Corp Real Estate",
    "Fish",
    "Furniture",
    "Terminal Repair",
    "Hostel",
    "Public Lockers",
  ],
  "03": [
    "Phone",
    "Liquor/Alcohol and Cigarettes",
    "Office Equipment",
    "Tools",
    "Jewelry/Watches and Gold Exchange",
    "Tea",
    "Formal Clothing",
    "Shoes",
  ],
  "04": ["Music", "Mirror", "Lighting", "Cafe", "Antique", "Record", "Book"],
  "05": ["Restaurant", "Antique", "Phone", "TV", "Mattress", "Salon", "Barber", "Industrial"],
  "06": ["Radio", "Music Studio", "School", "Art Supply", "Meeting Room", "Public Workspace", "Study Hall", "Flower Shop", "Rug", "Vehicles", "Law Office"],
  "07": [],
};

describe("Shadow Tower simulation data", () => {
  it("keeps the approved Floor 1–6 roster and opens Floor 7 vacant", () => {
    expect(SHADOW_TOWER.floors.map(({ id }) => id)).toEqual(["01", "02", "03", "04", "05", "06", "07"]);
    expect(SHADOW_TOWER.floors.find(({ id }) => id === "01")).toMatchObject({
      label: "Lobby",
      slotIds: [],
    });
    expect(SHADOW_TOWER.businesses.filter(({ slotId }) => slotId.startsWith("01-"))).toEqual([]);

    for (const [floorId, names] of Object.entries(TENANTS_BY_FLOOR)) {
      const floorBusiness = SHADOW_TOWER.businesses.filter(({ slotId }) => slotId.startsWith(`${floorId}-`));
      expect(floorBusiness.map(({ name }) => name)).toEqual(names);
    }

    expect(SHADOW_TOWER.slots).toHaveLength(456);
    expect(SHADOW_TOWER.slots.filter(({ owner }) => owner.kind === "npc")).toHaveLength(44);
    expect(SHADOW_TOWER.slots.filter(({ owner }) => owner.kind === "vacant")).toHaveLength(412);
    expect(SHADOW_TOWER.slots.filter(({ floorId }) => floorId === "07").every(({ owner }) => owner.kind === "vacant")).toBe(true);
    expect(SHADOW_TOWER.businesses.some(({ name }) => ["Florist", "Gift Shop", "Laundry", "Rinse 67"].includes(name))).toBe(false);
    expect(new Set(SHADOW_TOWER.businesses.map(({ id }) => id)).size).toBe(SHADOW_TOWER.businesses.length);
    expect(new Set(SHADOW_TOWER.businesses.map(({ slotId }) => slotId)).size).toBe(SHADOW_TOWER.businesses.length);
    expect(new Set(SHADOW_TOWER.businesses.map(({ ownerNpcId }) => ownerNpcId)).size).toBe(SHADOW_TOWER.businesses.length);
    expect(SHADOW_TOWER.businesses.every((business) => !("inventory" in business) && !("widgetId" in business))).toBe(true);
    expect("directory" in SHADOW_TOWER).toBe(false);
    expect("marketplace" in SHADOW_TOWER).toBe(false);

    const unitEight = SHADOW_TOWER.slots.find(({ id }) => id === "02-19");
    expect(SHADOW_TOWER.businesses.find(({ name }) => name === "Public Lockers")?.slotId).toBe(unitEight?.id);
    expect(unitEight?.owner.kind).toBe("npc");
    expect(SHADOW_TOWER.slots.every((slot) => slot.sizeSqM > 0 && slot.rentFiatPerDay > 0 && slot.buyPriceFiat > 0)).toBe(true);
  });

  it("retains six non-retail basements and fixed shared circulation", () => {
    expect(SHADOW_TOWER.basements.map(({ id }) => id)).toEqual(["B1", "B2", "B3", "B4", "B5", "B6"]);
    expect(SHADOW_TOWER.basements.map(({ departments }) => departments)).toEqual([
      ["Administration", "Shipping", "Trash", "Food Supply", "Construction", "Materials Supply", "Power", "Water"],
      ["Jail", "Corporate Security", "Collections"],
      ["Disaster Response"],
      ["Vital Supplies Storage"],
      ["Power Station"],
      ["Water Pumping", "Plumbing Department"],
    ]);
    expect(SHADOW_TOWER.basements.every(({ publicRetail, serviceElevatorRequiresBuildingStaff }) =>
      publicRetail === false && serviceElevatorRequiresBuildingStaff,
    )).toBe(true);
    expect(SHADOW_TOWER.slots.every(({ floorId }) => !floorId.startsWith("B"))).toBe(true);
    expect(SHADOW_TOWER.floorPlate.core.map(({ id }) => id)).toEqual([
      "E1",
      "E2",
      "E3",
      "E4",
      "E5",
      "E6",
      "service-elevator",
      "stairwell-1",
      "stairwell-2",
    ]);
    expect(SHADOW_TOWER.floorPlate.publicCells.filter(({ kind }) => kind === "wall").every(({ ownable, editable }) =>
      ownable === false && editable === false,
    )).toBe(true);
  });

  it("keeps the lobby fixtures fixed and sells both plans at reception or terminals", () => {
    expect(SHADOW_TOWER.floors.find(({ id }) => id === "01")?.publicFixtures?.map(({ id }) => id)).toEqual([
      "reception",
      "vehicle-dealership-kiosks",
      "atm",
      "vending-machine",
      "lobby-payphone",
    ]);
    expect(SHADOW_TOWER.floors.find(({ id }) => id === "01")?.publicFixtures?.every(({ editable, ownable }) =>
      editable === false && ownable === false,
    )).toBe(true);
    expect(SHADOW_TOWER.planOffers).toEqual([
      {
        planId: "CALLL HOME",
        includesPlanIds: [],
        purchaseSurfaces: [
          { id: "lobby-reception", kind: "reception", floorId: "01", fixtureId: "reception" },
          { id: "any-in-game-terminal", kind: "terminal", scope: "any" },
        ],
      },
      {
        planId: "PABLO PRIME",
        includesPlanIds: ["CALLL HOME"],
        purchaseSurfaces: [
          { id: "lobby-reception", kind: "reception", floorId: "01", fixtureId: "reception" },
          { id: "any-in-game-terminal", kind: "terminal", scope: "any" },
        ],
      },
    ]);
    expect(SHADOW_TOWER.businesses.some(({ name }) => name === "PABLO PRIME" || name === "CALLL HOME")).toBe(false);
    expect(SHADOW_TOWER.phoneEndpoints).toEqual([
      { id: "lobby-payphone", floorId: "01", kind: "payphone", requiredPlanId: "CALLL HOME" },
    ]);
  });

  it("rents only Floor 6 public workspaces by the hour in FIAT", () => {
    expect(SHADOW_TOWER.publicWorkspaces.map(({ id, floorId, kind, businessId }) => ({ id, floorId, kind, businessId }))).toEqual([
      { id: "06-public-workspace", floorId: "06", kind: "public-workspace", businessId: "06-public-workspace" },
      { id: "06-study-hall", floorId: "06", kind: "study-hall", businessId: "06-study-hall" },
    ]);
    for (const workspace of SHADOW_TOWER.publicWorkspaces) {
      expect(workspace.access).toBe("public");
      expect(workspace.privacy).toBe("low");
      expect(workspace.furniturePlacementAllowed).toBe(false);
      expect(workspace.rental).toMatchObject({
        unit: "seat",
        billingUnit: "hour",
        priceFiatPerSeatPerHour: expect.any(Number),
        rateShownBeforeRental: true,
        countdownEnabled: true,
        autoReleaseAtExpiry: true,
      });
      expect(workspace.rental.priceFiatPerSeatPerHour).toBeGreaterThan(0);
    }
  });

  it("opens the next matching floor only when the top floor fills", () => {
    expect(SHADOW_TOWER.growthPolicy).toEqual({
      trigger: "all-slots-on-current-top-floor-occupied",
      action: "open-next-floor",
      firstNextFloorNumber: 8,
      slotsPerNewFloor: 76,
      reuseSharedFloorPlate: true,
      newBusinessNamesMustBeUnique: true,
    });
  });

  it("rejects unreachable units, editable shared structure, and invalid growth rules", () => {
    const blockedAccess = structuredClone(SHADOW_TOWER);
    blockedAccess.slots[0].hallwayAccess.cellId = "wall-north";
    expect(validateTowerBuilding(blockedAccess).some((error) => error.includes("not reachable from the public hallway"))).toBe(true);

    const editableCore = structuredClone(SHADOW_TOWER);
    (editableCore.floorPlate.core[0] as { ownable: boolean }).ownable = true;
    expect(validateTowerBuilding(editableCore)).toContain('Core element "E1" must not be ownable');

    const wrongGrowth = structuredClone(SHADOW_TOWER);
    (wrongGrowth.growthPolicy as { firstNextFloorNumber: number }).firstNextFloorNumber = 9;
    expect(validateTowerBuilding(wrongGrowth)).toContain(
      "Tower growth must open the next matching floor only after the current top floor is full",
    );

    expect(validateTowerBuilding(SHADOW_TOWER)).toEqual([]);
  });
});

import { COST_STRAIN } from "./strain";
import type {
  TowerBasement,
  TowerBusiness,
  TowerBusinessType,
  TowerBuildingData,
  TowerFloor,
  TowerPlanPurchaseSurface,
  TowerPublicWorkspace,
  TowerUnitSlot,
} from "../engine/types";

type TenantSeed = {
  id: string;
  name: string;
  type: TowerBusinessType;
  /** Suite index (0-based). Critical services sit right off the elevators: the middle rows (2 west, 9 east). */
  at?: number;
};

type FloorSeed = {
  id: "02" | "03" | "04" | "05" | "06";
  tenants: TenantSeed[];
};

const FLOOR_UNIT_COUNT = 76;
/** Higher floors keep the lobby plan: ten larger suites. */
const HIGH_FLOOR_UNIT_COUNT = 76;
const SLOT_ACCESS_CELLS = ["hallway-west", "hallway-entry", "hallway-center", "hallway-east"] as const;

const FLOOR_SEEDS: FloorSeed[] = [
  {
    id: "02",
    tenants: [
      { id: "common-table-67", name: "Common Table 67", type: "shop" },
      { id: "lumen-care-clinic", name: "Lumen Care Clinic", type: "service", at: 2 },
      { id: "third-shift-pharmacy", name: "Third Shift Pharmacy", type: "shop", at: 10 },
      { id: "banco-ombra", name: "Banco Ombra", type: "service" },
      { id: "pablo-corp-real-estate", name: "Pablo Corp Real Estate", type: "office" },
      { id: "fish", name: "Fish", type: "shop" },
      { id: "furniture", name: "Furniture", type: "shop" },
      { id: "mender-9-terminal-works", name: "Terminal Repair", type: "service" },
      // critical services consolidated low in the building (user, Dec 16): beds and lockers sit with the clinic and pharmacy
      { id: "hostel", name: "Hostel", type: "service", at: 1 },
      { id: "public-lockers", name: "Public Lockers", type: "service", at: 18 },
    ],
  },
  {
    id: "03",
    tenants: [
      { id: "phone", name: "Phone", type: "shop" },
      { id: "liquor-alcohol-cigarettes", name: "Liquor/Alcohol and Cigarettes", type: "shop" },
      { id: "office-equipment", name: "Office Equipment", type: "shop" },
      { id: "tools", name: "Tools", type: "shop" },
      { id: "jewelry-watches-gold-exchange", name: "Jewelry/Watches and Gold Exchange", type: "shop" },
      { id: "tea", name: "Tea", type: "shop" },
      { id: "formal-clothing", name: "Formal Clothing", type: "shop" },
      { id: "shoes", name: "Shoes", type: "shop" },
    ],
  },
  {
    id: "04",
    tenants: [
      { id: "music", name: "Music", type: "shop" },
      { id: "mirror", name: "Mirror", type: "shop" },
      { id: "lighting", name: "Lighting", type: "shop" },
      { id: "cafe", name: "Cafe", type: "shop" },
      { id: "antique", name: "Antique", type: "shop" },
      { id: "record", name: "Record", type: "shop" },
      { id: "book", name: "Book", type: "shop" },
    ],
  },
  {
    id: "05",
    tenants: [
      { id: "restaurant", name: "Restaurant", type: "shop" },
      { id: "antique", name: "Antique", type: "shop" },
      { id: "phone", name: "Phone", type: "shop" },
      { id: "tv", name: "TV", type: "shop" },
      { id: "mattress", name: "Mattress", type: "shop" },
      { id: "salon", name: "Salon", type: "service" },
      { id: "barber", name: "Barber", type: "service" },
      // factory equipment for manufacturers, business to business (user, Dec 21)
      { id: "industrial", name: "Industrial", type: "shop" },
    ],
  },
  {
    id: "06",
    tenants: [
      { id: "radio", name: "Radio", type: "shop" },
      { id: "music-studio", name: "Music Studio", type: "service" },
      { id: "school", name: "School", type: "service" },
      { id: "art-supply", name: "Art Supply", type: "shop" },
      { id: "meeting-room", name: "Meeting Room", type: "service" },
      { id: "public-workspace", name: "Public Workspace", type: "service" },
      { id: "study-hall", name: "Study Hall", type: "service" },
      { id: "flower-shop", name: "Flower Shop", type: "shop" },
      // a rug store (user, Dec 18: "rugs should be for sale; if there's not a rug store we need one")
      { id: "rug", name: "Rug", type: "shop" },
      // a vehicle store (user, Dec 18: "the vehicle store offers electric classic scooters to get around faster")
      { id: "vehicles", name: "Vehicles", type: "shop" },
      // the law office, LAWYERUP (user, Dec 22: "we need a law office and a virtual court system")
      { id: "law-office", name: "Law Office", type: "service" },
    ],
  },
];

const floorLabel: Record<FloorSeed["id"], string> = {
  "02": "Mezzanine",
  "03": "Floor 3",
  "04": "Floor 4",
  "05": "Floor 5",
  "06": "Floor 6",
};

/** Where each tenant sits: pinned ones first, the rest fill the free suites in order. */
function placeTenants(tenants: readonly TenantSeed[]): Array<{ tenant: TenantSeed; index: number }> {
  const taken = new Set(tenants.filter((t) => t.at !== undefined).map((t) => t.at!));
  let next = 0;
  return tenants.map((tenant) => {
    if (tenant.at !== undefined) return { tenant, index: tenant.at };
    while (taken.has(next)) next++;
    taken.add(next);
    return { tenant, index: next++ };
  });
}

const businesses: TowerBusiness[] = FLOOR_SEEDS.flatMap((floor) =>
  placeTenants(floor.tenants).map(({ tenant, index }) => {
    const unitNumber = index + 1;
    const slotId = `${floor.id}-${String(unitNumber).padStart(2, "0")}`;
    return {
      id: `${floor.id}-${tenant.id}`,
      slotId,
      name: tenant.name,
      ownerNpcId: `npc:${floor.id}-${tenant.id}`,
      type: tenant.type,
    };
  }),
);

const businessBySlotId = new Map(businesses.map((business) => [business.slotId, business]));

const floors: TowerFloor[] = [
  {
    id: "01",
    label: "Lobby",
    slotIds: [],
    publicFixtures: [
      { id: "reception", kind: "reception", placement: "lobby", hallwayCellId: "hallway-entry", editable: false, ownable: false },
      { id: "vehicle-dealership-kiosks", kind: "vehicle-dealership-kiosks", placement: "lobby", hallwayCellId: "hallway-entry", editable: false, ownable: false },
      { id: "atm", kind: "atm", placement: "hallway", hallwayCellId: "hallway-entry", editable: false, ownable: false },
      { id: "vending-machine", kind: "vending-machine", placement: "hallway", hallwayCellId: "hallway-entry", editable: false, ownable: false },
      { id: "lobby-payphone", kind: "payphone", placement: "hallway", hallwayCellId: "hallway-entry", editable: false, ownable: false },
    ],
  },
  ...FLOOR_SEEDS.map((floor): TowerFloor => ({
    id: floor.id,
    label: floorLabel[floor.id],
    slotIds: Array.from({ length: FLOOR_UNIT_COUNT }, (_, index) =>
      `${floor.id}-${String(index + 1).padStart(2, "0")}`,
    ),
  })),
  {
    id: "07",
    label: "Floor 7",
    slotIds: Array.from({ length: FLOOR_UNIT_COUNT }, (_, index) =>
      `07-${String(index + 1).padStart(2, "0")}`,
    ),
  },
];

const OPEN_FLOOR_IDS = ["02", "03", "04", "05", "06", "07"] as const;

const slots: TowerUnitSlot[] = OPEN_FLOOR_IDS.flatMap((floorId) => {
  const floorNumber = Number(floorId);
  return Array.from({ length: FLOOR_UNIT_COUNT }, (_, index) => {
    const unitNumber = index + 1;
    const id = `${floorId}-${String(unitNumber).padStart(2, "0")}`;
    const business = businessBySlotId.get(id);
    const rentFiatPerDay = 60 + (floorNumber - 2) * 25 + index * 8;
    return {
      id,
      floorId,
      unitNumber,
      sizeSqM: 30 + (floorNumber - 2) * 3 + index * 2,
      rentFiatPerDay,
      buyPriceFiat: Math.round(rentFiatPerDay * 200 * COST_STRAIN), // suite prices carry the cost strain (Dec 19)
      owner: business ? { kind: "npc" as const, npcId: business.ownerNpcId } : { kind: "vacant" as const },
      ...(business ? { businessId: business.id } : {}),
      hallwayAccess: {
        cellId: SLOT_ACCESS_CELLS[index % SLOT_ACCESS_CELLS.length],
        doorId: `door-${id}`,
      },
    };
  });
});

const basements: TowerBasement[] = [
  {
    id: "B1",
    departments: ["Administration", "Shipping", "Trash", "Food Supply", "Construction", "Materials Supply", "Power", "Water"],
    facilities: ["Outside Loading and Staging Yard", "Rear Entrance to Floor 1 Lobby", "Freight and Waste Stations in Yard"],
    details: ["Operations occupy the interior half; the other half is the outside loading and staging yard."],
    publicRetail: false,
    serviceElevatorRequiresBuildingStaff: true,
  },
  {
    id: "B2",
    departments: ["Jail", "Corporate Security", "Collections"],
    facilities: ["Cells", "Collections Offices", "Security Office and Armory", "Investigations", "Fictional Emergency Communications"],
    details: ["Collections is the dominant and frequently used department.", "Security and investigators are corporate staff, not police; patrols are limited to one or two."],
    publicRetail: false,
    serviceElevatorRequiresBuildingStaff: true,
  },
  {
    id: "B3",
    departments: ["Disaster Response"],
    facilities: ["Incinerator", "Fire Station", "Maintenance Crew"],
    details: ["Responds to fires, floods, outages, biohazards, and corpses."],
    publicRetail: false,
    serviceElevatorRequiresBuildingStaff: true,
  },
  {
    id: "B4",
    departments: ["Vital Supplies Storage"],
    facilities: ["Vital Supplies Storage"],
    details: [],
    publicRetail: false,
    serviceElevatorRequiresBuildingStaff: true,
  },
  {
    id: "B5",
    departments: ["Power Station"],
    facilities: ["Backup Generators"],
    details: ["Supplies area-specific construction power exports."],
    publicRetail: false,
    serviceElevatorRequiresBuildingStaff: true,
  },
  {
    id: "B6",
    departments: ["Water Pumping", "Plumbing Department"],
    facilities: ["Water Pumping", "Plumbing Department"],
    details: [],
    publicRetail: false,
    serviceElevatorRequiresBuildingStaff: true,
  },
];

function publicWorkspace(
  id: string,
  businessId: string,
  kind: "public-workspace" | "study-hall",
  seatCount: number,
  priceFiatPerSeatPerHour: number,
): TowerPublicWorkspace {
  return {
    id,
    floorId: "06",
    businessId,
    kind,
    seatCount,
    access: "public",
    privacy: "low",
    furniturePlacementAllowed: false,
    rental: {
      unit: "seat",
      billingUnit: "hour",
      priceFiatPerSeatPerHour,
      rateShownBeforeRental: true,
      countdownEnabled: true,
      autoReleaseAtExpiry: true,
    },
  };
}

const planPurchaseSurfaces: TowerPlanPurchaseSurface[] = [
  { id: "lobby-reception", kind: "reception", floorId: "01", fixtureId: "reception" },
  { id: "any-in-game-terminal", kind: "terminal", scope: "any" },
];

export const SHADOW_TOWER: TowerBuildingData = {
  id: "shadow-tower",
  name: "Shadow Tower",
  floorPlate: {
    footprintM: { width: 220, depth: 250 },
    wallServiceCavityM: 0.12,
    hallwayEntryCellId: "hallway-entry",
    core: [
      { id: "E1", kind: "elevator", editable: false, ownable: false },
      { id: "E2", kind: "elevator", editable: false, ownable: false },
      { id: "E3", kind: "elevator", editable: false, ownable: false },
      { id: "E4", kind: "elevator", editable: false, ownable: false },
      { id: "E5", kind: "elevator", editable: false, ownable: false },
      { id: "E6", kind: "elevator", editable: false, ownable: false },
      { id: "service-elevator", kind: "service_elevator", editable: false, ownable: false },
      { id: "stairwell-1", kind: "stairwell", editable: false, ownable: false },
      { id: "stairwell-2", kind: "stairwell", editable: false, ownable: false },
    ],
    publicCells: [
      { id: "hallway-entry", kind: "hallway", neighbors: ["hallway-west", "hallway-center", "hallway-east"], editable: false, ownable: false },
      { id: "hallway-west", kind: "hallway", neighbors: ["hallway-entry", "hallway-center"], editable: false, ownable: false },
      { id: "hallway-center", kind: "hallway", neighbors: ["hallway-west", "hallway-entry", "hallway-east"], editable: false, ownable: false },
      { id: "hallway-east", kind: "hallway", neighbors: ["hallway-center", "hallway-entry"], editable: false, ownable: false },
      { id: "wall-north", kind: "wall", neighbors: [], editable: false, ownable: false },
      { id: "wall-south", kind: "wall", neighbors: [], editable: false, ownable: false },
      { id: "wall-west", kind: "wall", neighbors: [], editable: false, ownable: false },
      { id: "wall-east", kind: "wall", neighbors: [], editable: false, ownable: false },
    ],
  },
  floors,
  basements,
  growthPolicy: {
    trigger: "all-slots-on-current-top-floor-occupied",
    action: "open-next-floor",
    firstNextFloorNumber: 8,
    slotsPerNewFloor: HIGH_FLOOR_UNIT_COUNT,
    reuseSharedFloorPlate: true,
    newBusinessNamesMustBeUnique: true,
  },
  slots,
  businesses,
  phoneEndpoints: [
    { id: "lobby-payphone", floorId: "01", kind: "payphone", requiredPlanId: "CALLL HOME" },
  ],
  planOffers: [
    { planId: "CALLL HOME", includesPlanIds: [], purchaseSurfaces: planPurchaseSurfaces },
    { planId: "PABLO PRIME", includesPlanIds: ["CALLL HOME"], purchaseSurfaces: planPurchaseSurfaces },
  ],
  publicWorkspaces: [
    publicWorkspace("06-public-workspace", "06-public-workspace", "public-workspace", 8, 2),
    publicWorkspace("06-study-hall", "06-study-hall", "study-hall", 8, 2),
  ],
};

import type {
  TowerBusiness,
  TowerBusinessType,
  TowerBuildingData,
  TowerFloor,
  TowerPublicWorkspace,
  TowerUnitSlot,
} from "../engine/types";

type BusinessSeed = readonly [
  id: string,
  name: string,
  type: TowerBusinessType,
  item: string,
  priceFiat: number,
  widgetId?: string,
];

type FloorSeed = {
  id: string;
  label: string;
  businessIds: string[];
  playerStartSlotId?: string;
};

const SLOT_LETTERS = ["A", "B", "C", "D", "E"] as const;
const SLOT_WIDTHS_M = [4, 5, 6, 7, 8] as const;
const SLOT_DEPTHS_M = [6, 6, 7, 7, 8] as const;
const HALLWAY_CELLS = ["hallway-west", "hallway-entry", "hallway-center", "hallway-east", "hallway-west"] as const;

const FLOOR_SEEDS: FloorSeed[] = [
  { id: "B3", label: "Vault", businessIds: ["vault-custody", "archive-lockers", "vault-audit", "trust-services"] },
  { id: "B2", label: "Generator", businessIds: ["generator-controls", "power-parts", "grid-maintenance", "backup-systems"] },
  { id: "B1", label: "Parking", businessIds: ["parking-kiosk", "fleet-charge", "vehicle-care", "courier-desk"] },
  { id: "L", label: "Lobby", businessIds: ["kombini", "cafe", "payphone-booth", "real-estate-office", "computer-cafe"] },
  { id: "01", label: "Mailroom", businessIds: ["mail-counter", "parcel-pack", "print-copy", "records-route"] },
  { id: "02", label: "Sales", businessIds: ["sales-showroom", "market-insights", "client-demo", "deal-support"] },
  { id: "03", label: "Call Center", businessIds: ["call-center", "voice-training", "answering-service", "customer-care"] },
  { id: "04", label: "Accounting", businessIds: ["ledger-office", "payroll-desk", "tax-advisory"] },
  { id: "05", label: "Marketing", businessIds: ["marketing-agency", "brand-studio", "campaign-media"] },
  { id: "06", label: "Open Office", businessIds: ["open-office-network", "project-desk"], playerStartSlotId: "06-C" },
  { id: "07", label: "Trading", businessIds: ["market-maker", "trading-research"] },
];

const BUSINESS_SEEDS: BusinessSeed[] = [
  ["vault-custody", "Vault Custody Service", "service", "Secure storage day", 18, "SALARYMAN SIM"],
  ["archive-lockers", "Northline Archive Lockers", "shop", "Records box", 9, "Mail & Files"],
  ["vault-audit", "ClearLedger Vault Audit", "office", "Asset audit", 30, "Accounting"],
  ["trust-services", "Pinegate Trust Services", "service", "Trust review", 24, "Accounting"],
  ["generator-controls", "Gridwell Generator Controls", "office", "Controls inspection", 22, "SALARYMAN SIM"],
  ["power-parts", "Ampere Power Parts", "shop", "Fuse kit", 12, "SALARYMAN SIM"],
  ["grid-maintenance", "Brightline Grid Maintenance", "service", "Generator service", 28, "SALARYMAN SIM"],
  ["backup-systems", "Reserve Power Systems", "office", "Backup test", 20, "SALARYMAN SIM"],
  ["parking-kiosk", "Shadow Tower Parking", "service", "Daily parking", 6, "SALARYMAN SIM"],
  ["fleet-charge", "Current Fleet Charging", "service", "Charging session", 8, "SALARYMAN SIM"],
  ["vehicle-care", "Redline Vehicle Care", "shop", "Cleaning kit", 11, "SALARYMAN SIM"],
  ["courier-desk", "Fastlane Courier Desk", "service", "Parcel delivery", 14, "Mail & Files"],
  ["kombini", "Lobby Kombini", "shop", "Water and snack bundle", 5],
  ["cafe", "Lobby Café", "shop", "Coffee and pastry", 8],
  ["payphone-booth", "Lobby Payphone Booth", "service", "Call minutes", 3],
  ["real-estate-office", "Shadow Tower Realty Office", "office", "Unit listing service", 16, "SALARYMAN SIM"],
  ["computer-cafe", "Lobby Computer Café", "shop", "Hourly terminal session", 5],
  ["mail-counter", "First Floor Mail Counter", "service", "Mail handling", 4, "Mail & Files"],
  ["parcel-pack", "Parcel & Packing Supply", "shop", "Packing kit", 7, "Mail & Files"],
  ["print-copy", "Papertrail Print and Copy", "service", "Print bundle", 6, "Mail & Files"],
  ["records-route", "Secure Records Routing", "service", "Records transfer", 12, "Mail & Files"],
  ["sales-showroom", "Meridian Sales Showroom", "shop", "Product sample", 10, "CRM"],
  ["market-insights", "Northstar Market Insights", "office", "Market brief", 22, "CRM"],
  ["client-demo", "Demo Works Studio", "service", "Demo session", 15, "CRM"],
  ["deal-support", "Dealflow Support Desk", "service", "Sales support hour", 18, "CRM"],
  ["call-center", "Switchboard Call Center", "service", "Call handling block", 20, "Customers"],
  ["voice-training", "Clearvoice Training", "service", "Voice coaching", 17, "Customers"],
  ["answering-service", "Dayline Answering Service", "service", "Answering shift", 14, "Customers"],
  ["customer-care", "Goodline Customer Care", "office", "Support hour", 16, "Customers"],
  ["ledger-office", "Ledger House Accounting", "office", "Bookkeeping hour", 20, "Accounting"],
  ["payroll-desk", "Peoplecount Payroll Desk", "service", "Payroll review", 18, "Accounting"],
  ["tax-advisory", "Harbor Tax Advisory", "office", "Tax consultation", 26, "Accounting"],
  ["marketing-agency", "Brightmark Marketing Agency", "office", "Campaign review", 22, "Marketing"],
  ["brand-studio", "Good Signal Brand Studio", "service", "Brand asset pack", 16, "Marketing"],
  ["campaign-media", "Open Frame Campaign Media", "service", "Media placement", 19, "Marketing"],
  ["open-office-network", "Open Office Network", "service", "Desk day pass", 5, "SALARYMAN SIM"],
  ["project-desk", "Project Desk Collective", "office", "Project review", 14, "SALARYMAN SIM"],
  ["market-maker", "THE FIELD Market Maker", "service", "Practice market session", 12, "THE FIELD"],
  ["trading-research", "Signal Point Trading Research", "office", "Trading research brief", 21, "THE FIELD"],
];

const slotIdByBusinessId = new Map<string, string>();
for (const floor of FLOOR_SEEDS) {
  floor.businessIds.forEach((businessId, index) => {
    slotIdByBusinessId.set(businessId, `${floor.id}-${SLOT_LETTERS[index]}`);
  });
}

const businesses: TowerBusiness[] = BUSINESS_SEEDS.map(([id, name, type, item, priceFiat, widgetId]) => {
  const slotId = slotIdByBusinessId.get(id);
  if (!slotId) throw new Error(`Shadow Tower business "${id}" has no assigned unit`);
  return {
    id,
    slotId,
    name,
    ownerNpcId: `npc-${id}`,
    type,
    inventory: [{ id: `${id}-item`, name: item, priceFiat }],
    ...(widgetId ? { widgetId } : {}),
  };
});

const businessById = new Map(businesses.map((business) => [business.id, business]));

const floors: TowerFloor[] = FLOOR_SEEDS.map((floor) => ({
  id: floor.id,
  label: floor.label,
  slotIds: SLOT_LETTERS.map((letter) => `${floor.id}-${letter}`),
  ...(floor.playerStartSlotId ? { playerStartSlotId: floor.playerStartSlotId } : {}),
  ...(floor.id === "L" ? {
    publicFixtures: [
      { id: "pablo-prime-counter", kind: "counter" as const, hallwayCellId: "hallway-entry", editable: false as const, ownable: false as const },
    ],
  } : {}),
}));

const slots: TowerUnitSlot[] = FLOOR_SEEDS.flatMap((floor, floorIndex) =>
  SLOT_LETTERS.map((letter, slotIndex) => {
    const id = `${floor.id}-${letter}`;
    const businessId = floor.businessIds[slotIndex];
    const business = businessId ? businessById.get(businessId) : undefined;
    if (businessId && !business) throw new Error(`Shadow Tower unit "${id}" references unknown business "${businessId}"`);
    const rentFiatPerDay = 40 + floorIndex * 15 + slotIndex * 10;
    return {
      id,
      floorId: floor.id,
      size: { widthM: SLOT_WIDTHS_M[slotIndex], depthM: SLOT_DEPTHS_M[slotIndex] },
      rentFiatPerDay,
      buyPriceFiat: rentFiatPerDay * 200,
      owner: business ? { kind: "npc" as const, npcId: business.ownerNpcId } : { kind: "vacant" as const },
      ...(business ? { businessId: business.id } : {}),
      hallwayAccess: {
        cellId: HALLWAY_CELLS[slotIndex],
        doorId: `door-${id}`,
      },
    };
  }),
);

function publicWorkspace(
  id: string,
  floorId: string,
  providerBusinessId: string,
  kind: "seat" | "terminal",
  capacity: number,
  priceFiatPerUnitPerHour: number,
): TowerPublicWorkspace {
  return {
    id,
    floorId,
    providerBusinessId,
    kind,
    capacity,
    access: "public",
    activities: ["sit", "work"],
    privacy: "low",
    furniturePlacementAllowed: false,
    rental: {
      requiresHourlyRental: true,
      billingUnit: "hour",
      priceFiatPerUnitPerHour,
      rateShownBeforeRental: true,
      countdownEnabled: true,
      autoReleaseAtExpiry: true,
    },
  };
}

export const SHADOW_TOWER: TowerBuildingData = {
  id: "shadow-tower",
  name: "Shadow Tower",
  floorPlate: {
    hallwayEntryCellId: "hallway-entry",
    core: [
      { id: "E1", kind: "elevator", editable: false, ownable: false },
      { id: "E2", kind: "elevator", editable: false, ownable: false },
      { id: "E3", kind: "elevator", editable: false, ownable: false },
      { id: "service-elevator", kind: "service_elevator", editable: false, ownable: false },
      { id: "stairwell", kind: "stairwell", editable: false, ownable: false },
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
  slots,
  businesses,
  phoneEndpoints: [
    { id: "lobby-payphone", floorId: "L", kind: "payphone", requiredPlanId: "CALLL HOME" },
    { id: "call-center-desk-phone", floorId: "03", kind: "desk_phone", requiredPlanId: "CALLL HOME" },
  ],
  planOffers: [
    {
      planId: "CALLL HOME",
      includesPlanIds: [],
      purchaseSurfaces: [
        {
          id: "lobby-pablo-prime-counter",
          kind: "counter",
          floorId: "L",
          fixtureId: "pablo-prime-counter",
        },
        { id: "any-in-game-terminal", kind: "terminal", scope: "any" },
      ],
    },
    {
      planId: "PABLO PRIME",
      includesPlanIds: ["CALLL HOME"],
      purchaseSurfaces: [
        {
          id: "lobby-pablo-prime-counter",
          kind: "counter",
          floorId: "L",
          fixtureId: "pablo-prime-counter",
        },
        { id: "any-in-game-terminal", kind: "terminal", scope: "any" },
      ],
    },
  ],
  progression: [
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
  ],
  publicWorkspaces: [
    publicWorkspace("lobby-cafe-seats", "L", "cafe", "seat", 6, 2),
    publicWorkspace("lobby-computer-cafe-terminals", "L", "computer-cafe", "terminal", 4, 5),
    publicWorkspace("mailroom-print-shop-seats", "01", "print-copy", "seat", 4, 2),
    publicWorkspace("sales-showroom-seats", "02", "sales-showroom", "seat", 4, 3),
    publicWorkspace("customers-work-seats", "03", "customer-care", "seat", 4, 3),
    publicWorkspace("accounting-cowork-seats", "04", "ledger-office", "seat", 3, 4),
    publicWorkspace("marketing-studio-seats", "05", "brand-studio", "seat", 4, 4),
    publicWorkspace("open-office-seats", "06", "open-office-network", "seat", 8, 2),
    publicWorkspace("trading-terminal-seats", "07", "market-maker", "terminal", 4, 5),
  ],
  officeOnlyPerks: {
    requiresOwnedOrRentedOffice: true,
    perks: ["private-desk-phone", "private-calls", "team-desks"],
  },
};

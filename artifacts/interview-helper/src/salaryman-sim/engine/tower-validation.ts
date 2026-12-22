import type { TowerBuildingData } from "./types";

const INITIAL_FLOORS = ["01", "02", "03", "04", "05", "06", "07"];
const BASEMENTS = ["B1", "B2", "B3", "B4", "B5", "B6"];
const REQUIRED_CORE = [
  ["E1", "elevator"],
  ["E2", "elevator"],
  ["E3", "elevator"],
  ["E4", "elevator"],
  ["E5", "elevator"],
  ["E6", "elevator"],
  ["service-elevator", "service_elevator"],
  ["stairwell-1", "stairwell"],
  ["stairwell-2", "stairwell"],
] as const;
const REQUIRED_TENANT_COUNTS: Record<string, number> = {
  "01": 0,
  "02": 10,
  "03": 8,
  "04": 7,
  "05": 8, // + the factory equipment store (user, Dec 21)
  "06": 11, // + the rug store and the vehicle store (user, Dec 18) and the law office (Dec 22)
  "07": 0,
};
const SLOTS_PER_OPEN_FLOOR = 76;
const SLOTS_PER_HIGH_FLOOR = 76;

function duplicates(values: string[]): string[] {
  const seen = new Set<string>();
  const repeated = new Set<string>();
  for (const value of values) {
    if (seen.has(value)) repeated.add(value);
    seen.add(value);
  }
  return [...repeated];
}

export function validateTowerBuilding(building: TowerBuildingData): string[] {
  const errors: string[] = [];
  const floorIds = new Set(building.floors.map((floor) => floor.id));
  const floorById = new Map(building.floors.map((floor) => [floor.id, floor]));
  const slotById = new Map(building.slots.map((slot) => [slot.id, slot]));
  const businessById = new Map(building.businesses.map((business) => [business.id, business]));
  const cells = new Map(building.floorPlate.publicCells.map((cell) => [cell.id, cell]));

  for (const id of duplicates(building.floors.map((floor) => floor.id))) errors.push(`Duplicate floor id "${id}"`);
  for (const id of duplicates(building.basements.map((basement) => basement.id))) errors.push(`Duplicate basement id "${id}"`);
  for (const id of duplicates(building.slots.map((slot) => slot.id))) errors.push(`Duplicate unit id "${id}"`);
  for (const id of duplicates(building.businesses.map((business) => business.id))) errors.push(`Duplicate business id "${id}"`);
  for (const id of duplicates(building.businesses.map((business) => business.ownerNpcId))) {
    errors.push(`NPC owns more than one business: "${id}"`);
  }

  if (JSON.stringify(building.floors.map((floor) => floor.id)) !== JSON.stringify(INITIAL_FLOORS)) {
    errors.push("Initial open floors must be exactly 01–07");
  }
  if (JSON.stringify(building.basements.map((basement) => basement.id)) !== JSON.stringify(BASEMENTS)) {
    errors.push("Shadow Tower must retain basements B1–B6");
  }
  if (
    building.floorPlate.footprintM.width !== 220
    || building.floorPlate.footprintM.depth !== 250
    || building.floorPlate.wallServiceCavityM !== 0.12
  ) {
    errors.push("Shared floor plate dimensions and wall service cavity must stay fixed");
  }

  for (const cell of building.floorPlate.publicCells) {
    if (cell.ownable !== false) errors.push(`Public cell "${cell.id}" must not be ownable`);
    if (cell.editable !== false) errors.push(`Public cell "${cell.id}" must not be editable`);
    for (const neighborId of cell.neighbors) {
      if (!cells.has(neighborId)) errors.push(`Public cell "${cell.id}" links to missing cell "${neighborId}"`);
    }
  }
  for (const element of building.floorPlate.core) {
    if (element.ownable !== false) errors.push(`Core element "${element.id}" must not be ownable`);
    if (element.editable !== false) errors.push(`Core element "${element.id}" must not be editable`);
  }
  for (const [id, kind] of REQUIRED_CORE) {
    if (!building.floorPlate.core.some((element) => element.id === id && element.kind === kind)) {
      errors.push(`Shared core is missing ${id}`);
    }
  }

  const reachableHallwayCells = new Set<string>();
  const entryCell = cells.get(building.floorPlate.hallwayEntryCellId);
  if (!entryCell || entryCell.kind !== "hallway") {
    errors.push("Hallway entry must reference a public hallway cell");
  } else {
    const queue = [entryCell.id];
    while (queue.length > 0) {
      const id = queue.shift()!;
      if (reachableHallwayCells.has(id)) continue;
      const cell = cells.get(id);
      if (!cell || cell.kind !== "hallway") continue;
      reachableHallwayCells.add(id);
      for (const neighborId of cell.neighbors) {
        if (!reachableHallwayCells.has(neighborId)) queue.push(neighborId);
      }
    }
  }

  const slotReferences = new Map<string, number>();
  for (const floor of building.floors) {
    const expectedSlots = floor.id === "01" ? 0 : SLOTS_PER_OPEN_FLOOR;
    if (floor.slotIds.length !== expectedSlots) {
      errors.push(`Floor "${floor.id}" must have ${expectedSlots} real-estate slots`);
    }
    for (const slotId of floor.slotIds) {
      slotReferences.set(slotId, (slotReferences.get(slotId) ?? 0) + 1);
      const slot = slotById.get(slotId);
      if (!slot) errors.push(`Floor "${floor.id}" references missing unit "${slotId}"`);
      else if (slot.floorId !== floor.id) errors.push(`Unit "${slotId}" is assigned to the wrong floor`);
    }
    for (const fixture of floor.publicFixtures ?? []) {
      if (fixture.ownable !== false) errors.push(`Public fixture "${fixture.id}" must not be ownable`);
      if (fixture.editable !== false) errors.push(`Public fixture "${fixture.id}" must not be editable`);
      if (!reachableHallwayCells.has(fixture.hallwayCellId)) {
        errors.push(`Public fixture "${fixture.id}" is not reachable from the public hallway`);
      }
    }
  }

  for (const [floorId, expectedCount] of Object.entries(REQUIRED_TENANT_COUNTS)) {
    const actualCount = building.businesses.filter((business) => business.slotId.startsWith(`${floorId}-`)).length;
    if (actualCount !== expectedCount) errors.push(`Floor "${floorId}" must have ${expectedCount} seeded tenants`);
  }

  for (const slot of building.slots) {
    if (!floorIds.has(slot.floorId)) errors.push(`Unit "${slot.id}" references missing floor "${slot.floorId}"`);
    if (!Number.isFinite(slot.sizeSqM) || slot.sizeSqM <= 0) errors.push(`Unit "${slot.id}" has invalid size`);
    if (!Number.isFinite(slot.rentFiatPerDay) || slot.rentFiatPerDay <= 0) errors.push(`Unit "${slot.id}" has invalid FIAT rent`);
    if (!Number.isFinite(slot.buyPriceFiat) || slot.buyPriceFiat <= 0) errors.push(`Unit "${slot.id}" has invalid FIAT buy price`);
    if (!reachableHallwayCells.has(slot.hallwayAccess.cellId)) {
      errors.push(`Unit "${slot.id}" is not reachable from the public hallway`);
    }
    if (!slot.hallwayAccess.doorId.trim()) errors.push(`Unit "${slot.id}" has no hallway door`);

    if (slot.owner.kind === "vacant") {
      if (slot.businessId) errors.push(`Vacant unit "${slot.id}" cannot have a business`);
    } else if (slot.owner.kind === "npc") {
      const business = slot.businessId ? businessById.get(slot.businessId) : undefined;
      if (!business) errors.push(`NPC-owned unit "${slot.id}" must reference a business`);
      else {
        if (business.slotId !== slot.id) errors.push(`Business "${business.id}" is assigned to the wrong unit`);
        if (business.ownerNpcId !== slot.owner.npcId) errors.push(`Business "${business.id}" has a mismatched NPC owner`);
      }
    } else if (slot.owner.kind === "player" && !slot.owner.userId.trim()) {
      errors.push(`Player-owned unit "${slot.id}" has no user id`);
    }
    if (slot.floorId === "07" && slot.owner.kind !== "vacant") {
      errors.push(`Floor 7 unit "${slot.id}" must start vacant`);
    }
  }
  for (const [slotId, count] of slotReferences) {
    if (count !== 1) errors.push(`Unit "${slotId}" must be listed by exactly one floor`);
  }
  for (const slot of building.slots) {
    if (!slotReferences.has(slot.id)) errors.push(`Unit "${slot.id}" is not listed by a floor`);
  }
  for (const business of building.businesses) {
    if (!business.name.trim() || !business.ownerNpcId.trim()) {
      errors.push(`Business "${business.id}" must have a name and NPC owner`);
    }
    const slot = slotById.get(business.slotId);
    if (!slot || slot.businessId !== business.id) errors.push(`Business "${business.id}" has no matching unit`);
  }

  const lobbyFixtures = floorById.get("01")?.publicFixtures ?? [];
  const expectedLobbyFixtureIds = ["reception", "vehicle-dealership-kiosks", "atm", "vending-machine", "lobby-payphone"];
  if (JSON.stringify(lobbyFixtures.map((fixture) => fixture.id)) !== JSON.stringify(expectedLobbyFixtureIds)) {
    errors.push("Floor 1 must keep the approved fixed lobby fixtures");
  }
  if (lobbyFixtures.some((fixture) => fixture.placement !== "hallway" && fixture.placement !== "lobby")) {
    errors.push("Lobby fixtures must remain in public, fixed locations");
  }
  for (const basement of building.basements) {
    if (basement.publicRetail !== false) errors.push(`Basement "${basement.id}" must not contain public retail`);
    if (basement.serviceElevatorRequiresBuildingStaff !== true) {
      errors.push(`Basement "${basement.id}" must use staff-only service elevator access`);
    }
  }
  if (building.slots.some((slot) => slot.floorId.startsWith("B"))) {
    errors.push("Basements cannot contain rentable real-estate slots");
  }

  if (
    building.growthPolicy.trigger !== "all-slots-on-current-top-floor-occupied"
    || building.growthPolicy.action !== "open-next-floor"
    || building.growthPolicy.firstNextFloorNumber !== 8
    || building.growthPolicy.slotsPerNewFloor !== SLOTS_PER_HIGH_FLOOR
    || building.growthPolicy.reuseSharedFloorPlate !== true
    || building.growthPolicy.newBusinessNamesMustBeUnique !== true
  ) {
    errors.push("Tower growth must open the next matching floor only after the current top floor is full");
  }

  if (building.phoneEndpoints.length !== 1) errors.push("Only the lobby payphone may be seeded as a phone endpoint");
  for (const endpoint of building.phoneEndpoints) {
    if (endpoint.floorId !== "01" || endpoint.kind !== "payphone") {
      errors.push(`Phone endpoint "${endpoint.id}" must be the lobby payphone`);
    }
    if (endpoint.requiredPlanId !== "CALLL HOME") {
      errors.push(`Phone endpoint "${endpoint.id}" must require the CALLL HOME plan`);
    }
  }

  const offerById = new Map(building.planOffers.map((offer) => [offer.planId, offer]));
  if (building.planOffers.length !== 2 || !offerById.has("CALLL HOME") || !offerById.has("PABLO PRIME")) {
    errors.push("Shadow Tower must offer CALLL HOME and PABLO PRIME");
  }
  const calllHome = offerById.get("CALLL HOME");
  const pabloPrime = offerById.get("PABLO PRIME");
  if (calllHome?.includesPlanIds.length) errors.push("CALLL HOME must be purchasable on its own");
  if (!pabloPrime?.includesPlanIds.includes("CALLL HOME")) errors.push("PABLO PRIME must include CALLL HOME");
  for (const offer of building.planOffers) {
    const surfaceKinds = new Set(offer.purchaseSurfaces.map((surface) => surface.kind));
    if (!surfaceKinds.has("reception") || !surfaceKinds.has("terminal")) {
      errors.push(`Plan "${offer.planId}" must be sold at reception and any in-game terminal`);
    }
    for (const surface of offer.purchaseSurfaces) {
      if (surface.kind === "reception") {
        const fixture = floorById.get("01")?.publicFixtures?.find((item) => item.id === surface.fixtureId);
        if (
          surface.floorId !== "01"
          || surface.fixtureId !== "reception"
          || fixture?.kind !== "reception"
          || !reachableHallwayCells.has(fixture.hallwayCellId)
        ) {
          errors.push("Plan purchase reception must reference the fixed lobby reception");
        }
      } else if (surface.scope !== "any") {
        errors.push("Plan purchase must be available at any in-game terminal");
      }
    }
  }

  if (building.publicWorkspaces.length !== 2) errors.push("Only Floor 6 public workspace and study hall may be seeded");
  for (const workspace of building.publicWorkspaces) {
    if (workspace.floorId !== "06") errors.push(`Workspace "${workspace.id}" must be on Floor 6`);
    if (!businessById.has(workspace.businessId)) errors.push(`Workspace "${workspace.id}" references a missing business`);
    if (!Number.isInteger(workspace.seatCount) || workspace.seatCount <= 0) {
      errors.push(`Workspace "${workspace.id}" has invalid seat count`);
    }
    if (workspace.access !== "public" || workspace.privacy !== "low" || workspace.furniturePlacementAllowed !== false) {
      errors.push(`Workspace "${workspace.id}" must be public, low-privacy, and non-customizable`);
    }
    if (
      workspace.rental.unit !== "seat"
      || workspace.rental.billingUnit !== "hour"
      || !Number.isFinite(workspace.rental.priceFiatPerSeatPerHour)
      || workspace.rental.priceFiatPerSeatPerHour <= 0
      || workspace.rental.rateShownBeforeRental !== true
      || workspace.rental.countdownEnabled !== true
      || workspace.rental.autoReleaseAtExpiry !== true
    ) {
      errors.push(`Workspace "${workspace.id}" must use disclosed, timed hourly FIAT seat rental`);
    }
  }

  return errors;
}

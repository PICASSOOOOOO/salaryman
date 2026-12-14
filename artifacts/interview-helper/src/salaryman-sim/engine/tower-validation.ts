import type { TowerBuildingData } from "./types";

const REQUIRED_CORE = [
  ["E1", "elevator"],
  ["E2", "elevator"],
  ["E3", "elevator"],
  ["service-elevator", "service_elevator"],
  ["stairwell", "stairwell"],
] as const;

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
  const slotById = new Map<string, TowerBuildingData["slots"][number]>();
  const businessById = new Map<string, TowerBuildingData["businesses"][number]>();

  for (const id of duplicates(building.floors.map((floor) => floor.id))) errors.push(`Duplicate floor id "${id}"`);
  for (const id of duplicates(building.slots.map((slot) => slot.id))) errors.push(`Duplicate unit id "${id}"`);
  for (const id of duplicates(building.businesses.map((business) => business.id))) errors.push(`Duplicate business id "${id}"`);
  for (const name of duplicates(building.businesses.map((business) => business.name.trim().toLocaleLowerCase("en-US")))) {
    errors.push(`Duplicate business name "${name}"`);
  }
  for (const npcId of duplicates(building.businesses.map((business) => business.ownerNpcId))) {
    errors.push(`NPC owns more than one business: "${npcId}"`);
  }

  for (const business of building.businesses) {
    businessById.set(business.id, business);
    if (business.widgetId?.toLocaleUpperCase("en-US") === "CALLL HOME") {
      errors.push(`Business "${business.id}" must not link to the CALLL HOME phone plan`);
    }
    if (business.widgetId?.toLocaleUpperCase("en-US") === "PABLO PRIME") {
      errors.push(`PABLO PRIME must be a plan offer, not a business widget`);
    }
    if (!business.name.trim()) errors.push(`Business "${business.id}" has no name`);
    if (!business.ownerNpcId.trim()) errors.push(`Business "${business.id}" has no NPC owner`);
    if (business.inventory.length === 0) errors.push(`Business "${business.id}" has no FIAT-priced inventory`);
    for (const item of business.inventory) {
      if (!item.name.trim() || !Number.isFinite(item.priceFiat) || item.priceFiat <= 0) {
        errors.push(`Business "${business.id}" has an invalid inventory item`);
      }
    }
  }

  const cellById = new Map(building.floorPlate.publicCells.map((cell) => [cell.id, cell]));
  for (const cell of building.floorPlate.publicCells) {
    if (cell.ownable !== false) errors.push(`Public cell "${cell.id}" must not be ownable`);
    if (cell.editable !== false) errors.push(`Public cell "${cell.id}" must not be editable`);
    for (const neighborId of cell.neighbors) {
      if (!cellById.has(neighborId)) errors.push(`Public cell "${cell.id}" links to missing cell "${neighborId}"`);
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
  const entryCell = cellById.get(building.floorPlate.hallwayEntryCellId);
  if (!entryCell || entryCell.kind !== "hallway") {
    errors.push("Hallway entry must reference a public hallway cell");
  } else {
    const queue = [entryCell.id];
    while (queue.length > 0) {
      const cellId = queue.shift()!;
      if (reachableHallwayCells.has(cellId)) continue;
      const cell = cellById.get(cellId);
      if (!cell || cell.kind !== "hallway") continue;
      reachableHallwayCells.add(cellId);
      for (const neighborId of cell.neighbors) {
        if (!reachableHallwayCells.has(neighborId)) queue.push(neighborId);
      }
    }
  }

  const floorSlotReferences = new Map<string, number>();
  for (const floor of building.floors) {
    if (floor.slotIds.length < 4 || floor.slotIds.length > 6) {
      errors.push(`Floor "${floor.id}" must have 4–6 real-estate slots`);
    }
    for (const slotId of floor.slotIds) {
      floorSlotReferences.set(slotId, (floorSlotReferences.get(slotId) ?? 0) + 1);
      const slot = building.slots.find((candidate) => candidate.id === slotId);
      if (!slot) errors.push(`Floor "${floor.id}" references missing unit "${slotId}"`);
      else if (slot.floorId !== floor.id) errors.push(`Unit "${slotId}" is assigned to the wrong floor`);
    }
    if (floor.playerStartSlotId) {
      const startSlot = building.slots.find((slot) => slot.id === floor.playerStartSlotId);
      if (!startSlot || startSlot.owner.kind !== "vacant") {
        errors.push(`Player start unit "${floor.playerStartSlotId}" must exist and be vacant`);
      }
    }
    for (const fixture of floor.publicFixtures ?? []) {
      if (fixture.ownable !== false) errors.push(`Public fixture "${fixture.id}" must not be ownable`);
      if (fixture.editable !== false) errors.push(`Public fixture "${fixture.id}" must not be editable`);
      if (!reachableHallwayCells.has(fixture.hallwayCellId)) {
        errors.push(`Public fixture "${fixture.id}" is not reachable from the public hallway`);
      }
    }
  }

  for (const slot of building.slots) {
    slotById.set(slot.id, slot);
    if (!floorIds.has(slot.floorId)) errors.push(`Unit "${slot.id}" references missing floor "${slot.floorId}"`);
    if (!Number.isFinite(slot.rentFiatPerDay) || slot.rentFiatPerDay <= 0) errors.push(`Unit "${slot.id}" has invalid FIAT rent`);
    if (!Number.isFinite(slot.buyPriceFiat) || slot.buyPriceFiat <= 0) errors.push(`Unit "${slot.id}" has invalid FIAT buy price`);
    if (slot.size.widthM <= 0 || slot.size.depthM <= 0) errors.push(`Unit "${slot.id}" has invalid size`);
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
  }

  for (const [slotId, references] of floorSlotReferences) {
    if (references !== 1) errors.push(`Unit "${slotId}" must be listed by exactly one floor`);
  }
  for (const slot of building.slots) {
    if (!floorSlotReferences.has(slot.id)) errors.push(`Unit "${slot.id}" is not listed by a floor`);
  }
  for (const business of building.businesses) {
    const slot = slotById.get(business.slotId);
    if (!slot || slot.businessId !== business.id) errors.push(`Business "${business.id}" has no matching unit`);
  }
  for (const endpoint of building.phoneEndpoints) {
    if (!floorById.has(endpoint.floorId)) errors.push(`Phone endpoint "${endpoint.id}" references a missing floor`);
    if (endpoint.requiredPlanId !== "CALLL HOME") errors.push(`Phone endpoint "${endpoint.id}" has an unexpected plan`);
  }
  for (const id of duplicates(building.phoneEndpoints.map((endpoint) => endpoint.id))) {
    errors.push(`Duplicate phone endpoint id "${id}"`);
  }
  if (building.planOffers.length !== 2) errors.push("Shadow Tower must expose CALLL HOME and PABLO PRIME plan offers");
  for (const id of duplicates(building.planOffers.map((offer) => offer.planId))) {
    errors.push(`Duplicate plan offer "${id}"`);
  }
  for (const offer of building.planOffers) {
    if (offer.planId === "PABLO PRIME" && !offer.includesPlanIds.includes("CALLL HOME")) {
      errors.push("PABLO PRIME must include the CALLL HOME phone plan");
    }
    if (offer.planId === "CALLL HOME" && offer.includesPlanIds.length > 0) {
      errors.push("CALLL HOME must also be purchasable on its own");
    }
    const surfaces = new Set(offer.purchaseSurfaces.map((surface) => surface.kind));
    if (!surfaces.has("counter") || !surfaces.has("terminal")) {
      errors.push(`Plan "${offer.planId}" must be sold at the lobby counter and any in-game terminal`);
    }
    for (const surface of offer.purchaseSurfaces) {
      if (surface.kind === "counter") {
        const lobby = floorById.get(surface.floorId);
        const fixture = lobby?.publicFixtures?.find((candidate) => candidate.id === surface.fixtureId);
        if (
          surface.floorId !== "L"
          || !lobby
          || !fixture
          || fixture.kind !== "counter"
          || !reachableHallwayCells.has(fixture.hallwayCellId)
        ) {
          errors.push("Lobby PABLO PRIME counter must be a fixed public fixture reachable from the hallway");
        }
      } else if (surface.kind === "terminal" && surface.scope !== "any") {
        errors.push("PABLO PRIME terminal offer must be available at any in-game terminal");
      }
    }
  }
  for (const id of duplicates(building.publicWorkspaces.map((workspace) => workspace.id))) {
    errors.push(`Duplicate public workspace "${id}"`);
  }
  for (const workspace of building.publicWorkspaces) {
    if (!floorIds.has(workspace.floorId)) errors.push(`Public workspace "${workspace.id}" references a missing floor`);
    if (!businessById.has(workspace.providerBusinessId)) {
      errors.push(`Public workspace "${workspace.id}" references a missing provider business`);
    }
    if (!Number.isInteger(workspace.capacity) || workspace.capacity <= 0) {
      errors.push(`Public workspace "${workspace.id}" has invalid capacity`);
    }
    if (workspace.access !== "public" || workspace.privacy !== "low" || workspace.furniturePlacementAllowed !== false) {
      errors.push(`Public workspace "${workspace.id}" must remain public, low-privacy, and non-customizable`);
    }
    if (
      workspace.rental.requiresHourlyRental !== true
      || workspace.rental.billingUnit !== "hour"
      || !Number.isFinite(workspace.rental.priceFiatPerUnitPerHour)
      || workspace.rental.priceFiatPerUnitPerHour <= 0
      || workspace.rental.rateShownBeforeRental !== true
      || workspace.rental.countdownEnabled !== true
      || workspace.rental.autoReleaseAtExpiry !== true
    ) {
      errors.push(`Public workspace "${workspace.id}" must use timed hourly FIAT rental`);
    }
  }
  if (
    building.progression[0]?.id !== "organization"
    || building.progression[0]?.order !== 1
    || building.progression[0]?.priority !== "foundation-and-management"
    || !building.progression[0]?.actions.includes("found")
    || !building.progression[0]?.actions.includes("join")
    || building.progression[1]?.id !== "office"
    || building.progression[1]?.order !== 2
    || building.progression[1]?.prerequisiteStepId !== "organization"
    || !building.progression[1]?.actions.includes("rent")
    || !building.progression[1]?.actions.includes("buy")
  ) {
    errors.push("Progression must establish or join an organization before renting or buying an office");
  }
  if (
    building.officeOnlyPerks.requiresOwnedOrRentedOffice !== true
    || !["private-desk-phone", "private-calls", "team-desks"].every((perk) => building.officeOnlyPerks.perks.includes(perk as "private-desk-phone" | "private-calls" | "team-desks"))
  ) {
    errors.push("Private phone, calls, and team desks must require an owned or rented office");
  }

  return errors;
}

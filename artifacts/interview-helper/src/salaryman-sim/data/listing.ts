/**
 * A vacant suite's listing (user, Dec 16): what you need to know to rent or buy it.
 * Where it is, its size and shape, its frontage, foot traffic, what it suits, the price per square meter,
 * how long buying takes to pay back against rent, the zoning and what SHADOW SPACE asks of a tenant.
 */
import { PLATE, unitGeom } from "./tower-floors";
import type { TowerUnitSlot } from "../engine/types";

export const LEASE_CREDIT_MIN = 600;

export function listingFor(slot: TowerUnitSlot): string[] {
  const lobby = slot.floorId === "01";
  const u = unitGeom(slot.unitNumber - 1, lobby ? PLATE.lobbyEdges : PLATE.upperEdges);
  const w = Math.round((u.x1 - u.x0 + 1) / 2), d = Math.round((u.y1 - u.y0 + 1) / 2);
  const where = u.face === "n" ? "SOUTH ROW · DOOR ON THE SOUTH HALL" : u.face === "s" ? "BACK CORNER · DOOR ON THE NORTH HALL"
    : u.outer ? "BACK ROW · DOOR ON THE SERVICE WALKWAY · WINDOWS ON THE CITY" : "FRONT ROW · GLASS FRONT ON THE MAIN WALKWAY";
  const traffic = lobby && !u.outer ? "HIGH" : lobby || !u.outer ? "MEDIUM" : "LOW";
  const area = slot.sizeSqM;
  const suits = area < 25 ? "A KIOSK, A STALL, A ONE-PERSON TRADE" : area < 60 ? "A SMALL SHOP OR A PRIVATE OFFICE" : area < 120 ? "A SHOP WITH A BACK ROOM, A TEAM OFFICE" : "A FLAGSHIP STORE, A SHOWROOM, HEAD OFFICE";
  const floorNo = Number(slot.floorId);
  const zoning = lobby ? "BUSINESS ONLY" : floorNo > 10 ? "BUSINESS OR HOME" : "BUSINESS ONLY (HOMES START ABOVE FLOOR 10)";
  const monthly = Math.round(slot.rentFiatPerDay * 30);
  const payback = Math.round(slot.buyPriceFiat / Math.max(1, monthly));
  return [
    `${lobby ? "LOBBY" : `FLOOR ${slot.floorId}`} · SUITE ${slot.unitNumber} · ${where}`,
    `${area} SQ M · ABOUT ${w} × ${d} M · FOOT TRAFFIC ${traffic}`,
    `GOOD FOR ${suits}`,
    `TO OWN ƒ${slot.buyPriceFiat.toLocaleString()} · RENT ƒ${monthly.toLocaleString()}/MONTH (ƒ${(monthly / Math.max(1, area)).toFixed(0)} PER SQ M) · OWNING PAYS FOR ITSELF IN ${payback} MONTHS`,
    `ZONING ${zoning}`,
    `TO SIGN: CREDIT ${LEASE_CREDIT_MIN}+ AND A BUSINESS, REAL OR FICTITIOUS`,
  ];
}

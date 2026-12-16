/**
 * A vacant suite's listing (user, Dec 16): what you need to know to rent or buy it.
 * Where it is, its size and shape, its frontage, foot traffic, what it suits, the price per square meter,
 * how long buying takes to pay back against rent, the zoning and what SHADOW SPACE asks of a tenant.
 */
import { quotePlan } from "./debt";
import { PLATE, unitGeom } from "./tower-floors";
import type { TowerUnitSlot } from "../engine/types";

export const LEASE_CREDIT_MIN = 600;

export function listingFor(slot: TowerUnitSlot, aprBps?: number): string[] {
  const lobby = slot.floorId === "01";
  const u = unitGeom(slot.unitNumber - 1, lobby ? PLATE.lobbyEdges : PLATE.upperEdges);
  const w = Math.round((u.x1 - u.x0 + 1) / 2), d = Math.round((u.y1 - u.y0 + 1) / 2);
  const where = u.face === "n" ? "SOUTH ROW · DOOR ON THE SOUTH HALL" : u.face === "s" ? "BACK CORNER · DOOR ON THE NORTH HALL"
    : u.outer ? "BACK ROW · DOOR ON THE SERVICE WALKWAY · WINDOWS ON THE CITY" : "FRONT ROW · GLASS FRONT ON THE MAIN WALKWAY";
  const traffic = lobby && !u.outer ? "HIGH" : lobby || !u.outer ? "MEDIUM" : "LOW";
  const area = slot.sizeSqM;
  const floorNo = Number(slot.floorId);
  // above floor 10 a suite can be a home: families are who the residential floors are for
  const homeSuits = area < 40 ? "A STUDIO FOR ONE OR TWO" : area < 90 ? "A FAMILY HOME (TWO OR THREE BEDROOMS), OR A SHOP FOR THE FLOOR'S FAMILIES: A CORNER STORE, A DAYCARE, A LAUNDRY" : "A LARGE FAMILY HOME, OR A HOME WITH ITS OWN STUDIO OR SHOP";
  const suits = floorNo > 10 ? homeSuits : area < 25 ? "A KIOSK, A STALL, A ONE-PERSON TRADE" : area < 60 ? "A SMALL SHOP OR A PRIVATE OFFICE" : area < 120 ? "A SHOP WITH A BACK ROOM, A TEAM OFFICE" : "A FLAGSHIP STORE, A SHOWROOM, HEAD OFFICE";
  const zoning = lobby ? "BUSINESS ONLY" : floorNo > 10 ? "BUSINESS OR HOME" : "BUSINESS ONLY (HOMES START ABOVE FLOOR 10)";
  const monthly = Math.round(slot.rentFiatPerDay * 30);
  const payback = Math.round(slot.buyPriceFiat / Math.max(1, monthly));
  return [
    `${lobby ? "LOBBY" : `FLOOR ${slot.floorId}`} · SUITE ${slot.unitNumber} · ${where}`,
    `${area} SQ M · ABOUT ${w} × ${d} M · FOOT TRAFFIC ${traffic}`,
    `GOOD FOR ${suits}`,
    `TO OWN ƒ${slot.buyPriceFiat.toLocaleString()} (ƒ${Math.round(slot.buyPriceFiat / Math.max(1, area)).toLocaleString()} PER SQ M)`,
    `RENT ƒ${monthly.toLocaleString()}/MONTH (ƒ${(monthly / Math.max(1, area)).toFixed(0)} PER SQ M A MONTH) · OWNING PAYS FOR ITSELF IN ${payback} MONTHS`,
    `FURNISHED: NO · BARE WALLS, FLOORS, LIGHTS · FURNISHING PACKAGE ABOUT ƒ${Math.round(area * 45).toLocaleString()} (DESK, CHAIRS, LIGHTS, COOLER) AT HAUS NOIR`,
    ...(aprBps !== undefined ? (() => {
      const principal = slot.buyPriceFiat - Math.round(slot.buyPriceFiat * 0.2);
      const q12 = quotePlan(principal, aprBps, 12), q24 = quotePlan(principal, aprBps, 24);
      return [`PAYMENT PLAN: YES · BANCO OMBRA MORTGAGE · 20% DOWN ƒ${Math.round(slot.buyPriceFiat * 0.2).toLocaleString()} · APR ${(aprBps / 100).toFixed(1)}% AT YOUR CREDIT`, `12 MONTHLY PAYMENTS OF ƒ${q12.installment.toLocaleString()} (TOTAL ƒ${q12.total.toLocaleString()}) OR 24 OF ƒ${q24.installment.toLocaleString()} (TOTAL ƒ${q24.total.toLocaleString()}) · 3 MISSED AND THE BANK TAKES IT BACK`];
    })() : ["PAYMENT PLAN: YES · BANCO OMBRA MORTGAGE · 20% DOWN"]),
    `ZONING ${zoning}`,
    `TO SIGN: CREDIT ${LEASE_CREDIT_MIN}+ AND A BUSINESS, REAL OR FICTITIOUS`,
  ];
}

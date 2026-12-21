/**
 * Who is who at a glance (user, Dec 17: "we need our assets clean so we can tell who is who"): every role wears its
 * own uniform, colour and silhouette, so in the ASCII you can tell a banker from a crew hand, a refugee from a thief,
 * the yakuza from security, without a name tag (name tags stay for real players only). The looks live in LOOKS in
 * render/LobbyScene3D.tsx; this file says which role each person gets.
 */
export type RoleLook = "banker" | "realtor" | "medic" | "crew" | "builder" | "shopkeeper" | "security" | "collector" | "officeBoss" | "refugee" | "thief" | "yakuza" | "visitor";
const slug = (unitId: string) => unitId.replace(/^[0-9B]+-/, "");
/** The look for someone on the roster, by the unit they work for. */
export function lookForUnit(unitId: string): RoleLook {
  const u = slug(unitId);
  if (u === "banco-ombra") return "banker";
  if (u === "pablo-corp-real-estate") return "realtor";
  if (u === "lumen-care-clinic" || u === "third-shift-pharmacy") return "medic";
  if (u === "construction" || u === "materials-supply") return "builder";
  if (["power", "water", "power-station", "water-pumping", "plumbing-department", "disaster-response", "lift-crew", "systems", "trash", "shipping", "food-supply", "vital-supplies-storage"].includes(u)) return "crew";
  if (u === "corporate-security" || u === "jail" || unitId === "division-security") return "security";
  if (u === "collections") return "collector";
  if (unitId === "tower" || unitId.startsWith("division-") || u === "administration") return "officeBoss";
  return "shopkeeper";
}
/** The look for anyone in the world, by id and role. */
export function lookFor(id: string, role: string | undefined, unitOf: (id: string) => string | undefined): string {
  if (id.startsWith("guard-")) return "security";
  if (id.startsWith("refugee-")) return "refugee";
  if (id.startsWith("thief-")) return "thief";
  if (id.startsWith("yakuza-")) return "yakuza";
  if (id.startsWith("outsider-t-")) return "outsiderTail";
  if (id.startsWith("outsider-")) return "outsider";
  const unit = unitOf(id);
  if (unit) return lookForUnit(unit);
  return role ?? "visitor";
}

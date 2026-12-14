import type { FeatureKey } from "@/hooks/use-plan";

/**
 * Site rule: no sign-in gate unless the feature is paid or needs saved user data.
 * - free:    opens for everyone (the default).
 * - account: needs the user's own saved data; shows the sign-in screen when signed out.
 * - paid:    shows the paid pop-up (log in / upgrade) until the plan includes it.
 * Pages that keep their own records (accounting, CRM, documents…) gate themselves.
 */
export type RouteAccess =
  | { kind: "free" }
  | { kind: "account" }
  | { kind: "paid"; featureKey: FeatureKey; feature: string };

const PAID_ROUTES: { prefix: string; featureKey: FeatureKey; feature: string }[] = [
  { prefix: "/phone", featureKey: "phone_system", feature: "CALLL HOME" },
  { prefix: "/comms", featureKey: "phone_system", feature: "CALLL HOME" }, // Payphone (Twilio)
  { prefix: "/business/autopilot", featureKey: "claw_bot", feature: "PABLO PRIME" },
  { prefix: "/pablo/deck", featureKey: "claw_bot", feature: "PABLO PRIME" }, // PABLO DECK
  { prefix: "/cyber-deck", featureKey: "claw_bot", feature: "PABLO PRIME" }, // PABLO DECK (legacy path)
];

// Routes with no page-level gate of their own that only make sense for an account.
const ACCOUNT_ROUTES = ["/settings", "/onboarding", "/profile/admin", "/profile/moderator"];

const under = (path: string, prefix: string) => path === prefix || path.startsWith(`${prefix}/`);

export function routeAccess(pathname: string): RouteAccess {
  const path = pathname.split("?")[0] || "/";
  const paid = PAID_ROUTES.find((r) => under(path, r.prefix));
  if (paid) return { kind: "paid", featureKey: paid.featureKey, feature: paid.feature };
  if (ACCOUNT_ROUTES.some((prefix) => under(path, prefix))) return { kind: "account" };
  return { kind: "free" };
}

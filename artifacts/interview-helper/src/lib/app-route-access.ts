import type { FeatureKey } from "@/hooks/use-plan";

const PUBLIC_EXACT_PATHS = new Set([
  "/",
  "/landing",
  "/sign-in",
  "/sign-up",
  "/pricing",
  "/alpha",
  "/pablo",
  "/pablo/",
  "/pablo/promo",
  "/legal",
  "/updates",
  "/sms-opt-in",
  "/sms-disclaimer",
]);

export type RouteAccess =
  | { kind: "free" }
  | { kind: "account" }
  | { kind: "paid"; featureKey: FeatureKey; feature: string };

const PAID_ROUTES: { prefix: string; featureKey: FeatureKey; feature: string }[] = [
  { prefix: "/phone", featureKey: "phone_system", feature: "CALLL HOME" },
  { prefix: "/comms", featureKey: "phone_system", feature: "CALLL HOME" },
  { prefix: "/business/autopilot", featureKey: "claw_bot", feature: "PABLO PRIME" },
  { prefix: "/pablo/deck", featureKey: "claw_bot", feature: "PABLO PRIME" },
  { prefix: "/cyber-deck", featureKey: "claw_bot", feature: "PABLO PRIME" },
];

const ACCOUNT_ROUTES = ["/settings", "/onboarding", "/profile/admin", "/profile/moderator"];
const normalizePath = (pathname: string) => pathname.split("?")[0].replace(/\/+$/, "") || "/";
const under = (path: string, prefix: string) => path === prefix || path.startsWith(`${prefix}/`);

export function requiresAppSignIn(pathname: string): boolean {
  const path = normalizePath(pathname);
  if (PUBLIC_EXACT_PATHS.has(path)) return false;
  if (path.startsWith("/sign-in/") || path.startsWith("/sign-up/")) return false;
  if (path.startsWith("/legal/")) return false;
  return true;
}

export function routeAccess(pathname: string): RouteAccess {
  const path = normalizePath(pathname);
  const paid = PAID_ROUTES.find((route) => under(path, route.prefix));
  if (paid) return { kind: "paid", featureKey: paid.featureKey, feature: paid.feature };
  if (ACCOUNT_ROUTES.some((prefix) => under(path, prefix))) return { kind: "account" };
  return { kind: "free" };
}

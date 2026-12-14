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

export function requiresAppSignIn(pathname: string): boolean {
  const path = pathname.split("?")[0].replace(/\/+$/, "") || "/";
  if (PUBLIC_EXACT_PATHS.has(path)) return false;
  if (path.startsWith("/sign-in/") || path.startsWith("/sign-up/")) return false;
  if (path.startsWith("/legal/")) return false;
  return true;
}

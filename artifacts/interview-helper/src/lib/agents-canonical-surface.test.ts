import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const source = (path: string) => readFileSync(resolve(process.cwd(), path), "utf8");
const app = source("src/App.tsx");
const plans = source("src/pages/Plans.tsx");

describe("canonical Pixel Agents marketplace surface", () => {
  it.each([
    "/console/agents",
    "/intel/agents",
    "/store/bots/vending",
    "/agents",
  ])("redirects legacy agent link %s to /pricing", (path) => {
    const routeAt = app.indexOf(`path="${path}"`);
    expect(routeAt).toBeGreaterThan(-1);
    expect(app.slice(routeAt, routeAt + 160)).toContain('to="/pricing"');
  });

  it("sends every old pledge link to the plans page at /upgrade", () => {
    for (const path of ["/pledge", "/pledge/agents", "/pricing", "/investors"]) {
      expect(app).toContain(`<Route path="${path}" component={ToUpgradeRedirect} />`);
    }
  });

  it("keeps legacy plan views on the canonical pricing page", () => {
    expect(app).not.toContain('params.get("view") === "agents"');
    expect(app).toContain("return <Plans />");
  });

  it("keeps monthly membership checkout on the pricing page", () => {
    expect(plans).toContain('new URLSearchParams(window.location.search).get("view") === "prime"');
    expect(plans).toContain('/api/stripe/create-checkout-session');
    expect(plans).not.toContain('/api/pledge/');
    expect(plans).not.toContain("MEMBERSHIP_IMAGES");
    expect(plans).not.toContain("$500–$2,000");
    expect(plans).toContain("A direct, personal quote");
    expect(plans).toContain('item.subscriptionFeature === "claw_bot" ? "PABLO PRIME"');
  });

  it("keeps /upgrade public and returns buyers to the storefront after sign-in", () => {
    const pricingRoute = '<Route path="/upgrade" component={PlansRoute} />';
    const pricingRouteAt = app.indexOf(pricingRoute);
    expect(pricingRouteAt).toBeGreaterThan(-1);
    expect(app.slice(pricingRouteAt - 220, pricingRouteAt)).not.toContain("FeatureAuthGate");
    expect(app).toContain("function PlansRoute()");
    expect(app).toContain("return <Plans />;");
    expect(plans).toContain('login(`${window.location.pathname}${window.location.search}`)');
  });
});
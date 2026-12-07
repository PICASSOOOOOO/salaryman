/** E2E smoke checks for the public Pablo surface and its sign-in handoff. */

import { test, expect } from "@playwright/test";

test("Pablo mounts the nebula instead of the route loading screen", async ({ page }) => {
  await page.goto("/pablo", { waitUntil: "networkidle" });

  await expect(page.locator('[data-testid="pablo-orb"]')).toBeVisible();
  await expect(page.locator('[data-testid="pablo-orb"] canvas')).toHaveCount(1);
  await expect(page.getByText("PABLO // SYNCING")).toHaveCount(0);
});

test("free Pablo and the Quiet control stay available on phone and desktop", async ({ page }) => {
  await page.addInitScript(() => window.localStorage.setItem("pablo.quiet-mode.v1", "1"));
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto("/pablo", { waitUntil: "networkidle" });

  const quiet = page.getByTestId("pablo-quiet-toggle");
  await expect(page.locator('[data-testid="pablo-orb"]')).toBeVisible();
  await expect(quiet).toBeVisible();
  await expect(quiet).toHaveAttribute("aria-pressed", "true");

  await page.setViewportSize({ width: 1280, height: 800 });
  await expect(quiet).toBeVisible();
});

test("console sign-in reaches the Replit authorization handoff", async ({ page }) => {
  await page.goto("/console", { waitUntil: "networkidle" });

  const signIn = page.getByRole("button", { name: "SIGN IN" });
  await expect(signIn).toBeVisible();
  await Promise.all([
    page.waitForURL(/https:\/\/replit\.com\/(?:oidc\/auth|oidc\/login|oidc-login-consent)/),
    signIn.click(),
  ]);
});
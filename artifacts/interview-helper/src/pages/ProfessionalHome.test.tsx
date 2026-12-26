// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

const authState = vi.hoisted(() => ({
  isAuthenticated: false,
  isLoading: false,
  navigate: vi.fn(),
}));

vi.mock("wouter", async (importOriginal) => {
  const actual = await importOriginal<typeof import("wouter")>();
  return {
    ...actual,
    useLocation: () => ["/", authState.navigate],
  };
});

vi.mock("@/hooks/use-auth", () => ({
  useAuth: () => authState,
}));

vi.mock("@/hooks/use-plan", () => ({
  usePlan: () => ({ isOwner: false }),
}));

vi.mock("@/hooks/use-notifications", () => ({
  useNotifications: () => ({
    notifications: [],
    unreadCount: 0,
    markRead: vi.fn(),
    dismiss: vi.fn(),
    clearAll: vi.fn(),
  }),
}));

import ProfessionalHome from "./ProfessionalHome";

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  authState.isAuthenticated = false;
  authState.isLoading = false;
  authState.navigate.mockClear();
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe("ProfessionalHome header", () => {
  it("keeps the menu visible and adds a sign-in link while signed out", () => {
    act(() => root.render(<ProfessionalHome />));

    expect(container.querySelector(".home-start-link")).toBeNull();
    const startWorkButton = container.querySelector(".start-work-button");
    expect(startWorkButton).not.toBeNull();
    const loginLink = container.querySelector(".home-login-link") as HTMLAnchorElement;
    expect(loginLink?.textContent).toBe("LOG IN");
    expect(loginLink?.getAttribute("href")).toContain("/sign-in?returnTo=%2F");

    expect(document.body.querySelector("#workspace-navigation-menu")).toBeNull();
  });

  it("signed out, a menu item opens its own route (paid ones then show the paid pop-up)", () => {
    act(() => root.render(<ProfessionalHome />));
    act(() => container.querySelector<HTMLButtonElement>('[data-testid="start-work-menu-trigger"]')!.click());
    const prime = document.body.querySelector<HTMLAnchorElement>('.workspace-menu-link[href="/business/autopilot"]');
    expect(prime).not.toBeNull();
    act(() => prime!.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, button: 0 })));
    expect(authState.navigate).toHaveBeenCalledWith("/business/autopilot");
  });

  it("opens the grouped Start Work menu and opens The Office", () => {
    authState.isAuthenticated = true;
    act(() => root.render(<ProfessionalHome />));

    const startWorkButton = container.querySelector(
      '[data-testid="start-work-menu-trigger"]',
    ) as HTMLButtonElement;
    expect(startWorkButton).not.toBeNull();
    expect(startWorkButton.textContent).toContain("THE OFFICE");
    expect(container.querySelector(".home-login-link")).toBeNull();

    act(() => startWorkButton.click());
    expect(startWorkButton.getAttribute("aria-expanded")).toBe("true");
    expect(document.body.querySelector('[data-testid="workspace-navigation-menu"]')).not.toBeNull();

    const officeLink = document.body.querySelector(
      '[data-testid="workspace-menu-office"]',
    ) as HTMLAnchorElement;
    act(() => officeLink.click());
    expect(authState.navigate).toHaveBeenCalledWith("/workspace");
    expect(startWorkButton.getAttribute("aria-expanded")).toBe("false");
  });

  it("advertises exactly nine features, one for each piece of the logo, with START WORK under them", () => {
    act(() => root.render(<ProfessionalHome />));

    const tiles = Array.from(container.querySelectorAll<HTMLAnchorElement>(".home-tile"));
    expect(tiles.map((t) => t.querySelector("strong")?.textContent)).toEqual([
      "PABLO AI", "PABLO PRIME", "STATIC", "SNAILFORCE", "CALLL HOME", "SPAM SPOT", "PISE", "PABLO DECK", "JIRASSIC",
    ]);
    expect(new Set(tiles.map((t) => t.getAttribute("href"))).size).toBe(9);
    expect(container.querySelector('[data-testid="home-start-work"]')?.getAttribute("href")).toBe("/workspace");
  });

  it("keeps the authenticated header to one start-work control", () => {
    authState.isAuthenticated = true;
    act(() => root.render(<ProfessionalHome />));

    expect(container.querySelector(".home-start-link")).toBeNull();
    expect(container.querySelector(".start-work-button")).not.toBeNull();
    expect(container.textContent).not.toContain("LOG IN");
  });
});
// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  consumeQueuedWorkspaceFeatureOpen,
  WORKSPACE_FEATURE_ASSIGN_EVENT,
  WORKSPACE_START_WORK_MENU_OPEN_EVENT,
} from "@/lib/workspace-events";

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

const mocks = vi.hoisted(() => ({
  location: "/workspace",
  navigate: vi.fn(),
}));

vi.mock("wouter", async (importOriginal) => {
  const actual = await importOriginal<typeof import("wouter")>();
  return { ...actual, useLocation: () => [mocks.location, mocks.navigate] };
});
vi.mock("@/hooks/use-auth", () => ({
  useAuth: () => ({ isAuthenticated: true }),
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
vi.mock("@/hooks/use-feature-label", () => ({
  useFeatureLabel: () => ({ label: "CLASSROOM" }),
}));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (_key: string, fallback: string) => fallback }),
}));

import { MobileModuleNav } from "./MobileBottomBar";

describe("minimal global navigation", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    mocks.location = "/workspace";
    consumeQueuedWorkspaceFeatureOpen();
    mocks.navigate.mockClear();
    vi.stubGlobal("__BUILD_LABEL__", "ALPHA v24.7");
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    vi.unstubAllGlobals();
  });

  it("shows the SALARYMAN logo, alpha badge, menu, and notification bell", () => {
    act(() => root.render(<MobileModuleNav />));

    expect(container.querySelector(".app-brand-logo")?.getAttribute("src")).toContain("icon-192.png");
    expect(container.querySelector(".app-brand-name")?.textContent).toBe("SALARYMAN");
    expect(container.querySelector('[data-testid="app-brand-home"]')?.getAttribute("href")).toBe("/workspace");
    expect(container.querySelector('[data-testid="app-version-badge"]')?.textContent).toBe("ALPHA v24.7");
    expect(container.querySelector('[data-testid="start-work-menu-trigger"]')?.textContent).toContain("START WORK");
    expect(container.querySelector('button[title="Notifications"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="workspace-navigation-menu"]')).toBeNull();
  });

  it("opens the grouped menu and navigates to The Office", () => {
    act(() => root.render(<MobileModuleNav />));
    const startWork = container.querySelector<HTMLButtonElement>('[data-testid="start-work-menu-trigger"]');
    if (!startWork) throw new Error("Missing Start Work navigation link");

    act(() => startWork.click());
    const officeLink = document.body.querySelector<HTMLAnchorElement>('[data-testid="workspace-menu-office"]');
    if (!officeLink) throw new Error("Missing The Office menu link");
    act(() => officeLink.click());

    expect(mocks.navigate).toHaveBeenCalledWith("/workspace");
  });

  it("assigns a selected feature to a widget instead of opening it fullscreen", () => {
    act(() => root.render(<MobileModuleNav />));
    const assignments: Array<{ path: string; targetSlot: number | null }> = [];
    const onAssign = (event: Event) => {
      assignments.push((event as CustomEvent<{ path: string; targetSlot: number | null }>).detail);
    };
    window.addEventListener(WORKSPACE_FEATURE_ASSIGN_EVENT, onAssign);

    const startWork = container.querySelector<HTMLButtonElement>('[data-testid="start-work-menu-trigger"]');
    if (!startWork) throw new Error("Missing Start Work menu button");
    act(() => startWork.click());
    const crmLink = document.body.querySelector<HTMLAnchorElement>('.workspace-menu-link[href="/business/crm"]');
    if (!crmLink) throw new Error("Missing CRM feature link");
    act(() => crmLink.click());

    window.removeEventListener(WORKSPACE_FEATURE_ASSIGN_EVENT, onAssign);
    expect(assignments).toEqual([{ path: "/business/crm", targetSlot: null }]);
    expect(mocks.navigate).not.toHaveBeenCalled();
  });

  it("returns to The Office and queues the selected widget from another feature", () => {
    mocks.location = "/business";
    act(() => root.render(<MobileModuleNav />));

    const startWork = container.querySelector<HTMLButtonElement>('[data-testid="start-work-menu-trigger"]');
    if (!startWork) throw new Error("Missing Start Work menu button");
    act(() => startWork.click());
    const phoneLink = document.body.querySelector<HTMLAnchorElement>('.workspace-menu-link[href="/phone"]');
    if (!phoneLink) throw new Error("Missing CALLL HOME feature link");
    act(() => phoneLink.click());

    expect(mocks.navigate).toHaveBeenCalledWith("/workspace");
    expect(consumeQueuedWorkspaceFeatureOpen()).toBe("/phone");
  });

  it("shows the simplified feature list without game-only browser destinations", () => {
    act(() => root.render(<MobileModuleNav />));
    const startWork = container.querySelector<HTMLButtonElement>('[data-testid="start-work-menu-trigger"]');
    if (!startWork) throw new Error("Missing Start Work menu button");
    act(() => startWork.click());

    const menu = document.body.querySelector<HTMLElement>('[data-testid="workspace-navigation-menu"]');
    expect(menu?.querySelector('[data-testid="workspace-menu-office"]')?.textContent).toContain("THE OFFICE");
    expect(menu?.querySelector('.workspace-menu-link[href="/creative/video"]')?.textContent).toContain("PISE");
    expect(menu?.querySelector('.workspace-menu-link[href="/1999"]')?.textContent).toContain("1999");
    expect(menu?.querySelector('.workspace-menu-link[href="/business/autopilot"]')?.textContent).toContain("PABLO PRIME");
    expect(menu?.querySelector('.workspace-menu-link[href="/business/crm"]')?.textContent).toContain("CRM");
    expect(menu?.querySelector('.workspace-menu-link[href="/platform"]')?.textContent).toContain("DEVELOPER SETTINGS");
    expect(menu?.querySelector('.workspace-menu-link[href="/pledge"]')?.textContent).toContain("PLEDGE STORE");
    expect(menu?.querySelector('.workspace-menu-link[href="/business/marketplace"]')).toBeNull();
    expect(menu?.querySelector('.workspace-menu-link[href="/armory"]')).toBeNull();
    expect(menu?.querySelector('.workspace-menu-link[href="/marketplace"]')).toBeNull();
    expect(menu?.querySelector(".workspace-menu-groups")).toBeNull();
    const destinations = Array.from(document.body.querySelectorAll(".workspace-navigation-menu a"))
      .map((link) => link.getAttribute("href"));
    expect(new Set(destinations).size).toBe(destinations.length);
  });

  it("opens the selected feature's submenu from a widget request and assigns to that cell", () => {
    act(() => root.render(<MobileModuleNav />));
    const menuRequests: Array<{ targetSlot: number | null; groupId: string | null }> = [];
    const assignments: Array<{ path: string; targetSlot: number | null }> = [];
    const onMenuRequest = (event: Event) => {
      menuRequests.push((event as CustomEvent<{ targetSlot: number | null; groupId: string | null }>).detail);
    };
    const onAssign = (event: Event) => {
      assignments.push((event as CustomEvent<{ path: string; targetSlot: number | null }>).detail);
    };
    window.addEventListener(WORKSPACE_START_WORK_MENU_OPEN_EVENT, onMenuRequest);
    window.addEventListener(WORKSPACE_FEATURE_ASSIGN_EVENT, onAssign);
    act(() => window.dispatchEvent(new CustomEvent(WORKSPACE_START_WORK_MENU_OPEN_EVENT, {
      detail: { targetSlot: 2, groupId: "phone" },
    })));

    const submenu = document.body.querySelector<HTMLElement>('[data-testid="workspace-menu-widget-submenu-phone"]');
    expect(submenu).not.toBeNull();
    const contactsLink = submenu?.querySelector<HTMLAnchorElement>('.workspace-menu-link[href="/phone/contacts"]');
    if (!contactsLink) throw new Error("Missing CALLL HOME contacts subfeature");
    act(() => contactsLink.click());

    window.removeEventListener(WORKSPACE_START_WORK_MENU_OPEN_EVENT, onMenuRequest);
    window.removeEventListener(WORKSPACE_FEATURE_ASSIGN_EVENT, onAssign);
    expect(menuRequests).toEqual([{ targetSlot: 2, groupId: "phone" }]);
    expect(assignments).toEqual([{ path: "/phone/contacts", targetSlot: 2 }]);
    expect(mocks.navigate).not.toHaveBeenCalled();
  });
  it("keeps the locked SALARYMAN OS out of the browser feature menu", () => {
    act(() => root.render(<MobileModuleNav />));
    const startWork = container.querySelector<HTMLButtonElement>('[data-testid="start-work-menu-trigger"]');
    if (!startWork) throw new Error("Missing Start Work menu button");
    act(() => startWork.click());

    const osLink = document.body.querySelector<HTMLAnchorElement>('[data-testid="workspace-menu-salaryman-os"]');
    expect(osLink).toBeNull();
    expect(consumeQueuedWorkspaceFeatureOpen()).toBeNull();
  });

  it("closes the grouped menu with Escape", () => {
    act(() => root.render(<MobileModuleNav />));
    const startWork = container.querySelector<HTMLButtonElement>('[data-testid="start-work-menu-trigger"]');
    if (!startWork) throw new Error("Missing Start Work menu button");
    act(() => startWork.click());

    act(() => window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })));
    expect(document.body.querySelector('[data-testid="workspace-navigation-menu"]')).toBeNull();
    expect(startWork.getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(startWork);
  });
});

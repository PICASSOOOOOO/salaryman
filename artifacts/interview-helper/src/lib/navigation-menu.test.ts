// @vitest-environment node
import { describe, expect, it } from "vitest";
import { isAppNavItemActive, PRIMARY_NAV_ITEMS } from "./app-navigation";
import { getModuleForPath } from "./modules";
import {
  WORKSPACE_MENU_OFFICE,
  WORKSPACE_MENU_OS,
  WORKSPACE_MENU_SECTIONS,
  type WorkspaceMenuEntry,
} from "./navigation-menu";

function flatten(entries: WorkspaceMenuEntry[]): WorkspaceMenuEntry[] {
  return entries.flatMap((entry) => [entry, ...flatten(entry.children ?? [])]);
}

const sectionsById = new Map(WORKSPACE_MENU_SECTIONS.map((section) => [section.id, section]));
const allEntries = flatten([
  WORKSPACE_MENU_OFFICE,
  ...WORKSPACE_MENU_SECTIONS.flatMap((section) => section.entries),
  WORKSPACE_MENU_OS,
]);

describe("consolidated workspace navigation", () => {
  it("keeps the shared Office shortcut and SALARYMAN OS destination", () => {
    expect(WORKSPACE_MENU_OFFICE).toMatchObject({ path: "/workspace", label: "THE OFFICE" });
    expect(WORKSPACE_MENU_OS).toMatchObject({ path: "/desktop", label: "SALARYMAN OS" });
  });

  it("uses the product's simplified main feature groups", () => {
    expect(WORKSPACE_MENU_SECTIONS.map(({ id }) => id)).toEqual([
      "pablo",
      "call-home",
      "creative",
      "office",
      "settings",
      "business",
      "marketing",
      "pledge-store",
    ]);
    expect(sectionsById.get("pablo")?.entries.map(({ path, label }) => [path, label])).toEqual([
      ["/pablo", "PABLO AI"],
      ["/business/autopilot", "PABLO PRIME"],
    ]);
    expect(sectionsById.get("call-home")?.entries.map(({ path, label }) => [path, label])).toEqual([
      ["/phone", "CALLL HOME"],
      ["/business/crm", "CRM"],
    ]);
    expect(sectionsById.get("creative")?.entries.map(({ path, label }) => [path, label])).toEqual([
      ["/creative/video", "PISE"],
      ["/creative/writer", "HEMINGWAY"],
      ["/1999", "1999"],
      ["/hummingbird", "HUMMINGBIRD"],
    ]);
  });

  it("puts Organization under Office and developer tools under Settings", () => {
    expect(sectionsById.get("office")?.entries.map(({ path, label }) => [path, label])).toEqual([
      ["/organizations", "ORGANIZATION"],
      ["/comms", "COMMS"],
    ]);
    expect(sectionsById.get("settings")?.entries.map(({ path, label }) => [path, label])).toEqual([
      ["/settings", "SETTINGS"],
      ["/platform", "DEVELOPER SETTINGS"],
    ]);
    expect(sectionsById.get("settings")?.entries[1].hint).toContain("API KEYS");
    expect(sectionsById.get("settings")?.entries[1].hint).toContain("WEBHOOKS");
    expect(sectionsById.get("settings")?.entries[1].hint).toContain("ENDPOINTS");
  });

  it("has no pledge store and omits browser-only game menus", () => {
    const paths = allEntries.map((entry) => entry.path);
    expect(paths).not.toContain("/pledge");
    expect(paths).not.toContain("/business/marketplace");
    expect(paths).not.toContain("/marketplace");
    expect(paths).not.toContain("/armory");
    expect(paths).not.toContain("/tower");
    expect(paths.filter((path) => path === "/business/autopilot")).toHaveLength(1);
  });

  it("keeps the main menu compact, flat, and free of duplicate destinations", () => {
    expect(WORKSPACE_MENU_SECTIONS.flatMap(({ entries }) => entries)
      .every((entry) => entry.children === undefined)).toBe(true);
    const paths = allEntries.map((entry) => entry.path);
    expect(new Set(paths).size).toBe(paths.length);
  });

  it("keeps established route navigation active for feature subroutes", () => {
    for (const path of ["/bots/factory", "/phone/secretary", "/bots/ad-studio", "/marketing/ads"]) {
      expect(getModuleForPath(path)?.id, path).toBe("bots");
      expect(isAppNavItemActive(PRIMARY_NAV_ITEMS.find(({ id }) => id === "bots")!, path), path).toBe(true);
    }
    expect(getModuleForPath("/phone/coach")?.id).toBe("phone");
    expect(isAppNavItemActive(PRIMARY_NAV_ITEMS.find(({ id }) => id === "phone")!, "/phone/coach")).toBe(true);
    // PABLO DECK is its own feature, separate from PABLO AI.
    expect(getModuleForPath("/pablo/deck")?.id).toBe("pablo-deck");
    expect(isAppNavItemActive(PRIMARY_NAV_ITEMS.find(({ id }) => id === "pablo")!, "/pablo/deck")).toBe(false);
  });
});

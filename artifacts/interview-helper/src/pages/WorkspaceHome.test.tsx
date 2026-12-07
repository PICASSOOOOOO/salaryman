import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  isMobile: false,
  isLoading: false,
  isAuthenticated: false,
  isAdmin: false,
  isApprovedDev: false,
  isApprovedTester: false,
}));

vi.mock("@/hooks/use-auth", () => ({
  useAuth: () => ({
    user: { id: "workspace-test-user" },
    isAuthenticated: state.isAuthenticated,
    isLoading: state.isLoading,
    logout: vi.fn(),
  }),
}));

vi.mock("@/hooks/use-alpha", () => ({
  useAlpha: () => ({
    isAdmin: state.isAdmin,
    isApprovedDev: state.isApprovedDev,
    isApprovedTester: state.isApprovedTester,
  }),
}));

import WorkspaceHome from "./WorkspaceHome";
import {
  consumeQueuedWorkspaceFeatureOpen,
  queueWorkspaceFeatureOpen,
  WORKSPACE_FEATURE_ASSIGN_EVENT,
  WORKSPACE_START_WORK_MENU_OPEN_EVENT,
} from "@/lib/workspace-events";
import { WORKSPACE_STARTER_PATHS } from "@/lib/workspace-widget-catalog";

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

function assignFeature(path: string, targetSlot: number | null = null) {
  window.dispatchEvent(new CustomEvent(WORKSPACE_FEATURE_ASSIGN_EVENT, {
    detail: { path, targetSlot },
  }));
}

describe("The Office workspace", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    window.localStorage.clear();
    consumeQueuedWorkspaceFeatureOpen();
    state.isLoading = false;
    state.isAuthenticated = false;
    state.isAdmin = false;
    state.isApprovedDev = false;
    state.isApprovedTester = false;
    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      value: vi.fn((media: string) => ({
        matches: state.isMobile,
        media,
        onchange: null,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        addListener: vi.fn(),
        removeListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    });
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
    state.isMobile = false;
    vi.unstubAllGlobals();
  });

  it("starts with a useful layout and supports up to nine widgets", () => {
    act(() => root.render(<WorkspaceHome />));

    expect(container.querySelectorAll(".workspace-slot")).toHaveLength(WORKSPACE_STARTER_PATHS.length);
    expect(container.querySelector('[data-testid="workspace-home"]')).not.toBeNull();

    const addButton = container.querySelector<HTMLButtonElement>('[data-testid="add-workspace-feature"]')!;
    const menuRequests: Array<{ targetSlot: number | null; groupId: string | null }> = [];
    const onMenuRequest = (event: Event) => {
      menuRequests.push((event as CustomEvent<{ targetSlot: number | null; groupId: string | null }>).detail);
    };
    window.addEventListener(WORKSPACE_START_WORK_MENU_OPEN_EVENT, onMenuRequest);
    for (let index = WORKSPACE_STARTER_PATHS.length; index < 9; index += 1) {
      act(() => addButton.dispatchEvent(new MouseEvent("click", { bubbles: true })));
      const targetSlot = menuRequests.at(-1)?.targetSlot;
      act(() => assignFeature("/pablo", targetSlot));
    }
    window.removeEventListener(WORKSPACE_START_WORK_MENU_OPEN_EVENT, onMenuRequest);

    expect(container.querySelectorAll(".workspace-slot")).toHaveLength(9);
    expect(addButton.disabled).toBe(true);
    expect(menuRequests.map(({ targetSlot }) => targetSlot)).toEqual([4, 5, 6, 7, 8]);
  });

  it("loads nine features, replaces a widget, and swaps widget positions", () => {
    window.localStorage.setItem(
      "salaryman-workspace-slots:workspace-test-user",
      JSON.stringify({ version: 2, slots: [null] }),
    );
    act(() => root.render(<WorkspaceHome />));

    const paths = [
      "/pablo",
      "/workspace/notepad",
      "/workspace/calculator",
      "/business/crm",
      "/business/autopilot",
      "/comms",
      "/creative/classroom",
      "/1999",
      "/creative/media",
    ];
    for (const path of paths) {
      act(() => {
        window.dispatchEvent(
          new CustomEvent(WORKSPACE_FEATURE_ASSIGN_EVENT, { detail: { path } }),
        );
      });
    }

    const framePath = (slot: number) => {
      const frame = container.querySelector<HTMLIFrameElement>(
        `[data-testid="widget-frame-${slot}"]`,
      );
      if (!frame) throw new Error(`missing widget frame ${slot}`);
      return new URL(frame.getAttribute("src")!, window.location.origin).pathname;
    };

    expect(container.querySelectorAll(".workspace-slot")).toHaveLength(9);
    expect(container.querySelectorAll("iframe")).toHaveLength(9);
    expect(container.querySelector(".workspace-grid")?.getAttribute("style"))
      .toContain("repeat(3, minmax(24rem, 1fr))");
    paths.forEach((path, index) => expect(framePath(index + 1)).toBe(path));

    act(() => container.querySelector<HTMLButtonElement>('[data-testid="change-feature-5"]')!.click());
    act(() => assignFeature("/phone", 4));
    expect(framePath(5)).toBe("/phone");

    act(() => container.querySelector<HTMLButtonElement>('[data-testid="change-feature-5"]')!.click());
    act(() => assignFeature("/business/autopilot", 4));
    expect(framePath(5)).toBe("/business/autopilot");

    act(() => {
      container.querySelector<HTMLButtonElement>('[data-testid="move-slot-right-1"]')!
        .dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    expect(framePath(1)).toBe(paths[1]);
    expect(framePath(2)).toBe(paths[0]);
    const saved = JSON.parse(
      window.localStorage.getItem("salaryman-workspace-slots:workspace-test-user")!,
    );
    expect(saved).toEqual({
      version: 2,
      slots: [paths[1], paths[0], ...paths.slice(2)],
    });

    const reloadContainer = document.createElement("div");
    document.body.appendChild(reloadContainer);
    const reloadRoot = createRoot(reloadContainer);
    act(() => reloadRoot.render(<WorkspaceHome />));
    expect(reloadContainer.querySelectorAll(".workspace-slot")).toHaveLength(9);
    const reloadedFrame = reloadContainer.querySelector<HTMLIFrameElement>(
      '[data-testid="widget-frame-5"]',
    )!;
    expect(new URL(reloadedFrame.getAttribute("src")!, window.location.origin).pathname)
      .toBe(paths[4]);
    act(() => reloadRoot.unmount());
    reloadContainer.remove();
  });

  it("migrates the old unversioned starter to the current starter layout", () => {
    const legacyLayout = [
      "/pablo",
      "/workspace/notepad",
      "/workspace/calculator",
      "/business/crm",
      "/business/autopilot",
      "/comms",
      "/creative/classroom",
      "/1999",
      "/creative/media",
    ];
    window.localStorage.setItem(
      "salaryman-workspace-slots:workspace-test-user",
      JSON.stringify(legacyLayout),
    );

    act(() => root.render(<WorkspaceHome />));

    expect(container.querySelectorAll(".workspace-slot")).toHaveLength(WORKSPACE_STARTER_PATHS.length);
  });

  it("loads selected features into widgets and shows only one feature on mobile", () => {
    state.isMobile = true;
    act(() => root.render(<WorkspaceHome />));

    act(() => {
      window.dispatchEvent(
        new CustomEvent(WORKSPACE_FEATURE_ASSIGN_EVENT, { detail: { path: "/comms" } }),
      );
    });
    act(() => {
      window.dispatchEvent(
        new CustomEvent(WORKSPACE_FEATURE_ASSIGN_EVENT, { detail: { path: "/workspace/notepad" } }),
      );
    });

    const frames = container.querySelectorAll<HTMLIFrameElement>("iframe");
    expect(frames).toHaveLength(1);
    expect(frames[0].getAttribute("src")).toContain("workspace/notepad");
    expect(container.querySelectorAll(".workspace-slot")).toHaveLength(WORKSPACE_STARTER_PATHS.length + 2);
  });

  it("opens the shared Start Work menu instead of rendering a second picker", () => {
    act(() => root.render(<WorkspaceHome />));
    const addFeature = container.querySelector<HTMLButtonElement>('[data-testid="add-workspace-feature"]');
    if (!addFeature) throw new Error("Missing Add a feature control");
    const requests: Array<{ targetSlot: number | null; groupId: string | null }> = [];
    const onMenuRequest = (event: Event) => {
      requests.push((event as CustomEvent<{ targetSlot: number | null; groupId: string | null }>).detail);
    };
    window.addEventListener(WORKSPACE_START_WORK_MENU_OPEN_EVENT, onMenuRequest);

    act(() => addFeature.dispatchEvent(new MouseEvent("click", { bubbles: true })));

    expect(requests).toEqual([{ targetSlot: WORKSPACE_STARTER_PATHS.length, groupId: null }]);
    expect(container.querySelector('[data-testid="workspace-feature-picker"]')).toBeNull();
    expect(container.querySelector('[role="dialog"]')).toBeNull();
    window.removeEventListener(WORKSPACE_START_WORK_MENU_OPEN_EVENT, onMenuRequest);
  });

  it("opens the same feature submenu from a widget and targets that widget", () => {
    act(() => root.render(<WorkspaceHome />));
    const requests: Array<{ targetSlot: number | null; groupId: string | null }> = [];
    const onMenuRequest = (event: Event) => {
      requests.push((event as CustomEvent<{ targetSlot: number | null; groupId: string | null }>).detail);
    };
    window.addEventListener(WORKSPACE_START_WORK_MENU_OPEN_EVENT, onMenuRequest);

    act(() => container.querySelector<HTMLButtonElement>('[data-testid="change-feature-2"]')!.click());

    expect(requests).toEqual([{ targetSlot: 1, groupId: "phone" }]);
    window.removeEventListener(WORKSPACE_START_WORK_MENU_OPEN_EVENT, onMenuRequest);
  });

  it("assigns a selected menu feature to an empty widget without opening fullscreen", () => {
    window.localStorage.setItem(
      "salaryman-workspace-slots:workspace-test-user",
      JSON.stringify({ version: 2, slots: [null] }),
    );
    act(() => root.render(<WorkspaceHome />));

    const tilePlus = container.querySelector<HTMLButtonElement>('[data-testid="add-feature-1"]');
    expect(tilePlus).not.toBeNull();
    expect(tilePlus?.disabled).toBe(false);
    act(() => tilePlus?.click());
    act(() => assignFeature("/pablo", 0));

    expect(container.querySelector(".workspace-feature-name")?.textContent).toBe("PABLO AI");
    expect(container.querySelector('[data-testid="focused-feature-frame"]')).toBeNull();
  });

  it("adds a queued menu feature to an empty widget instead of opening fullscreen", () => {
    window.localStorage.setItem(
      "salaryman-workspace-slots:workspace-test-user",
      JSON.stringify({
        version: 2,
        slots: ["/pablo", null],
      }),
    );
    queueWorkspaceFeatureOpen("/hummingbird");

    act(() => root.render(<WorkspaceHome />));

    const widgetFrame = container.querySelector<HTMLIFrameElement>('[data-testid="widget-frame-2"]');
    expect(widgetFrame?.getAttribute("src")).toContain("hummingbird");
    expect(container.querySelector('[data-testid="focused-feature-frame"]')).toBeNull();
    expect(consumeQueuedWorkspaceFeatureOpen()).toBeNull();
  });

  it("preserves a full widget layout and explains when there is no room", () => {
    const fullLayout = Array.from({ length: 9 }, (_, index) =>
      index % 2 === 0 ? "/pablo" : "/business",
    );
    window.localStorage.setItem(
      "salaryman-workspace-slots:workspace-test-user",
      JSON.stringify({ version: 2, slots: fullLayout }),
    );
    queueWorkspaceFeatureOpen("/hummingbird");

    act(() => root.render(<WorkspaceHome />));

    expect(container.querySelector('[data-testid="focused-feature-frame"]')).toBeNull();
    expect(container.querySelector('[data-testid="workspace-assignment-notice"]')?.textContent)
      .toContain("Remove a widget");
    const saved = JSON.parse(
      window.localStorage.getItem("salaryman-workspace-slots:workspace-test-user")!,
    );
    expect(saved.slots).toEqual(fullLayout);
    expect(consumeQueuedWorkspaceFeatureOpen()).toBeNull();
  });

  it("keeps a queued menu choice until account loading finishes", () => {
    state.isLoading = true;
    queueWorkspaceFeatureOpen("/hummingbird");

    act(() => root.render(<WorkspaceHome />));
    expect(container.querySelector('[data-testid="focused-feature-frame"]')).toBeNull();
    expect(consumeQueuedWorkspaceFeatureOpen()).toBe("/hummingbird");

    queueWorkspaceFeatureOpen("/hummingbird");
    state.isLoading = false;
    act(() => root.render(<WorkspaceHome />));

    expect(container.querySelector<HTMLIFrameElement>('[data-testid="widget-frame-5"]')?.getAttribute("src"))
      .toContain("hummingbird");
  });

  it("shows the HTTP status when account workspace sync fails", async () => {
    state.isAuthenticated = true;
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ error: "Workspace unavailable" }), {
          status: 500,
          headers: { "Content-Type": "application/json" },
        }),
      ),
    );

    await act(async () => {
      root.render(<WorkspaceHome />);
    });

    expect(container.querySelector(".workspace-sync-status")?.textContent)
      .toContain("HTTP 500");
  });

  it("shows the PABLO-channel unread count on its workspace tile", async () => {
    state.isAuthenticated = true;
    window.localStorage.setItem(
      "salaryman-workspace-slots:workspace-test-user",
      JSON.stringify({ version: 2, slots: ["/pablo"] }),
    );
    vi.stubGlobal(
      "fetch",
      vi.fn((input: RequestInfo | URL) => {
        const path = String(input);
        const payload = path.includes("/api/chat/channels")
          ? { pabloChannelId: 42, unreadCounts: { "42": 17 } }
          : { layout: { version: 2, slots: ["/pablo"] } };
        return Promise.resolve(new Response(JSON.stringify(payload), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }));
      }),
    );

    await act(async () => {
      root.render(<WorkspaceHome />);
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    expect(container.querySelector('[data-testid="workspace-pablo-unread-1"]')?.textContent)
      .toBe("17");
  });

  it("places a dragged subfeature into the dropped widget", () => {
    act(() => root.render(<WorkspaceHome />));
    const values = new Map<string, string>();
    const dataTransfer = {
      effectAllowed: "",
      setData: (type: string, value: string) => values.set(type, value),
      getData: (type: string) => values.get(type) ?? "",
    };
    dataTransfer.setData("application/x-salaryman-feature-path", "/creative/scene");

    const drop = new Event("drop", { bubbles: true });
    Object.defineProperty(drop, "dataTransfer", { value: dataTransfer });
    act(() => container.querySelector('[data-testid="workspace-slot-2"]')!.dispatchEvent(drop));

    const frame = container.querySelector<HTMLIFrameElement>('[data-testid="widget-frame-2"]');
    expect(new URL(frame!.getAttribute("src")!, window.location.origin).pathname)
      .toBe("/creative/scene");
  });

  it("reorders widgets when a widget is dragged onto another slot", () => {
    act(() => root.render(<WorkspaceHome />));
    const dragStart = new Event("dragstart", { bubbles: true });
    const values = new Map<string, string>();
    const dataTransfer = {
      effectAllowed: "",
      setData: (type: string, value: string) => values.set(type, value),
      getData: (type: string) => values.get(type) ?? "",
    };
    Object.defineProperty(dragStart, "dataTransfer", { value: dataTransfer });
    act(() => container.querySelector('[data-testid="drag-slot-1"]')!.dispatchEvent(dragStart));

    const drop = new Event("drop", { bubbles: true });
    Object.defineProperty(drop, "dataTransfer", { value: dataTransfer });
    act(() => container.querySelector('[data-testid="workspace-slot-2"]')!.dispatchEvent(drop));

    const first = container.querySelector<HTMLIFrameElement>('[data-testid="widget-frame-1"]')!;
    const second = container.querySelector<HTMLIFrameElement>('[data-testid="widget-frame-2"]')!;
    expect(new URL(first.getAttribute("src")!, window.location.origin).pathname).toBe("/phone");
    expect(new URL(second.getAttribute("src")!, window.location.origin).pathname).toBe("/pablo");
  });
});

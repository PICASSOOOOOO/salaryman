export const WORKSPACE_FEATURE_ASSIGN_EVENT = "salaryman:workspace-feature-assign";
export const WORKSPACE_FEATURE_OPEN_EVENT = "salaryman:workspace-feature-open";
export const WORKSPACE_START_WORK_MENU_OPEN_EVENT = "salaryman:start-work-menu-open";

let pendingWorkspaceFeaturePath: string | null = null;

export function requestStartWorkMenuOpen(
  targetSlot: number | null = null,
  groupId: string | null = null,
): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(
    new CustomEvent<{ targetSlot: number | null; groupId: string | null }>(
      WORKSPACE_START_WORK_MENU_OPEN_EVENT,
      { detail: { targetSlot, groupId } },
    ),
  );
}

export function requestWorkspaceFeatureAssignment(path: string, targetSlot: number | null = null): void {
  if (typeof window === "undefined" || path === "/workspace") return;
  window.dispatchEvent(
    new CustomEvent<{ path: string; targetSlot: number | null }>(
      WORKSPACE_FEATURE_ASSIGN_EVENT,
      { detail: { path, targetSlot } },
    ),
  );
}

export function requestWorkspaceFeatureOpen(path: string): void {
  if (typeof window === "undefined" || path === "/workspace") return;
  window.dispatchEvent(
    new CustomEvent<{ path: string }>(WORKSPACE_FEATURE_OPEN_EVENT, { detail: { path } }),
  );
}

export function queueWorkspaceFeatureOpen(path: string): void {
  if (path && path !== "/workspace") pendingWorkspaceFeaturePath = path;
}

export function consumeQueuedWorkspaceFeatureOpen(): string | null {
  const path = pendingWorkspaceFeaturePath;
  pendingWorkspaceFeaturePath = null;
  return path;
}

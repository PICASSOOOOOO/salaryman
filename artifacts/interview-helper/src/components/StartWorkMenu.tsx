import { SALARYMAN_SIM_ENABLED } from "@/salaryman-sim/release";
import {
  ArrowLeft,
  ArrowUpRight,
  ChevronDown,
  LogIn,
  LogOut,
  Menu,
  Settings as SettingsIcon,
  Bug,
  X,
} from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState, type MouseEvent } from "react";
import { createPortal } from "react-dom";
import { Link, useLocation } from "wouter";
import { useAuth } from "@/hooks/use-auth";
import { useAlpha } from "@/hooks/use-alpha";
import {
  queueWorkspaceFeatureOpen,
  requestWorkspaceFeatureAssignment,
  WORKSPACE_START_WORK_MENU_OPEN_EVENT,
} from "@/lib/workspace-events";
import { isGameReleaseLocked } from "@/lib/game-release";
import {
  WORKSPACE_MENU_OFFICE,
  WORKSPACE_MENU_OS,
  WORKSPACE_MENU_SECTIONS,
  type WorkspaceMenuEntry,
} from "@/lib/navigation-menu";
import { WORKSPACE_WIDGET_GROUPS, type WorkspaceWidgetGroup } from "@/lib/workspace-widget-catalog";
import { NotificationBell } from "./NotificationBell";
import { FeedbackModal } from "./FeedbackModal";
import "./AppHeader.css";

type SelectDestination = (href: string) => (event: MouseEvent<HTMLAnchorElement>) => void;

function WorkspaceMenuEntryLink({
  entry,
  onSelect,
  className = "workspace-menu-link",
}: {
  entry: WorkspaceMenuEntry;
  onSelect: SelectDestination;
  className?: string;
}) {
  const Icon = entry.icon;
  return (
    <a
      href={entry.path}
      className={className}
      onClick={onSelect(entry.path)}
      data-testid={entry.id === "workspace" ? "workspace-menu-office" : `workspace-menu-link-${entry.id}`}
    >
      <Icon aria-hidden="true" />
      <span className="workspace-menu-destination-copy">
        <strong>{entry.label}</strong>
        {entry.hint && <small>{entry.hint}</small>}
      </span>
      <ArrowUpRight aria-hidden="true" />
    </a>
  );
}

export function StartWorkMenu({ previewMode = false }: { previewMode?: boolean }) {
  const [location, navigate] = useLocation();
  const { isAuthenticated, logout } = useAuth();
  const [bugReportOpen, setBugReportOpen] = useState(false);
  const { isAdmin, isApprovedDev, isApprovedTester } = useAlpha();
  const env = (import.meta as any).env ?? {};
  const osIsLocked = isGameReleaseLocked({
    production: Boolean(env.PROD),
    releaseChannel: env.VITE_GAME_RELEASE_CHANNEL,
    trailerReady: env.VITE_GAME_TRAILER_READY,
  });
  const [open, setOpen] = useState(false);
  const [targetSlot, setTargetSlot] = useState<number | null>(null);
  const [targetGroupId, setTargetGroupId] = useState<string | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLElement>(null);
  const menuId = `start-work-menu-${useId().replace(/:/g, "")}`;
  const canAccessAdmin = isAdmin || isApprovedDev;
  const canAccessModerator = canAccessAdmin || isApprovedTester;
  const visibleWidgetGroups = useMemo(
    () => WORKSPACE_WIDGET_GROUPS
      .map((group) => ({
        ...group,
        features: group.features.filter((feature) =>
          !feature.restrictedTo
          || (feature.restrictedTo === "admin" && canAccessAdmin)
          || (feature.restrictedTo === "moderator" && canAccessModerator),
        ),
      }))
      .filter((group) => group.features.length > 0),
    [canAccessAdmin, canAccessModerator],
  );
  const selectedWidgetGroup = visibleWidgetGroups.find((group) => group.id === targetGroupId) ?? null;
  const mainMenuEntries = useMemo(
    () => WORKSPACE_MENU_SECTIONS.flatMap((section) =>
      section.entries.map((entry) => ({ ...entry, hint: entry.hint ?? section.label })),
    ),
    [],
  );
  const menuEntries: WorkspaceMenuEntry[] = selectedWidgetGroup
    ? selectedWidgetGroup.features.map((feature) => ({
        id: feature.id,
        path: feature.path,
        label: feature.label,
        hint: feature.hint,
        icon: feature.icon,
      }))
    : [
        WORKSPACE_MENU_OFFICE,
        ...mainMenuEntries,
        ...(SALARYMAN_SIM_ENABLED ? [WORKSPACE_MENU_OS] : []),
      ];

  const focusReturnTarget = () => {
    if (targetSlot !== null) {
      const index = targetSlot + 1;
      const target = document.querySelector<HTMLButtonElement>(
        `[data-testid="change-feature-${index}"], [data-testid="add-feature-${index}"]`,
      );
      target?.focus();
      return;
    }
    triggerRef.current?.focus();
  };

  const closeMenu = () => {
    setOpen(false);
    setTargetSlot(null);
    setTargetGroupId(null);
    focusReturnTarget();
  };

  useEffect(() => {
    if (!open) return;
    closeButtonRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        closeMenu();
        return;
      }
      if (event.key !== "Tab") return;
      const focusable = panelRef.current?.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])',
      );
      if (!focusable?.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, targetSlot]);

  useEffect(() => {
    const onOpenRequest = (event: Event) => {
      const detail = (event as CustomEvent<{ targetSlot?: unknown; groupId?: unknown }>).detail;
      const slot = detail?.targetSlot;
      const groupId = detail?.groupId;
      setTargetSlot(typeof slot === "number" && Number.isInteger(slot) && slot >= 0 ? slot : null);
      setTargetGroupId(typeof groupId === "string" ? groupId : null);
      setOpen(true);
    };
    window.addEventListener(WORKSPACE_START_WORK_MENU_OPEN_EVENT, onOpenRequest);
    return () => window.removeEventListener(WORKSPACE_START_WORK_MENU_OPEN_EVENT, onOpenRequest);
  }, []);

  useEffect(() => {
    setOpen(false);
    setTargetSlot(null);
    setTargetGroupId(null);
  }, [location]);

  const selectDestination = (href: string) => (event: MouseEvent<HTMLAnchorElement>) => {
    const modifiedClick = event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0;
    if (modifiedClick) {
      setOpen(false);
      return;
    }
    event.preventDefault();
    if (previewMode) {
      setOpen(false);
      return;
    }
    const currentPath = location.split("?")[0];
    if (!isAuthenticated) {
      // THE OFFICE grid is saved per account; signed out, open the feature's own route.
      // Free routes open, paid routes show the paid pop-up (see app-route-access).
      navigate(href);
    } else if (href === "/workspace" || href === "/desktop") {
      navigate(href);
    } else if (currentPath === "/workspace") {
      requestWorkspaceFeatureAssignment(href, targetSlot);
    } else {
      queueWorkspaceFeatureOpen(href);
      navigate("/workspace");
    }
    setOpen(false);
    setTargetSlot(null);
    setTargetGroupId(null);
  };

  // Phones, signed in, on THE OFFICE: the button is THE OFFICE and shows every widget at once.
  const isPhone = typeof window !== "undefined" && window.matchMedia("(max-width: 767px)").matches;
  const officeOverviewMode = isPhone && isAuthenticated && location.split("?")[0] === "/workspace";

  const openMainMenu = () => {
    if (officeOverviewMode) {
      window.dispatchEvent(new Event("workspace:toggle-overview"));
      return;
    }
    if (open) {
      closeMenu();
      return;
    }
    setTargetSlot(null);
    setTargetGroupId(null);
    setOpen(true);
  };

  return (
    <div className="start-work-control" data-testid="start-work-control">
      {/* The menu is navigation: always shown, signed in or not. */}
      <>
          <button
            ref={triggerRef}
            type="button"
            className={`start-work-button${open ? " is-open" : ""}`}
            onClick={openMainMenu}
            aria-label={officeOverviewMode ? "Show all widgets in THE OFFICE" : isAuthenticated ? "Open THE OFFICE menu" : "Open Start Work menu"}
            aria-haspopup={officeOverviewMode ? undefined : "dialog"}
            aria-expanded={open}
            aria-controls={menuId}
            title="Open Start Work menu"
            data-testid="start-work-menu-trigger"
          >
            <Menu aria-hidden="true" />
            <span>{isAuthenticated ? "THE OFFICE" : "START WORK"}</span>
            <ChevronDown aria-hidden="true" />
          </button>
          {isAuthenticated && (
            <NotificationBell
              buttonClassName="relative inline-flex h-9 min-w-9 items-center justify-center gap-1 rounded border border-black/15 bg-white px-1.5 text-black transition-colors hover:bg-black/5"
              iconClassName="h-4 w-4"
            />
          )}
          {isAuthenticated && (
            <>
              <button
                type="button"
                className="start-work-button start-work-button--icon"
                aria-label="Fiat balance and payments"
                title="Fiat balance and payments"
                data-testid="header-fiat-button"
                onClick={() => navigate("/wallet")}
              >
                <span aria-hidden="true" className="start-work-fiat-mark">ƒ</span>
              </button>
              <button
                type="button"
                className="start-work-button start-work-button--icon"
                aria-label="Settings"
                title="Settings"
                data-testid="header-settings-button"
                onClick={() => navigate("/settings")}
              >
                <SettingsIcon aria-hidden="true" />
              </button>
              <button
                type="button"
                className="start-work-button start-work-button--icon"
                aria-label="Report a bug"
                title="Report a bug"
                data-testid="header-bug-report-button"
                onClick={() => setBugReportOpen(true)}
              >
                <Bug aria-hidden="true" />
              </button>
              {bugReportOpen && <FeedbackModal onClose={() => setBugReportOpen(false)} />}
            </>
          )}
          {open && createPortal(
            <div className="workspace-menu-layer" data-testid="workspace-navigation-menu-layer">
              <button
                type="button"
                className="workspace-menu-scrim"
                aria-label="Close Start Work menu"
                onClick={closeMenu}
              />
              <section
                id={menuId}
                ref={panelRef}
                className="workspace-navigation-menu"
                role="dialog"
                aria-modal="true"
                aria-labelledby={`${menuId}-title`}
                data-testid="workspace-navigation-menu"
              >
                <header className="workspace-menu-header">
                  {selectedWidgetGroup && (
                    <button
                      type="button"
                      className="workspace-menu-back"
                      aria-label="Back to Start Work features"
                      onClick={() => setTargetGroupId(null)}
                    >
                      <ArrowLeft aria-hidden="true" />
                    </button>
                  )}
                  <div>
                    <p className="workspace-menu-eyebrow">
                      {selectedWidgetGroup ? `WIDGET ${String((targetSlot ?? 0) + 1).padStart(2, "0")}` : "SALARYMAN WORKSPACE"}
                    </p>
                    <h2 id={`${menuId}-title`}>
                      {selectedWidgetGroup ? selectedWidgetGroup.label : "START WORK"}
                    </h2>
                  </div>
                  <button
                    ref={closeButtonRef}
                    type="button"
                    className="workspace-menu-close"
                    aria-label="Close Start Work menu"
                    onClick={() => {
                      closeMenu();
                    }}
                    data-testid="close-start-work-menu"
                  >
                    <X aria-hidden="true" />
                  </button>
                </header>
                <nav
                  className={`workspace-menu-destinations${selectedWidgetGroup ? " is-widget-submenu" : ""}`}
                  aria-label={selectedWidgetGroup ? `${selectedWidgetGroup.label} widget features` : "SALARYMAN features"}
                  data-testid={selectedWidgetGroup ? `workspace-menu-widget-submenu-${selectedWidgetGroup.id}` : "workspace-menu-destinations"}
                >
                  {menuEntries.map((entry) => (
                    <WorkspaceMenuEntryLink
                      key={`${entry.id}-${entry.path}`}
                      entry={entry}
                      onSelect={selectDestination}
                      className={
                        entry.path === WORKSPACE_MENU_OFFICE.path
                          ? "workspace-menu-link workspace-menu-link--office"
                          : entry.path === WORKSPACE_MENU_OS.path
                            ? "workspace-menu-link workspace-menu-link--os"
                            : "workspace-menu-link"
                      }
                    />
                  ))}
                </nav>
              </section>
            </div>,
            document.body,
          )}
      </>
      {isAuthenticated && (
        <button
          type="button"
          className="start-work-login home-logout-link"
          aria-label="Log out of your SALARYMAN account"
          data-testid="button-header-logout"
          onClick={() => logout()}
        >
          <LogOut aria-hidden="true" />
          <span>LOG OUT</span>
        </button>
      )}
      {!isAuthenticated && (
        <Link
          href="/sign-in?returnTo=%2F"
          className="start-work-login home-login-link"
          aria-label="Log in to your SALARYMAN account"
        >
          <LogIn aria-hidden="true" />
          <span>LOG IN</span>
        </Link>
      )}
    </div>
  );
}
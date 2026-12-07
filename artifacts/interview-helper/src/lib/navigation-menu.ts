import {
  Bot,
  FileText,
  Store,
} from "lucide-react";
import HummingbirdIcon from "@/components/HummingbirdIcon";
import {
  MORE_NAV_ITEMS,
  PRIMARY_NAV_ITEMS,
} from "./app-navigation";
import { getBoomerAppLabel } from "./vocabulary";
import { MODULES } from "./modules";

export type WorkspaceMenuEntry = {
  id: string;
  path: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  hint?: string;
  staffOnly?: boolean;
  children?: WorkspaceMenuEntry[];
};

export type WorkspaceMenuSection = {
  id: string;
  label: string;
  priority: number;
  entries: WorkspaceMenuEntry[];
};

export function countWorkspaceMenuDestinations(entries: WorkspaceMenuEntry[]): number {
  return entries.reduce(
    (count, entry) => count + 1 + countWorkspaceMenuDestinations(entry.children ?? []),
    0,
  );
}

export function orderWorkspaceMenuSections(
  sections: WorkspaceMenuSection[],
): WorkspaceMenuSection[] {
  return sections
    .map((section, index) => ({
      section,
      index,
      destinationCount: countWorkspaceMenuDestinations(section.entries),
    }))
    .sort((a, b) =>
      b.section.priority - a.section.priority ||
      b.destinationCount - a.destinationCount ||
      a.index - b.index,
    )
    .map(({ section }) => section);
}

export function filterWorkspaceMenuEntry(
  entry: WorkspaceMenuEntry,
  query: string,
  canAccessStaff: boolean,
): WorkspaceMenuEntry | null {
  if (entry.staffOnly && !canAccessStaff) return null;

  const matches = !query
    || `${entry.label} ${entry.path} ${entry.hint ?? ""}`.toLowerCase().includes(query);
  const childQuery = matches ? "" : query;
  const children = entry.children
    ?.map((child) => filterWorkspaceMenuEntry(child, childQuery, canAccessStaff))
    .filter((child): child is WorkspaceMenuEntry => child !== null);

  if (!matches && !children?.length) return null;
  return { ...entry, children };
}

const allAppItems = [...PRIMARY_NAV_ITEMS, ...MORE_NAV_ITEMS];

function appEntry(id: string, additions: Partial<WorkspaceMenuEntry> = {}): WorkspaceMenuEntry {
  const item = allAppItems.find((candidate) => candidate.id === id);
  if (!item) throw new Error(`Unknown app navigation item: ${id}`);
  return {
    id: item.id,
    path: item.path,
    label: getBoomerAppLabel(item.id, item.boomerLabel ?? item.label),
    icon: item.icon,
    ...(item.staffOnly ? { staffOnly: true } : {}),
    ...additions,
  };
}

function historicSubEntry(sub: {
  id: string;
  path: string;
  boomerLabel?: string;
  codename?: string;
  icon: React.ComponentType<{ className?: string }>;
}): WorkspaceMenuEntry {
  return {
    id: sub.id,
    path: sub.path,
    label: sub.id === "lab" ? "1999" : sub.boomerLabel || sub.codename || sub.id,
    icon: sub.icon as WorkspaceMenuEntry["icon"],
  };
}

const creativeModule = MODULES.find((module) => module.id === "creative");
if (!creativeModule) {
  throw new Error("The creative workspace menu module is missing");
}

export const WORKSPACE_MENU_FEATURED = {
  ...appEntry("pablo"),
  hint: "CONVERSATIONAL ASSISTANT",
};

export const WORKSPACE_MENU_OFFICE = appEntry("workspace", {
  label: "THE OFFICE",
  hint: "WORKSPACE",
});

function entryFromModule(
  module: { subs: Array<Parameters<typeof historicSubEntry>[0]> },
  id: string,
  overrides: Partial<WorkspaceMenuEntry> = {},
): WorkspaceMenuEntry {
  const sub = module.subs.find((candidate) => candidate.id === id);
  if (!sub) throw new Error(`Missing navigation destination: ${id}`);
  return { ...historicSubEntry(sub), ...overrides };
}

const hemingway = entryFromModule(creativeModule, "writer", { hint: "CREATIVE · WRITING" });
const creative1999 = entryFromModule(creativeModule, "lab", {
  label: "1999",
  hint: "CREATIVE · AUDIO",
});
const hummingbird = {
  id: "hummingbird",
  path: "/hummingbird",
  label: "HUMMINGBIRD",
  icon: HummingbirdIcon,
  hint: "MUSIC PLAYER",
} satisfies WorkspaceMenuEntry;

export const WORKSPACE_MENU_SECTIONS: WorkspaceMenuSection[] = orderWorkspaceMenuSections([
  {
    id: "pablo",
    label: "PABLO",
    priority: 200,
    entries: [
      { ...WORKSPACE_MENU_FEATURED, hint: "NEBULA CHAT" },
      {
        id: "pablo-prime",
        path: "/business/autopilot",
        label: "PABLO PRIME",
        icon: Bot,
        hint: "PASSIVE AUTOMATION",
      },
    ],
  },
  {
    id: "call-home",
    label: "CALLL HOME",
    priority: 180,
    entries: [
      appEntry("phone", { label: "CALLL HOME", hint: "CALLING & DIALER" }),
      appEntry("crm", { label: "CRM", hint: "CALLL HOME · CONTACTS" }),
    ],
  },
  {
    id: "business",
    label: "BUSINESS",
    priority: 0,
    entries: [appEntry("business", { hint: "OPERATIONS" })],
  },
  {
    id: "creative",
    label: "CREATIVE",
    priority: 0,
    entries: [
      appEntry("creative", { path: "/creative/video", label: "PISE", hint: "VIDEO STUDIO" }),
      hemingway,
      creative1999,
      hummingbird,
    ],
  },
  {
    id: "office",
    label: "OFFICE",
    priority: 0,
    entries: [
      appEntry("org", { label: "ORGANIZATION", hint: "OFFICE" }),
      appEntry("comms", { label: "COMMS", hint: "OFFICE · MESSAGING" }),
    ],
  },
  {
    id: "creative",
    label: "MAKE & BUILD",
    priority: 0,
    entries: [
      appEntry("creative", { path: "/creative/design", label: "PISE", hint: "DESIGN WORKSPACE" }),
      hemingway,
      creative1999,
      hummingbird,
    ],
  },
  {
    id: "marketing",
    label: "REACH & GROW",
    priority: 0,
    entries: [appEntry("marketing", { path: "/marketing/command", hint: "SOCIAL & CAMPAIGNS" })],
  },
  {
    id: "settings",
    label: "SETTINGS",
    priority: 0,
    entries: [
      appEntry("settings", { hint: "ACCOUNT & PREFERENCES" }),
      {
        id: "platform-api",
        path: "/platform",
        label: "DEVELOPER SETTINGS",
        icon: FileText,
        hint: "API KEYS · WEBHOOKS · ENDPOINTS",
      },
    ],
  },
  {
    id: "marketing",
    label: "MARKETING",
    priority: 0,
    entries: [appEntry("marketing", { path: "/marketing/command", hint: "CAMPAIGNS & SOCIAL" })],
  },
  {
    id: "pledge-store",
    label: "PLEDGE STORE",
    priority: 0,
    entries: [{
      id: "pledge-store",
      path: "/pledge",
      label: "PLEDGE STORE",
      icon: Store,
      hint: "OFFICIAL STORE",
    }],
  },
]);

export const WORKSPACE_MENU_OS = appEntry("office", { hint: "DOWNLOAD THE GAME" });

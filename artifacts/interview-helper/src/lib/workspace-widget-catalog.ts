import { Building2, Calculator, FileText, MessageSquare, Network, Settings, User, ShieldCheck, Eye, Bot, Newspaper } from "lucide-react";
import { isTestBuild } from "./game-release";
import { SALARYMAN_SIM_ENABLED } from "../salaryman-sim/release";
import {
  ADMIN_SUBS,
  MODULES,
  PROFILE_MODULES,
  SETTINGS_MODULES,
  type Module,
  type SubItem,
} from "./modules";
import { isGameOnlyBrowserPath } from "./game-release";

export type WorkspaceWidgetFeature = {
  id: string;
  path: string;
  label: string;
  icon: Module["icon"];
  restrictedTo?: "admin" | "moderator";
  /** One line under the label that says what it is. Only set where the label alone isn't clear. */
  hint?: string;
};

export type WorkspaceWidgetGroup = {
  id: string;
  label: string;
  features: WorkspaceWidgetFeature[];
  icon?: Module["icon"];
};

function getModule(id: string): Module {
  const found = MODULES.find((item) => item.id === id);
  if (!found) throw new Error(`Missing workspace feature module: ${id}`);
  return found;
}

function moduleFeature(id: string, label: string, path?: string): WorkspaceWidgetFeature {
  const item = getModule(id);
  return {
    id: `${id}-main`,
    path: path ?? item.defaultPath,
    label,
    icon: item.icon,
  };
}

function moduleSubfeatures(
  moduleId: string,
  excludedIds: string[] = [],
  labelOverrides: Record<string, string> = {},
): WorkspaceWidgetFeature[] {
  return getModule(moduleId).subs
    .filter((item) => !excludedIds.includes(item.id))
    .map((item) => subfeature(moduleId, item, labelOverrides[item.id]));
}

function subfeature(
  moduleId: string,
  item: SubItem,
  label = item.id === "lab" ? "1999" : item.boomerLabel || item.label,
  restrictedTo?: "admin" | "moderator",
): WorkspaceWidgetFeature {
  return {
    id: `${moduleId}-${item.id}`,
    path: item.path,
    label,
    icon: item.icon,
    ...(restrictedTo ? { restrictedTo } : {}),
  };
}

function standalone(
  id: string,
  path: string,
  label: string,
  icon: Module["icon"],
  restrictedTo?: "admin" | "moderator",
): WorkspaceWidgetFeature {
  return { id, path, label, icon, ...(restrictedTo ? { restrictedTo } : {}) };
}

const rawGroups: WorkspaceWidgetGroup[] = [
  {
    id: "pablo",
    label: "PABLO AI",
    features: [
      moduleFeature("pablo", "PABLO AI"),
      ...moduleSubfeatures("pablo"),
    ],
  },
  {
    id: "pablo-deck",
    label: "PABLO DECK",
    features: [{ ...moduleFeature("pablo-deck", "PABLO DECK"), hint: "AI MODEL WORKSTATION" }],
  },
  {
    id: "phone",
    label: "CALLL HOME",
    features: [
      moduleFeature("phone", "CALLL HOME"),
      ...moduleSubfeatures("phone", ["secretary"]),
      standalone("phone-call-handling", "/phone/secretary", "CALL HANDLING", getModule("phone").icon),
    ],
  },
  {
    id: "pablo-prime",
    label: "PABLO PRIME",
    features: [
      moduleFeature("bots", "PABLO PRIME"),
      ...[
        ["workflows", "WORKFLOWS"],
        ["agents", "AI AGENTS"],
        ["ads", "AD BOTS"],
        ["secretary", "AI SECRETARY"],
      ].map(([capability, label]) => standalone(
        `pablo-prime-${capability}`,
        `/business/autopilot?cap=${capability}`,
        label,
        Bot,
      )),
    ],
  },
  ...(isTestBuild() ? [{
    id: "classifieds",
    label: "CLASSIFIEDS",
    features: [standalone("classifieds", "/classifieds", "CLASSIFIEDS", Newspaper)],
  }] : []),
  {
    id: "business",
    label: "JIRASSIC",
    features: [
      moduleFeature("business", "JIRASSIC"),
      standalone("workspace-calculator", "/workspace/calculator", "CALCULATOR", Calculator),
      ...moduleSubfeatures("business", [
        "office",
        "org",
        "documents",
        "deals",
      ]),
      ...[
        ["business-website", "/business/website", "WEBSITE"],
        ...(isTestBuild() ? [] : [["business-services", "/business/services", "SERVICES"]]),
        ["business-partnerships", "/business/partnerships", "PARTNERSHIPS"],
        ["business-contracts", "/business/contracts", "CONTRACTS"],
        ["business-gusto", "/business/gusto", "GUSTO PAYROLL"],
        ["business-floor-plans", "/business/floor-plans", "FLOOR PLANS"],
        ["business-insurance", "/insurance", "INSURANCE"],
        ["business-my-apps", "/my-apps", "MY APPS"],
      ].map(([id, path, label]) => standalone(id, path, label, getModule("business").icon)),
    ],
  },
  {
    id: "crm",
    label: "SNAILFORCE",
    features: [
      moduleFeature("crm", "SNAILFORCE"),
      ...moduleSubfeatures("crm"),
    ],
  },
  {
    id: "creative",
    label: "PISE",
    features: [
      ...(isTestBuild() ? [moduleFeature("creative", "PISE", "/creative/video")] : []),
      ...moduleSubfeatures("creative", ["writer", "classroom", "media", "lab", "stems"]),
      ...[
        ["creative-scene", "/creative/scene", "SCENE COMPOSER"],
        ["creative-terrence", "/creative/terrence-studio", "TERRENCE STUDIO"],
        ["creative-media-center", "/tools/media-center", "MEDIA CENTER"],
      ].map(([id, path, label]) => standalone(id, path, label, getModule("creative").icon)),
    ],
  },
  {
    id: "audio",
    label: "1999",
    features: [
      moduleFeature("creative", "1999", "/1999"),
      standalone("audio-stems", "/1999/stems", "STEM PLAYER", getModule("creative").icon),
      standalone("audio-hummingbird", "/hummingbird", "HUMMINGBIRD", getModule("creative").icon),
    ],
  },
  {
    id: "hemingway",
    label: "HEMINGWAY",
    features: [
      { ...moduleFeature("creative", "HEMINGWAY", "/creative/writer"), hint: "WORD PROCESSOR" },
      standalone("workspace-notes", "/workspace/notepad", "NOTES", FileText),
      standalone("workspace-documents", "/business/documents", "DOCUMENTS", FileText),
    ],
  },
  {
    id: "terminal",
    label: "TERMINAL",
    features: [
      moduleFeature("console", "SOLVER"),
      ...moduleSubfeatures("console", ["vault"]),
    ],
  },
  {
    id: "marketing",
    label: "SPAM SPOT",
    features: [
      moduleFeature("marketing", "SPAM SPOT", "/marketing"),
      standalone("marketing-command", "/marketing/command", "COMMAND CENTER", getModule("marketing").icon),
      ...moduleSubfeatures("marketing"),
    ],
  },
  {
    id: "office",
    label: "OFFICE",
    features: [
      standalone("organization", "/organizations", "ORGANIZATION", Network),
      standalone("office-comms", "/comms", "STATIC", MessageSquare),
      standalone("office-meetings", "/creative/classroom", "START A MEETING", MessageSquare),
      // The SALARYMAN sim widget: registered only where the sim is enabled.
      ...(SALARYMAN_SIM_ENABLED ? [standalone("salaryman-sim", "/salaryman", "SALARYMAN", Building2)] : []),
    ],
  },
  {
    id: "settings",
    label: "SETTINGS",
    icon: Settings,
    features: [
      standalone("settings", "/settings", "SETTINGS", Settings),
      standalone("data-vault", "/creative/media", "DATA VAULT", FileText),
      standalone("data-vault-knowledge", "/creative/media?tab=knowledge", "KNOWLEDGE", FileText),
      ...PROFILE_MODULES.map((item) => subfeature(
        "profile",
        item,
        item.boomerLabel,
        item.id === "profile-admin" ? "admin" : item.id === "profile-moderator" ? "moderator" : undefined,
      )),
      ...SETTINGS_MODULES
        .filter((item) => item.id !== "plat-overview")
        .map((item) => subfeature("settings", item)),
      ...ADMIN_SUBS
        .filter((item) => item.id !== "admin-users")
        .map((item) => subfeature("admin", item, item.boomerLabel, "admin")),
      standalone("settings-profile", "/profile", "PROFILE", User),
      standalone("settings-admin", "/profile/admin", "ADMIN", ShieldCheck, "admin"),
      standalone("settings-moderator", "/profile/moderator", "MODERATOR", Eye, "moderator"),
    ],
  },
];

const seenPaths = new Set<string>();

export const WORKSPACE_WIDGET_GROUPS: WorkspaceWidgetGroup[] = rawGroups.map((group) => ({
  ...group,
  features: group.features.filter((feature) => {
    if (isGameOnlyBrowserPath(feature.path)) return false;
    if (seenPaths.has(feature.path)) return false;
    seenPaths.add(feature.path);
    return true;
  }),
}));

export const WORKSPACE_STARTER_PATHS = [
  "/pablo",
  "/phone",
  "/business",
  "/business/autopilot",
];

export const LEGACY_WORKSPACE_STARTER_PATHS = [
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

export function isLegacyWorkspaceStarter(paths: Array<string | null>): boolean {
  return paths.length === LEGACY_WORKSPACE_STARTER_PATHS.length
    && LEGACY_WORKSPACE_STARTER_PATHS.every((path, index) => paths[index] === path);
}

import { Router, type IRouter, type Request, type Response } from "express";
import { db, alphaApplicationsTable } from "@workspace/db";
import { and, eq } from "drizzle-orm";
import { isPlatformAdminEmail, isPicassoOrgOwner } from "../lib/plan";
import { verifyDesktopRelease, type DesktopReleasePlatform } from "../lib/desktop-release-verification";

const router: IRouter = Router();
const DESKTOP_RELEASES = {
  windows: { archiveName: "salaryman-office-windows-x86_64.zip", label: "Windows" },
  macos: { archiveName: "salaryman-office-macos-arm64.zip", label: "macOS" },
  linux: { archiveName: "salaryman-office-linux-x86_64.tar.gz", label: "Linux" },
} as const;

type DesktopPlatform = keyof typeof DESKTOP_RELEASES;
const DESKTOP_PLATFORMS = Object.keys(DESKTOP_RELEASES) as DesktopPlatform[];

function parseDesktopPlatform(value: unknown): DesktopPlatform | null {
  switch (value) {
    case "windows": return "windows";
    case "macos": return "macos";
    case "linux": return "linux";
    default: return null;
  }
}

async function verifiedArchive(platform: DesktopPlatform): Promise<string | undefined> {
  return (await verifyDesktopRelease(platform)) ?? undefined;
}

async function availableDesktopPlatforms(): Promise<DesktopPlatform[]> {
  const available = await Promise.all(DESKTOP_PLATFORMS.map(async (platform) => (
    await verifiedArchive(platform) ? platform : null
  )));
  return available.filter((platform): platform is DesktopPlatform => platform !== null);
}

async function hasDesktopReleaseAccess(req: Request, res: Response): Promise<boolean> {
  if (!req.isAuthenticated()) {
    res.status(401).json({ error: "Login required" });
    return false;
  }

  const user = req.user!;
  if (isPlatformAdminEmail(user.email) || await isPicassoOrgOwner(user.id)) return true;

  const [moderator] = await db
    .select({ id: alphaApplicationsTable.id })
    .from(alphaApplicationsTable)
    .where(and(
      eq(alphaApplicationsTable.userId, user.id),
      eq(alphaApplicationsTable.role, "alpha_tester"),
      eq(alphaApplicationsTable.status, "approved"),
    ))
    .limit(1);

  if (moderator) return true;
  res.status(403).json({ error: "Admin or approved moderator access required" });
  return false;
}

router.get("/desktop/access", async (req, res) => {
  try {
    if (!(await hasDesktopReleaseAccess(req, res))) return;
    const availablePlatforms = await availableDesktopPlatforms();
    res.json({
      allowed: true,
      availablePlatforms,
    });
  } catch (error) {
    console.error("[desktop-download] access check failed", error);
    if (!res.headersSent) res.status(500).json({ error: "Could not verify desktop release access." });
  }
});

router.get("/desktop/download", async (req, res) => {
  const platform = parseDesktopPlatform(req.query.platform);
  if (!platform) {
    res.status(400).json({
      error: "Choose an operating-system-specific desktop package.",
      availablePlatforms: DESKTOP_PLATFORMS,
    });
    return;
  }

  try {
    if (!(await hasDesktopReleaseAccess(req, res))) return;
  } catch (error) {
    console.error("[desktop-download] authorization failed", error);
    if (!res.headersSent) res.status(500).json({ error: "Could not verify desktop release access." });
    return;
  }

  const release = DESKTOP_RELEASES[platform];
  const archivePath = await verifiedArchive(platform as DesktopReleasePlatform);
  if (!archivePath) {
    res.status(503).json({
      error: `The ${release.label} desktop release is awaiting build verification${platform === "macos" ? ", signing, and notarization" : ""}.`,
    });
    return;
  }

  res.download(archivePath, release.archiveName, (error) => {
    if (error && !res.headersSent) {
      res.status(500).json({ error: "The desktop release could not be downloaded." });
    }
  });
});

export default router;
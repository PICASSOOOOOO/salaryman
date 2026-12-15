import type { NextFunction, Request, Response } from "express";
import { and, desc, eq } from "drizzle-orm";
import { db, orgMembersTable, organizationsTable, worldBusinessesTable } from "@workspace/db";

type OnboardingMeta = {
  source?: unknown;
  contactPhone?: unknown;
};

function hasValidEmail(value: unknown): boolean {
  return typeof value === "string" && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

function hasValidPhone(value: unknown): boolean {
  return typeof value === "string" && value.replace(/\D/g, "").length >= 7;
}

export function isCompletedOnboardingRow(row: {
  businessType?: string | null;
  contactEmail?: string | null;
  meta?: unknown;
} | null | undefined): boolean {
  if (!row || !hasValidEmail(row.contactEmail)) return false;
  const meta = row.meta && typeof row.meta === "object"
    ? row.meta as OnboardingMeta
    : {};
  // Browser onboarding records carry the contact phone in meta so this
  // requirement does not require a schema migration for legacy game rows.
  return meta.source === "browser_onboarding" && hasValidPhone(meta.contactPhone);
}

async function getOwnOnboarding(userId: string) {
  const [row] = await db
    .select({
      id: worldBusinessesTable.id,
      businessType: worldBusinessesTable.businessType,
      contactEmail: worldBusinessesTable.contactEmail,
      meta: worldBusinessesTable.meta,
    })
    .from(worldBusinessesTable)
    .where(eq(worldBusinessesTable.userId, userId))
    .orderBy(desc(worldBusinessesTable.createdAt))
    .limit(1);
  return isCompletedOnboardingRow(row) ? row : null;
}

type OnboardingRow = NonNullable<Awaited<ReturnType<typeof getOwnOnboarding>>>;

// An active member of any org counts as onboarded: the org already exists, so a
// teammate must never be blocked from the dialer or CRM by a setup step that is
// not theirs. People with no org still go through their own onboarding.
export async function getCompletedOnboarding(userId: string) {
  const own = await getOwnOnboarding(userId);
  if (own) return own;
  const memberships = await db
    .select({ orgId: orgMembersTable.orgId, ownerUserId: organizationsTable.ownerUserId })
    .from(orgMembersTable)
    .innerJoin(organizationsTable, eq(organizationsTable.id, orgMembersTable.orgId))
    .where(and(eq(orgMembersTable.userId, userId), eq(orgMembersTable.status, "active")))
    .limit(5);
  if (!memberships.length) return null;
  for (const { ownerUserId } of memberships) {
    const inherited = await getOwnOnboarding(ownerUserId);
    if (inherited) return inherited;
  }
  return {
    id: `org-${memberships[0].orgId}`,
    businessType: null,
    contactEmail: null,
    meta: { source: "org_member" },
  } as unknown as OnboardingRow;
}

export async function requireOnboarding(req: Request, res: Response, next: NextFunction): Promise<void> {
  if (!req.isAuthenticated?.()) {
    res.status(401).json({ error: "Login required" });
    return;
  }
  const onboarding = await getCompletedOnboarding(String(req.user.id));
  if (!onboarding) {
    res.status(403).json({
      error: "Complete onboarding details before saving data or using this feature",
      onboardingRequired: true,
      onboarding: "/onboarding",
    });
    return;
  }
  next();
}

const ONBOARDING_MUTATION_EXEMPTIONS = new Set([
  "POST /orgs",
  "POST /world/register",
  "POST /world/employment/unemployment",
  "POST /chat/pablo/message",
  "POST /chat/pablo/command",
  // Workspace layout is an account-level UI preference, not business data.
  // Authenticated users need to save it before onboarding so The Office can
  // load and edit their widgets.
  "PUT /account/workspace",
]);

export function isOnboardingMutationExempt(method: string, path: string): boolean {
  return ONBOARDING_MUTATION_EXEMPTIONS.has(`${method.toUpperCase()} ${path}`);
}

/**
 * Authenticated mutations are data-management operations by default. Keep
 * onboarding registration itself open, while allowing read-only public/job
 * discovery routes before onboarding.
 */
export async function requireOnboardingForMutation(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  if (["GET", "HEAD", "OPTIONS"].includes(req.method)) {
    next();
    return;
  }
  if (!req.isAuthenticated?.() || isOnboardingMutationExempt(req.method, req.path)) {
    next();
    return;
  }
  await requireOnboarding(req, res, next);
}
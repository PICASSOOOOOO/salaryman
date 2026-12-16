/**
 * Registration reads the player's real organizations and titles from their account
 * (GET /api/orgs/me). The sim only reads them; THE OFFICE owns the data.
 */
export type Employment = { orgId: number; orgName: string; title: string };

const ROLE_TITLES: Record<string, string> = {
  owner: "Owner",
  admin: "Administrator",
  manager: "Manager",
  member: "Team Member",
  employee: "Team Member",
  viewer: "Guest",
};

function clean(value: unknown, max: number): string {
  return typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, max) : "";
}

/** Turn the /api/orgs/me payload into a short list of "org + title" choices. */
export function toEmployments(data: unknown): Employment[] {
  const out: Employment[] = [];
  const all = (data as { allOrgs?: unknown } | null)?.allOrgs;
  if (!Array.isArray(all)) return out;
  for (const entry of all) {
    const e = entry as { membership?: { title?: unknown; role?: unknown }; organization?: { id?: unknown; name?: unknown } | null };
    const orgId = Number(e?.organization?.id);
    const orgName = clean(e?.organization?.name, 40);
    if (!Number.isFinite(orgId) || !orgName) continue;
    const role = clean(e?.membership?.role, 20).toLowerCase();
    const title = clean(e?.membership?.title, 40) || ROLE_TITLES[role] || "Team Member";
    if (!out.some((x) => x.orgId === orgId)) out.push({ orgId, orgName, title });
  }
  return out;
}

export async function loadEmployments(fetcher: (path: string) => Promise<Response>): Promise<Employment[]> {
  try {
    const res = await fetcher("api/orgs/me");
    if (!res.ok) return [];
    return toEmployments(await res.json());
  } catch {
    return [];
  }
}

export function parseEmployment(raw: unknown): Employment | null {
  const e = raw as Partial<Employment> | null;
  const orgId = Number(e?.orgId);
  const orgName = clean(e?.orgName, 40);
  if (!e || !Number.isFinite(orgId) || !orgName) return null;
  return { orgId, orgName, title: clean(e.title, 40) || "Team Member" };
}

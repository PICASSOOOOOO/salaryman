/**
 * Account access the sim reads from the site: testers, moderators and admins each get ƒ1000 cash to play with
 * (once), and a CALLL HOME or PABLO PRIME plan (or being an admin, grandfathered in) makes payphone calls free.
 * Moderators are approved testers on the site. The sim only reads this; THE OFFICE owns the data.
 */
/** Testers, moderators and admins get this much cash to play with (raised from ƒ1000 by the user, Dec 16). */
export const STAFF_GRANT_FIAT = 285000; // +ƒ200,000 (user, Dec 18: "I need more money for a grant to test, give me 200k"), +ƒ50,000 (user, Dec 16), +ƒ25,000 (user, Dec 17: "another infusion of 25k"); earlier grants are topped up
export const PAYPHONE_CALL_FIAT = 5;
export type Access = { staff: boolean; plan: boolean; /** the PABLO PRIME automation package (admins grandfathered) */ prime?: boolean };

export function toAccess(alpha: unknown, orgs: unknown): Access {
  const a = (alpha ?? {}) as { isApprovedTester?: unknown; isApprovedDev?: unknown; isAdmin?: unknown };
  const admin = a.isAdmin === true;
  const staff = admin || a.isApprovedTester === true || a.isApprovedDev === true;
  const all = (orgs as { allOrgs?: unknown } | null)?.allOrgs;
  const paid = Array.isArray(all) && all.some((e) => {
    const p = (e as { organization?: { billingPlan?: unknown } | null })?.organization?.billingPlan;
    return p === "calll_home" || p === "pablo_prime";
  });
  const prime = Array.isArray(all) && all.some((e) => (e as { organization?: { billingPlan?: unknown } | null })?.organization?.billingPlan === "pablo_prime");
  return { staff, plan: paid || admin, prime: prime || admin };
}

export async function loadAccess(fetcher: (path: string) => Promise<Response>): Promise<Access> {
  const get = async (path: string) => { try { const r = await fetcher(path); return r.ok ? await r.json() : null; } catch { return null; } };
  const [alpha, orgs] = await Promise.all([get("api/alpha/me"), get("api/orgs/me")]);
  return toAccess(alpha, orgs);
}

const KEY = "salaryman.sim.staffGrant";
export const staffGrantTaken = (): boolean => { try { return localStorage.getItem(KEY) === "1"; } catch { return true; } };
export const markStaffGrant = (): void => { try { localStorage.setItem(KEY, "1"); } catch { /* ignore */ } };

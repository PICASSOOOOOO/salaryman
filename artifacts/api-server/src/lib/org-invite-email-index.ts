import { inArray, or, sql } from "drizzle-orm";
import { orgInvitesTable, orgMembersTable } from "@workspace/db";
import { createAppDataBlindIndexCandidates } from "@workspace/db/app-data-crypto";

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function emailIndexCandidates(email: string, context: string): string[] {
  const normalized = normalizeEmail(email);
  return normalized ? createAppDataBlindIndexCandidates(normalized, context) : [];
}

export function orgInviteEmailIndexCandidates(email: string): string[] {
  return emailIndexCandidates(email, "org_invites.invite_email.index");
}

export function orgMemberInviteEmailIndexCandidates(email: string): string[] {
  return emailIndexCandidates(email, "org_members.invite_email.index");
}

export function orgInviteEmailLookupCondition(email: string) {
  const normalized = normalizeEmail(email);
  if (!normalized) throw new Error("A valid email is required");
  return or(
    inArray(orgInvitesTable.inviteEmailIndex, orgInviteEmailIndexCandidates(normalized)),
    sql`lower(trim(${orgInvitesTable.inviteEmail})) = ${normalized}`,
  )!;
}

export function orgMemberInviteEmailLookupCondition(email: string) {
  const normalized = normalizeEmail(email);
  if (!normalized) throw new Error("A valid email is required");
  return or(
    inArray(orgMembersTable.inviteEmailIndex, orgMemberInviteEmailIndexCandidates(normalized)),
    sql`lower(trim(${orgMembersTable.inviteEmail})) = ${normalized}`,
  )!;
}

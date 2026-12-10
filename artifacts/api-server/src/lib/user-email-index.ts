import { inArray, or, sql } from "drizzle-orm";
import { accountIdentitiesTable, usersTable } from "@workspace/db";
import { createAppDataBlindIndexCandidates } from "@workspace/db/app-data-crypto";

const USER_EMAIL_INDEX_CONTEXT = "users.email.index";
const LINKED_EMAIL_INDEX_CONTEXT = "account_identities.provider_email.index";

export function normalizeUserEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function userEmailIndexCandidates(email: string): string[] {
  const normalized = normalizeUserEmail(email);
  return normalized ? createAppDataBlindIndexCandidates(normalized, USER_EMAIL_INDEX_CONTEXT) : [];
}

export function linkedEmailIndexCandidates(email: string): string[] {
  const normalized = normalizeUserEmail(email);
  return normalized ? createAppDataBlindIndexCandidates(normalized, LINKED_EMAIL_INDEX_CONTEXT) : [];
}

/**
 * Matches indexed encrypted emails and still-readable legacy plaintext emails.
 * Keep the plaintext branch until the separately approved historical backfill.
 */
export function userEmailLookupCondition(email: string) {
  return userEmailsLookupCondition([email]);
}

export function userEmailsLookupCondition(emails: readonly string[]) {
  const normalized = [...new Set(emails.map(normalizeUserEmail).filter(Boolean))];
  if (!normalized.length) throw new Error("At least one valid email is required");
  const indexes = normalized.flatMap(userEmailIndexCandidates);
  return or(
    inArray(usersTable.emailIndex, indexes),
    inArray(sql<string>`lower(trim(${usersTable.email}))`, normalized),
  );
}

export function linkedEmailLookupCondition(email: string) {
  const normalized = normalizeUserEmail(email);
  if (!normalized) throw new Error("A valid email is required");
  return or(
    inArray(accountIdentitiesTable.providerEmailIndex, linkedEmailIndexCandidates(normalized)),
    sql`lower(trim(${accountIdentitiesTable.providerEmail})) = ${normalized}`,
  );
}

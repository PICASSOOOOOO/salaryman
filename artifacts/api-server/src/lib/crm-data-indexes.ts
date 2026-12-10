import { createAppDataBlindIndexCandidates } from "@workspace/db/app-data-crypto";

type SensitiveLookupFields = {
  emailIndex?: string | null;
  phoneIndex?: string | null;
};

function normalizeEmail(value: unknown): string {
  return typeof value === "string" ? value.trim().toLowerCase() : "";
}

function normalizePhone(value: unknown): string {
  return typeof value === "string" ? value.replace(/\D/g, "") : "";
}

function contactIndexes(values: object): SensitiveLookupFields {
  const fields = values as Record<string, unknown>;
  return {
    ...("email" in fields
      ? { emailIndex: normalizeEmail(fields.email) || null }
      : {}),
    ...("phone" in fields
      ? { phoneIndex: normalizePhone(fields.phone) || null }
      : {}),
  };
}

export function withContactIndexes<T extends object>(values: T): T & SensitiveLookupFields {
  return { ...values, ...contactIndexes(values) };
}

export function withLeadIndexes<T extends object>(values: T): T & SensitiveLookupFields {
  return { ...values, ...contactIndexes(values) };
}

export function withActivityPhoneIndex<T extends object>(values: T): T & { phoneIndex?: string | null } {
  const fields = values as Record<string, unknown>;
  return {
    ...values,
    ...("phone" in fields
      ? { phoneIndex: normalizePhone(fields.phone) || null }
      : {}),
  };
}

export function normalizedPhoneLookup(value: unknown): string {
  return normalizePhone(value);
}

export function normalizedEmailLookup(value: unknown): string {
  return normalizeEmail(value);
}

export function contactPhoneIndexCandidates(value: unknown): string[] {
  const normalized = normalizePhone(value);
  return normalized ? createAppDataBlindIndexCandidates(normalized, "contacts.phone.index") : [];
}

export function contactEmailIndexCandidates(value: unknown): string[] {
  const normalized = normalizeEmail(value);
  return normalized ? createAppDataBlindIndexCandidates(normalized, "contacts.email.index") : [];
}

export function leadPhoneIndexCandidates(value: unknown): string[] {
  const normalized = normalizePhone(value);
  return normalized ? createAppDataBlindIndexCandidates(normalized, "lead_records.phone.index") : [];
}

export function leadEmailIndexCandidates(value: unknown): string[] {
  const normalized = normalizeEmail(value);
  return normalized ? createAppDataBlindIndexCandidates(normalized, "lead_records.email.index") : [];
}

export function activityPhoneIndexCandidates(value: unknown): string[] {
  const normalized = normalizePhone(value);
  return normalized ? createAppDataBlindIndexCandidates(normalized, "crm_activities.phone.index") : [];
}

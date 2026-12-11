import { pgTable, serial, varchar, text, integer, timestamp, jsonb, index, uuid } from "drizzle-orm/pg-core";
import { organizationsTable } from "./organizations";
import { encryptedJsonColumn, encryptedTextColumn } from "../encrypted-column";

export const vaultEntriesTable = pgTable("vault_entries", {
  id: serial("id").primaryKey(),
  userId: varchar("user_id", { length: 256 }).notNull(),
  title: encryptedTextColumn("title", "vault_entries.title").notNull(),
  content: encryptedTextColumn("content", "vault_entries.content").notNull().default(""),
  entryType: varchar("entry_type", { length: 50 }).notNull().default("note"),
  tags: encryptedJsonColumn<unknown[]>("tags", "vault_entries.tags").notNull().default([]),
  color: varchar("color", { length: 20 }),
  folder: varchar("folder", { length: 500 }).notNull().default("/"),
  frontmatter: encryptedJsonColumn<Record<string, unknown>>("frontmatter", "vault_entries.frontmatter").notNull().default({}),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index("vault_entries_user_idx").on(t.userId),
  index("vault_entries_folder_idx").on(t.userId, t.folder),
]);

export const vaultConnectionsTable = pgTable("vault_connections", {
  id: serial("id").primaryKey(),
  userId: varchar("user_id", { length: 256 }).notNull(),
  sourceId: integer("source_id").notNull().references(() => vaultEntriesTable.id, { onDelete: "cascade" }),
  targetId: integer("target_id").notNull().references(() => vaultEntriesTable.id, { onDelete: "cascade" }),
  label: varchar("label", { length: 200 }),
  strength: integer("strength").notNull().default(1),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index("vault_connections_user_idx").on(t.userId),
  index("vault_connections_source_idx").on(t.sourceId),
  index("vault_connections_target_idx").on(t.targetId),
]);

// Sensitive Data Vault records are always encrypted at the application layer.
// Only scraped records may be deliberately shared with an organization.
export const vaultProtectedRecordsTable = pgTable("vault_protected_records", {
  id: uuid("id").primaryKey(),
  ownerUserId: varchar("owner_user_id", { length: 256 }).notNull(),
  recordType: varchar("record_type", { length: 32 }).notNull(),
  ciphertext: text("ciphertext").notNull(),
  sharedOrgId: integer("shared_org_id").references(() => organizationsTable.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index("vault_protected_records_owner_updated_idx").on(t.ownerUserId, t.updatedAt),
  index("vault_protected_records_shared_updated_idx").on(t.sharedOrgId, t.updatedAt),
]);

// Audit metadata deliberately excludes record content, URLs, passwords, and
// browser storage state. Record IDs are not foreign keys so deletion requests
// do not erase the access history.
export const vaultAccessEventsTable = pgTable("vault_access_events", {
  id: serial("id").primaryKey(),
  ownerUserId: varchar("owner_user_id", { length: 256 }).notNull(),
  actorUserId: varchar("actor_user_id", { length: 256 }).notNull(),
  recordId: varchar("record_id", { length: 128 }),
  recordType: varchar("record_type", { length: 32 }).notNull(),
  action: varchar("action", { length: 40 }).notNull(),
  orgId: integer("org_id").references(() => organizationsTable.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index("vault_access_events_owner_created_idx").on(t.ownerUserId, t.createdAt),
  index("vault_access_events_record_created_idx").on(t.recordId, t.createdAt),
]);

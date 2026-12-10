import { pgTable, serial, varchar, text, integer, timestamp, json, index, boolean, foreignKey, unique, uniqueIndex } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { organizationsTable } from "./organizations";
import { orgConnectorConnectionsTable } from "./org-connectors";
import { encryptedJsonColumn, encryptedTextColumn } from "../encrypted-column";

export const invoicesTable = pgTable("invoices", {
  id: serial("id").primaryKey(),
  userId: varchar("user_id").notNull(),
  clientName: encryptedTextColumn("client_name", "invoices.client_name").notNull(),
  clientEmail: encryptedTextColumn("client_email", "invoices.client_email").notNull().default(""),
  clientAddress: encryptedTextColumn("client_address", "invoices.client_address").notNull().default(""),
  invoiceNumber: encryptedTextColumn("invoice_number", "invoices.invoice_number").notNull(),
  issueDate: varchar("issue_date", { length: 20 }).notNull(),
  dueDate: varchar("due_date", { length: 20 }).notNull(),
  lineItems: encryptedJsonColumn<unknown[]>("line_items", "invoices.line_items", "json").notNull().default([]),
  taxRate: integer("tax_rate").notNull().default(0),
  notes: encryptedTextColumn("notes", "invoices.notes").notNull().default(""),
  terms: encryptedTextColumn("terms", "invoices.terms").notNull().default(""),
  status: varchar("status", { length: 20 }).notNull().default("draft"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  index("invoices_user_id_idx").on(table.userId),
  index("invoices_status_idx").on(table.status),
]);

export const insertInvoiceSchema = createInsertSchema(invoicesTable).omit({ id: true, createdAt: true, updatedAt: true });
export type InsertInvoice = z.infer<typeof insertInvoiceSchema>;
export type Invoice = typeof invoicesTable.$inferSelect;

export const contractsTable = pgTable("contracts", {
  id: serial("id").primaryKey(),
  userId: varchar("user_id").notNull(),
  templateType: varchar("template_type", { length: 50 }).notNull(),
  partyA: encryptedTextColumn("party_a", "contracts.party_a").notNull(),
  partyB: encryptedTextColumn("party_b", "contracts.party_b").notNull(),
  startDate: varchar("start_date", { length: 20 }).notNull().default(""),
  endDate: varchar("end_date", { length: 20 }).notNull().default(""),
  terms: encryptedTextColumn("terms", "contracts.terms").notNull().default(""),
  scope: encryptedTextColumn("scope", "contracts.scope").notNull().default(""),
  compensation: encryptedTextColumn("compensation", "contracts.compensation").notNull().default(""),
  jurisdiction: encryptedTextColumn("jurisdiction", "contracts.jurisdiction").notNull().default(""),
  extraClauses: encryptedTextColumn("extra_clauses", "contracts.extra_clauses").notNull().default(""),
  status: varchar("status", { length: 20 }).notNull().default("draft"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  index("contracts_user_id_idx").on(table.userId),
  index("contracts_template_idx").on(table.templateType),
]);

export const insertContractSchema = createInsertSchema(contractsTable).omit({ id: true, createdAt: true, updatedAt: true });
export type InsertContract = z.infer<typeof insertContractSchema>;
export type Contract = typeof contractsTable.$inferSelect;

export const filesFoldersTable = pgTable("files_folders", {
  id: serial("id").primaryKey(),
  userId: varchar("user_id").notNull(),
  name: varchar("name", { length: 300 }).notNull(),
  parentId: integer("parent_id"),
  isFolder: boolean("is_folder").notNull().default(false),
  objectPath: varchar("object_path", { length: 1000 }),
  mimeType: varchar("mime_type", { length: 200 }),
  fileSize: integer("file_size"),
  isPublic: boolean("is_public").notNull().default(false),
  shareToken: varchar("share_token", { length: 100 }),
  isLocked: boolean("is_locked").notNull().default(false),
  expiresAt: timestamp("expires_at", { withTimezone: true }),
  source: varchar("source", { length: 50 }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  index("files_folders_user_id_idx").on(table.userId),
  index("files_folders_parent_id_idx").on(table.parentId),
  index("files_folders_share_token_idx").on(table.shareToken),
  index("files_folders_expires_at_idx").on(table.expiresAt),
]);

export const insertFileFolderSchema = createInsertSchema(filesFoldersTable).omit({ id: true, createdAt: true, updatedAt: true });
export type InsertFileFolder = z.infer<typeof insertFileFolderSchema>;
export type FileFolder = typeof filesFoldersTable.$inferSelect;

// Organization-owned files are intentionally separate from user-owned
// filesFoldersTable. Connector access must always be authorized by orgId.
export const orgDocumentsTable = pgTable("org_documents", {
  id: serial("id").primaryKey(),
  orgId: integer("org_id").notNull().references(() => organizationsTable.id, { onDelete: "cascade" }),
  name: varchar("name", { length: 300 }).notNull(),
  parentId: integer("parent_id"),
  isFolder: boolean("is_folder").notNull().default(false),
  objectPath: varchar("object_path", { length: 1000 }),
  mimeType: varchar("mime_type", { length: 200 }),
  fileSize: integer("file_size"),
  uploadedByUserId: varchar("uploaded_by_user_id"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  unique("org_documents_id_org_id_uidx").on(table.id, table.orgId),
  uniqueIndex("org_documents_object_path_uidx").on(table.objectPath),
  index("org_documents_org_parent_created_idx").on(table.orgId, table.parentId, table.createdAt),
  foreignKey({
    columns: [table.parentId, table.orgId],
    foreignColumns: [table.id, table.orgId],
    name: "org_documents_parent_same_org_fk",
  }).onDelete("cascade"),
]);

export const insertOrgDocumentSchema = createInsertSchema(orgDocumentsTable).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});
export type InsertOrgDocument = z.infer<typeof insertOrgDocumentSchema>;
export type OrgDocument = typeof orgDocumentsTable.$inferSelect;

export const orgDocumentUploadIntentsTable = pgTable("org_document_upload_intents", {
  id: varchar("id", { length: 36 }).primaryKey(),
  orgId: integer("org_id").notNull().references(() => organizationsTable.id, { onDelete: "cascade" }),
  connectionId: integer("connection_id"),
  uploadedByUserId: varchar("uploaded_by_user_id", { length: 255 }),
  idempotencyKey: varchar("idempotency_key", { length: 128 }).notNull(),
  name: varchar("name", { length: 300 }).notNull(),
  parentId: integer("parent_id"),
  mimeType: varchar("mime_type", { length: 200 }).notNull(),
  expectedFileSize: integer("expected_file_size").notNull(),
  objectPath: varchar("object_path", { length: 1000 }).notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  status: varchar("status", { length: 16 }).notNull().default("pending"),
  documentId: integer("document_id"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  uniqueIndex("org_document_upload_connection_idempotency_uidx").on(table.connectionId, table.idempotencyKey),
  index("org_document_upload_expiry_idx").on(table.expiresAt),
  foreignKey({
    name: "org_document_upload_connection_fk",
    columns: [table.connectionId],
    foreignColumns: [orgConnectorConnectionsTable.id],
  }).onDelete("cascade"),
]);

export type OrgDocumentUploadIntent = typeof orgDocumentUploadIntentsTable.$inferSelect;

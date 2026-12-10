import { pgTable, serial, varchar, integer, timestamp, boolean, index, uniqueIndex } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { blindIndexColumn, encryptedJsonColumn, encryptedTextColumn } from "../encrypted-column";

export const LEAD_STATUSES = ["new", "contacted", "qualified", "proposal", "closed_won", "closed_lost"] as const;
export type LeadStatus = (typeof LEAD_STATUSES)[number];
export type LeadNoteReviewStatus = "not_required" | "needs_review" | "reviewed" | "dismissed";

export const leadImportsTable = pgTable("lead_imports", {
  id: serial("id").primaryKey(),
  orgId: integer("org_id").notNull(),
  uploadedByUserId: varchar("uploaded_by_user_id", { length: 256 }).notNull(),
  fileName: varchar("file_name", { length: 256 }),
  totalRecords: integer("total_records").notNull().default(0),
  successCount: integer("success_count").notNull().default(0),
  errorCount: integer("error_count").notNull().default(0),
  errorsJson: encryptedTextColumn("errors_json", "lead_imports.errors_json"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index("lead_imports_org_id_idx").on(t.orgId),
]);

export type LeadImport = typeof leadImportsTable.$inferSelect;
export type InsertLeadImport = typeof leadImportsTable.$inferInsert;

export const leadRecordsTable = pgTable("lead_records", {
  id: serial("id").primaryKey(),
  orgId: integer("org_id").notNull(),
  importId: integer("import_id"),
  isLocked: boolean("is_locked").notNull().default(false),
  name: encryptedTextColumn("name", "lead_records.name").notNull(),
  phone: encryptedTextColumn("phone", "lead_records.phone").notNull().default(""),
  email: encryptedTextColumn("email", "lead_records.email").notNull().default(""),
  phoneIndex: blindIndexColumn("phone_index", "lead_records.phone.index"),
  emailIndex: blindIndexColumn("email_index", "lead_records.email.index"),
  company: encryptedTextColumn("company", "lead_records.company").notNull().default(""),
  jobTitle: encryptedTextColumn("job_title", "lead_records.job_title").notNull().default(""),
  source: varchar("source", { length: 128 }).notNull().default("manual"),
  status: varchar("status", { length: 32 }).notNull().default("new"),
  assignedUserId: varchar("assigned_user_id", { length: 256 }),
  pabloNotesJson: encryptedTextColumn("pablo_notes_json", "lead_records.pablo_notes_json"),
  customFieldsJson: encryptedJsonColumn<Record<string, unknown>>("custom_fields_json", "lead_records.custom_fields")
    .$type<Record<string, unknown>>().notNull().default({}),
  lastCalledAt: timestamp("last_called_at", { withTimezone: true }),
  callCount: integer("call_count").notNull().default(0),
  createdByUserId: varchar("created_by_user_id", { length: 256 }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
}, (t) => [
  index("lead_records_org_id_idx").on(t.orgId),
  index("lead_records_org_email_index_idx").on(t.orgId, t.emailIndex),
  index("lead_records_org_phone_index_idx").on(t.orgId, t.phoneIndex),
  index("lead_records_status_idx").on(t.status),
  index("lead_records_assigned_user_id_idx").on(t.assignedUserId),
  index("lead_records_import_id_idx").on(t.importId),
]);

export const insertLeadRecordSchema = createInsertSchema(leadRecordsTable).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
  emailIndex: true,
  phoneIndex: true,
});
export type InsertLeadRecord = z.infer<typeof insertLeadRecordSchema>;
export type LeadRecord = typeof leadRecordsTable.$inferSelect;

export const leadNotesTable = pgTable("lead_notes", {
  id: serial("id").primaryKey(),
  leadId: integer("lead_id").notNull().references(() => leadRecordsTable.id, { onDelete: "cascade" }),
  userId: varchar("user_id", { length: 256 }).notNull(),
  userName: varchar("user_name", { length: 128 }),
  note: encryptedTextColumn("note", "lead_notes.note").notNull(),
  reviewStatus: varchar("review_status", { length: 24 }).$type<LeadNoteReviewStatus>().notNull().default("not_required"),
  reviewedByUserId: varchar("reviewed_by_user_id", { length: 256 }),
  reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index("lead_notes_lead_id_idx").on(t.leadId),
  index("lead_notes_user_id_idx").on(t.userId),
]);

export type LeadNote = typeof leadNotesTable.$inferSelect;
export type InsertLeadNote = typeof leadNotesTable.$inferInsert;

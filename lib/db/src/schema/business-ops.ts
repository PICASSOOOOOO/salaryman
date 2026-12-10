import { pgTable, serial, varchar, text, integer, timestamp, index, numeric, boolean } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { encryptedTextColumn } from "../encrypted-column";

export const timeEntriesTable = pgTable("time_entries", {
  id: serial("id").primaryKey(),
  userId: varchar("user_id").notNull(),
  employeeId: integer("employee_id"),
  employeeName: encryptedTextColumn("employee_name", "time_entries.employee_name").notNull().default(""),
  date: varchar("date", { length: 20 }).notNull(),
  clockIn: varchar("clock_in", { length: 10 }).notNull(),
  clockOut: varchar("clock_out", { length: 10 }),
  hoursWorked: numeric("hours_worked", { precision: 6, scale: 2 }).default("0"),
  hourlyRate: numeric("hourly_rate", { precision: 10, scale: 2 }).default("0"),
  project: encryptedTextColumn("project", "time_entries.project").notNull().default(""),
  description: encryptedTextColumn("description", "time_entries.description").notNull().default(""),
  billable: boolean("billable").notNull().default(true),
  status: varchar("status", { length: 20 }).notNull().default("active"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
}, (t) => [
  index("time_entries_user_id_idx").on(t.userId),
  index("time_entries_date_idx").on(t.date),
  index("time_entries_employee_idx").on(t.employeeId),
]);

export const insertTimeEntrySchema = createInsertSchema(timeEntriesTable).omit({ id: true, createdAt: true, updatedAt: true });
export type InsertTimeEntry = z.infer<typeof insertTimeEntrySchema>;
export type TimeEntry = typeof timeEntriesTable.$inferSelect;

export const businessTasksTable = pgTable("business_tasks", {
  id: serial("id").primaryKey(),
  userId: varchar("user_id").notNull(),
  title: encryptedTextColumn("title", "business_tasks.title").notNull(),
  description: encryptedTextColumn("description", "business_tasks.description").notNull().default(""),
  status: varchar("status", { length: 30 }).notNull().default("todo"),
  priority: varchar("priority", { length: 20 }).notNull().default("medium"),
  assignee: encryptedTextColumn("assignee", "business_tasks.assignee").notNull().default(""),
  dueDate: varchar("due_date", { length: 20 }),
  project: encryptedTextColumn("project", "business_tasks.project").notNull().default(""),
  tags: encryptedTextColumn("tags", "business_tasks.tags").notNull().default(""),
  completedAt: timestamp("completed_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
}, (t) => [
  index("business_tasks_user_id_idx").on(t.userId),
  index("business_tasks_status_idx").on(t.status),
  index("business_tasks_due_date_idx").on(t.dueDate),
]);

export const insertBusinessTaskSchema = createInsertSchema(businessTasksTable).omit({ id: true, createdAt: true, updatedAt: true, completedAt: true });
export type InsertBusinessTask = z.infer<typeof insertBusinessTaskSchema>;
export type BusinessTask = typeof businessTasksTable.$inferSelect;

export const announcementsTable = pgTable("announcements", {
  id: serial("id").primaryKey(),
  userId: varchar("user_id").notNull(),
  authorName: encryptedTextColumn("author_name", "announcements.author_name").notNull().default(""),
  title: encryptedTextColumn("title", "announcements.title").notNull(),
  content: encryptedTextColumn("content", "announcements.content").notNull().default(""),
  category: varchar("category", { length: 50 }).notNull().default("general"),
  pinned: boolean("pinned").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
}, (t) => [
  index("announcements_user_id_idx").on(t.userId),
  index("announcements_category_idx").on(t.category),
]);

export const insertAnnouncementSchema = createInsertSchema(announcementsTable).omit({ id: true, createdAt: true, updatedAt: true });
export type InsertAnnouncement = z.infer<typeof insertAnnouncementSchema>;
export type Announcement = typeof announcementsTable.$inferSelect;

export const estimatesTable = pgTable("estimates", {
  id: serial("id").primaryKey(),
  userId: varchar("user_id").notNull(),
  clientName: encryptedTextColumn("client_name", "estimates.client_name").notNull(),
  clientEmail: encryptedTextColumn("client_email", "estimates.client_email").notNull().default(""),
  estimateNumber: varchar("estimate_number", { length: 50 }).notNull().default(""),
  status: varchar("status", { length: 20 }).notNull().default("draft"),
  issueDate: varchar("issue_date", { length: 20 }).notNull(),
  expiryDate: varchar("expiry_date", { length: 20 }),
  subtotal: numeric("subtotal", { precision: 12, scale: 2 }).notNull().default("0"),
  taxRate: numeric("tax_rate", { precision: 5, scale: 2 }).notNull().default("0"),
  total: numeric("total", { precision: 12, scale: 2 }).notNull().default("0"),
  notes: encryptedTextColumn("notes", "estimates.notes").notNull().default(""),
  lineItems: encryptedTextColumn("line_items", "estimates.line_items").notNull().default("[]"),
  convertedToInvoiceId: integer("converted_to_invoice_id"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
}, (t) => [
  index("estimates_user_id_idx").on(t.userId),
  index("estimates_status_idx").on(t.status),
]);

export const insertEstimateSchema = createInsertSchema(estimatesTable).omit({ id: true, createdAt: true, updatedAt: true });
export type InsertEstimate = z.infer<typeof insertEstimateSchema>;
export type Estimate = typeof estimatesTable.$inferSelect;

export const vendorsTable = pgTable("vendors", {
  id: serial("id").primaryKey(),
  userId: varchar("user_id").notNull(),
  name: encryptedTextColumn("name", "vendors.name").notNull(),
  contactName: encryptedTextColumn("contact_name", "vendors.contact_name").notNull().default(""),
  email: encryptedTextColumn("email", "vendors.email").notNull().default(""),
  phone: encryptedTextColumn("phone", "vendors.phone").notNull().default(""),
  address: encryptedTextColumn("address", "vendors.address").notNull().default(""),
  category: varchar("category", { length: 80 }).notNull().default("general"),
  website: encryptedTextColumn("website", "vendors.website").notNull().default(""),
  taxId: encryptedTextColumn("tax_id", "vendors.tax_id").notNull().default(""),
  paymentTerms: varchar("payment_terms", { length: 50 }).notNull().default("net-30"),
  notes: encryptedTextColumn("notes", "vendors.notes").notNull().default(""),
  status: varchar("status", { length: 20 }).notNull().default("active"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
}, (t) => [
  index("vendors_user_id_idx").on(t.userId),
  index("vendors_category_idx").on(t.category),
  index("vendors_status_idx").on(t.status),
]);

export const insertVendorSchema = createInsertSchema(vendorsTable).omit({ id: true, createdAt: true, updatedAt: true });
export type InsertVendor = z.infer<typeof insertVendorSchema>;
export type Vendor = typeof vendorsTable.$inferSelect;

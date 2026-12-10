import { pgTable, serial, varchar, timestamp, integer, index } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { blindIndexColumn, encryptedTextColumn } from "../encrypted-column";

export const contactsTable = pgTable("contacts", {
  id: serial("id").primaryKey(),
  userId: varchar("user_id").notNull(),
  name: encryptedTextColumn("name", "contacts.name").notNull(),
  email: encryptedTextColumn("email", "contacts.email").notNull().default(""),
  phone: encryptedTextColumn("phone", "contacts.phone").notNull().default(""),
  emailIndex: blindIndexColumn("email_index", "contacts.email.index"),
  phoneIndex: blindIndexColumn("phone_index", "contacts.phone.index"),
  address: encryptedTextColumn("address", "contacts.address").notNull().default(""),
  age: encryptedTextColumn("age", "contacts.age").notNull().default(""),
  ethnicity: encryptedTextColumn("ethnicity", "contacts.ethnicity").notNull().default(""),
  hometown: encryptedTextColumn("hometown", "contacts.hometown").notNull().default(""),
  timezone: encryptedTextColumn("timezone", "contacts.timezone").notNull().default(""),
  kids: encryptedTextColumn("kids", "contacts.kids").notNull().default(""),
  bio: encryptedTextColumn("bio", "contacts.bio").notNull().default(""),
  tag: varchar("tag", { length: 50 }).notNull().default(""),
  dealStage: varchar("deal_stage", { length: 50 }).notNull().default(""),
  dealValue: integer("deal_value"),
  company: encryptedTextColumn("company", "contacts.company").notNull().default(""),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  index("contacts_user_id_idx").on(table.userId),
  index("contacts_user_email_index_idx").on(table.userId, table.emailIndex),
  index("contacts_user_phone_index_idx").on(table.userId, table.phoneIndex),
  index("contacts_tag_idx").on(table.tag),
  index("contacts_deal_stage_idx").on(table.dealStage),
]);

export const insertContactSchema = createInsertSchema(contactsTable).omit({
  id: true,
  createdAt: true,
  emailIndex: true,
  phoneIndex: true,
});
export type InsertContact = z.infer<typeof insertContactSchema>;
export type Contact = typeof contactsTable.$inferSelect;

export const contactInteractionsTable = pgTable("contact_interactions", {
  id: serial("id").primaryKey(),
  contactId: integer("contact_id").notNull().references(() => contactsTable.id, { onDelete: "cascade" }),
  userId: varchar("user_id").notNull(),
  type: varchar("type", { length: 30 }).notNull().default("note"),
  note: encryptedTextColumn("note", "contact_interactions.note").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  index("contact_interactions_contact_id_idx").on(table.contactId),
  index("contact_interactions_user_id_idx").on(table.userId),
]);

export const insertContactInteractionSchema = createInsertSchema(contactInteractionsTable).omit({ id: true, createdAt: true });
export type InsertContactInteraction = z.infer<typeof insertContactInteractionSchema>;
export type ContactInteraction = typeof contactInteractionsTable.$inferSelect;

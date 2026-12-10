import { pgTable, serial, text, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { encryptedTextColumn } from "../encrypted-column";

export const investorLeadsTable = pgTable("investor_leads", {
  id: serial("id").primaryKey(),
  name: encryptedTextColumn("name", "investor_leads.name").notNull(),
  email: encryptedTextColumn("email", "investor_leads.email").notNull(),
  company: encryptedTextColumn("company", "investor_leads.company"),
  investmentRange: encryptedTextColumn("investment_range", "investor_leads.investment_range"),
  message: encryptedTextColumn("message", "investor_leads.message").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const insertInvestorLeadSchema = createInsertSchema(investorLeadsTable).omit({ id: true, createdAt: true });
export type InsertInvestorLead = z.infer<typeof insertInvestorLeadSchema>;
export type InvestorLead = typeof investorLeadsTable.$inferSelect;

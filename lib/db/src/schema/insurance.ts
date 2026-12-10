import { pgTable, serial, varchar, text, boolean, timestamp, integer } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { encryptedJsonColumn, encryptedTextColumn } from "../encrypted-column";

export const insuranceCarriersTable = pgTable("insurance_carriers", {
  id: serial("id").primaryKey(),
  slug: varchar("slug", { length: 40 }).notNull().unique(),
  name: varchar("name", { length: 100 }).notNull(),
  shortName: varchar("short_name", { length: 20 }).notNull(),
  category: varchar("category", { length: 40 }).notNull().default("health"),
  logoColor: varchar("logo_color", { length: 10 }).notNull().default("#38bdf8"),
  apiBaseUrl: varchar("api_base_url", { length: 255 }),
  authType: varchar("auth_type", { length: 20 }).notNull().default("jwt"),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insuranceAgencyConnectionsTable = pgTable("insurance_agency_connections", {
  id: serial("id").primaryKey(),
  userId: varchar("user_id", { length: 255 }).notNull(),
  orgId: integer("org_id"),
  carrierId: integer("carrier_id").notNull(),
  agencyName: encryptedTextColumn("agency_name", "insurance_agency_connections.agency_name"),
  npn: encryptedTextColumn("npn", "insurance_agency_connections.npn"),
  apiToken: text("api_token"),
  apiConfig: encryptedJsonColumn<unknown>("api_config", "insurance_agency_connections.api_config"),
  isActive: boolean("is_active").notNull().default(true),
  lastSyncAt: timestamp("last_sync_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insuranceClientsTable = pgTable("insurance_clients", {
  id: serial("id").primaryKey(),
  userId: varchar("user_id", { length: 255 }).notNull(),
  orgId: integer("org_id"),
  connectionId: integer("connection_id"),
  firstName: encryptedTextColumn("first_name", "insurance_clients.first_name").notNull(),
  lastName: encryptedTextColumn("last_name", "insurance_clients.last_name").notNull(),
  email: encryptedTextColumn("email", "insurance_clients.email"),
  phone: encryptedTextColumn("phone", "insurance_clients.phone"),
  dateOfBirth: encryptedTextColumn("date_of_birth", "insurance_clients.date_of_birth"),
  state: encryptedTextColumn("state", "insurance_clients.state"),
  zipCode: encryptedTextColumn("zip_code", "insurance_clients.zip_code"),
  source: varchar("source", { length: 40 }).notNull().default("manual"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insurancePoliciesTable = pgTable("insurance_policies", {
  id: serial("id").primaryKey(),
  clientId: integer("client_id").notNull(),
  userId: varchar("user_id", { length: 255 }).notNull(),
  orgId: integer("org_id"),
  carrierId: integer("carrier_id").notNull(),
  connectionId: integer("connection_id"),
  policyNumber: encryptedTextColumn("policy_number", "insurance_policies.policy_number"),
  planName: encryptedTextColumn("plan_name", "insurance_policies.plan_name"),
  planType: encryptedTextColumn("plan_type", "insurance_policies.plan_type"),
  status: varchar("status", { length: 30 }).notNull().default("quoted"),
  premiumMonthly: integer("premium_monthly"),
  effectiveDate: encryptedTextColumn("effective_date", "insurance_policies.effective_date"),
  terminationDate: encryptedTextColumn("termination_date", "insurance_policies.termination_date"),
  cancelReason: encryptedTextColumn("cancel_reason", "insurance_policies.cancel_reason"),
  notes: encryptedTextColumn("notes", "insurance_policies.notes"),
  externalId: encryptedTextColumn("external_id", "insurance_policies.external_id"),
  lastSyncAt: timestamp("last_sync_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insuranceCallLogsTable = pgTable("insurance_call_logs", {
  id: serial("id").primaryKey(),
  userId: varchar("user_id", { length: 255 }).notNull(),
  clientId: integer("client_id"),
  callSid: encryptedTextColumn("call_sid", "insurance_call_logs.call_sid"),
  direction: varchar("direction", { length: 10 }).notNull().default("inbound"),
  callType: varchar("call_type", { length: 20 }).notNull().default("sales"),
  callerPhone: encryptedTextColumn("caller_phone", "insurance_call_logs.caller_phone"),
  duration: integer("duration"),
  outcome: varchar("outcome", { length: 30 }),
  transcript: encryptedTextColumn("transcript", "insurance_call_logs.transcript"),
  extractedInfo: encryptedJsonColumn<unknown>("extracted_info", "insurance_call_logs.extracted_info"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertInsuranceCarrierSchema = createInsertSchema(insuranceCarriersTable).omit({ id: true, createdAt: true });
export type InsertInsuranceCarrier = z.infer<typeof insertInsuranceCarrierSchema>;
export type InsuranceCarrier = typeof insuranceCarriersTable.$inferSelect;

export const insertAgencyConnectionSchema = createInsertSchema(insuranceAgencyConnectionsTable).omit({ id: true, createdAt: true });
export type InsertAgencyConnection = z.infer<typeof insertAgencyConnectionSchema>;
export type AgencyConnection = typeof insuranceAgencyConnectionsTable.$inferSelect;

export const insertInsuranceClientSchema = createInsertSchema(insuranceClientsTable).omit({ id: true, createdAt: true, updatedAt: true });
export type InsertInsuranceClient = z.infer<typeof insertInsuranceClientSchema>;
export type InsuranceClient = typeof insuranceClientsTable.$inferSelect;

export const insertInsurancePolicySchema = createInsertSchema(insurancePoliciesTable).omit({ id: true, createdAt: true, updatedAt: true });
export type InsertInsurancePolicy = z.infer<typeof insertInsurancePolicySchema>;
export type InsurancePolicy = typeof insurancePoliciesTable.$inferSelect;

export const INSURANCE_CARRIERS_SEED: { slug: string; name: string; shortName: string; category: string; logoColor: string; authType: string; apiBaseUrl?: string }[] = [
  { slug: "united_healthcare", name: "UNITED HEALTHCARE", shortName: "UHC", category: "health", logoColor: "#0072CE", authType: "jwt" },
  { slug: "humana", name: "HUMANA", shortName: "HUM", category: "health", logoColor: "#4CAF50", authType: "jwt" },
  { slug: "anthem", name: "ANTHEM", shortName: "ANT", category: "health", logoColor: "#003DA5", authType: "jwt" },
  { slug: "zing", name: "ZING", shortName: "ZNG", category: "health", logoColor: "#FF6B00", authType: "jwt" },
  { slug: "devoted", name: "DEVOTED", shortName: "DEV", category: "health", logoColor: "#E91E63", authType: "jwt" },
  { slug: "cigna", name: "CIGNA", shortName: "CIG", category: "health", logoColor: "#00A651", authType: "jwt" },
  { slug: "aetna", name: "AETNA", shortName: "AET", category: "health", logoColor: "#7B2D8E", authType: "jwt" },
  { slug: "wellcare", name: "WELLCARE", shortName: "WLC", category: "health", logoColor: "#00B4D8", authType: "jwt" },
  { slug: "sunfire", name: "SUNFIRE", shortName: "SUN", category: "health", logoColor: "#F59E0B", authType: "jwt", apiBaseUrl: "https://api.sunfireagents.com" },
];

export const POLICY_STATUSES = ["quoted", "submitted", "pending", "active", "cancelled", "lapsed", "declined", "expired"] as const;
export type PolicyStatus = typeof POLICY_STATUSES[number];

export const CALL_TYPES = ["sales", "support", "partner", "follow_up", "renewal"] as const;
export type InsuranceCallType = typeof CALL_TYPES[number];

export const CALL_OUTCOMES = ["qualified", "transferred", "voicemail", "callback", "not_interested", "disqualified", "no_answer"] as const;
export type CallOutcome = typeof CALL_OUTCOMES[number];

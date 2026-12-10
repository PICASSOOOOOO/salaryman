import { pgTable, serial, varchar, integer, timestamp, text, boolean, uniqueIndex, index } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { blindIndexColumn, encryptedTextColumn } from "../encrypted-column";

export const callHistoryTable = pgTable("call_history", {
  id: serial("id").primaryKey(),
  userId: varchar("user_id", { length: 256 }).notNull(),
  orgId: integer("org_id"),
  callerName: encryptedTextColumn("caller_name", "call_history.caller_name"),
  recipientNumber: encryptedTextColumn("recipient_number", "call_history.recipient_number").notNull(),
  recipientNumberIndex: blindIndexColumn("recipient_number_index", "call_history.recipient_number.index"),
  twilioCallSid: varchar("twilio_call_sid", { length: 64 }),
  status: varchar("status", { length: 32 }).notNull().default("initiated"),
  direction: varchar("direction", { length: 16 }).notNull().default("outbound"),
  callType: varchar("call_type", { length: 32 }).notNull().default("single"),
  durationSeconds: integer("duration_seconds").default(0),
  transcript: encryptedTextColumn("transcript", "call_history.transcript"),
  summary: encryptedTextColumn("summary", "call_history.summary"),
  recordingUrl: encryptedTextColumn("recording_url", "call_history.recording_url"),
  recordingUrlIndex: blindIndexColumn("recording_url_index", "call_history.recording_url.index"),
  recordingSid: varchar("recording_sid", { length: 64 }),
  notes: encryptedTextColumn("notes", "call_history.notes"),
  calendarEventId: integer("calendar_event_id"),
  contactId: integer("contact_id"),
  dialingSessionId: integer("dialing_session_id"),
  dialingQueueIndex: integer("dialing_queue_index"),
  conferenceName: varchar("conference_name", { length: 180 }),
  consentGiven: boolean("consent_given").notNull().default(true),
  recordingRetainUntil: timestamp("recording_retain_until", { withTimezone: true }),
  recordingExpiryNotifiedAt: timestamp("recording_expiry_notified_at", { withTimezone: true }),
  contactSnapshotJson: encryptedTextColumn("contact_snapshot_json", "call_history.contact_snapshot_json"),
  transcriptEventsJson: encryptedTextColumn("transcript_events_json", "call_history.transcript_events_json").notNull().default("{}"),
  connectionQualityJson: encryptedTextColumn("connection_quality_json", "call_history.connection_quality_json"),
  startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
  endedAt: timestamp("ended_at", { withTimezone: true }),
}, (table) => [
  index("call_history_org_conference_idx").on(table.orgId, table.conferenceName),
  index("call_history_user_recipient_index_idx").on(table.userId, table.recipientNumberIndex),
  index("call_history_recording_url_index_idx").on(table.recordingUrlIndex),
  uniqueIndex("call_history_dialing_attempt_unique")
    .on(table.dialingSessionId, table.dialingQueueIndex),
  uniqueIndex("call_history_twilio_sid_unique")
    .on(table.twilioCallSid)
    .where(sql`${table.twilioCallSid} is not null`),
]);

export type CallHistory = typeof callHistoryTable.$inferSelect;
export type InsertCallHistory = typeof callHistoryTable.$inferInsert;

export const voicemailsTable = pgTable("voicemails", {
  id: serial("id").primaryKey(),
  userId: varchar("user_id", { length: 256 }).notNull(),
  orgId: integer("org_id"),
  fromNumber: encryptedTextColumn("from_number", "voicemails.from_number").notNull(),
  fromName: encryptedTextColumn("from_name", "voicemails.from_name"),
  twilioCallSid: varchar("twilio_call_sid", { length: 64 }),
  contactId: integer("contact_id"),
  recordingUrl: encryptedTextColumn("recording_url", "voicemails.recording_url"),
  recordingSid: varchar("recording_sid", { length: 64 }),
  durationSeconds: integer("duration_seconds").default(0),
  transcript: encryptedTextColumn("transcript", "voicemails.transcript"),
  summary: encryptedTextColumn("summary", "voicemails.summary"),
  isRead: boolean("is_read").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type Voicemail = typeof voicemailsTable.$inferSelect;
export type InsertVoicemail = typeof voicemailsTable.$inferInsert;

export const phoneNumbersTable = pgTable("phone_numbers", {
  id: serial("id").primaryKey(),
  userId: varchar("user_id", { length: 256 }).notNull(),
  // org_id ties a phone number to an organization "pool" so org owners/
  // admins can reassign their pool's numbers to org members without
  // Picasso-staff intervention. Nullable for back-compat with personal
  // numbers (no org context). Plain integer (no FK) to avoid the
  // circular import with organizations.ts that call_history also avoids.
  orgId: integer("org_id"),
  number: varchar("number", { length: 32 }).notNull(),
  friendlyName: encryptedTextColumn("friendly_name", "phone_numbers.friendly_name"),
  label: varchar("label", { length: 64 }).notNull().default("main"),
  twilioSid: varchar("twilio_sid", { length: 64 }),
  greeting: encryptedTextColumn("greeting", "phone_numbers.greeting"),
  routingMode: varchar("routing_mode", { length: 32 }).notNull().default("voicemail"),
  isActive: boolean("is_active").notNull().default(true),
  // Country/region context so Huda City (Vietnam, +84) and Minx City (US, +1)
  // numbers are distinguishable in the UI and search/provisioning flows.
  // ISO 3166-1 alpha-2 (e.g. "US", "VN"); nullable for back-compat with
  // numbers added before country-aware provisioning (treated as US).
  countryCode: varchar("country_code", { length: 2 }),
  // The in-world city this number belongs to (e.g. "huda_city", "minx_city").
  cityId: varchar("city_id", { length: 40 }),
  // The realm region label (e.g. "ASIA", "AMERICAS — NORTH"), denormalized for
  // grouping in the management UI without a city lookup.
  region: varchar("region", { length: 64 }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type PhoneNumber = typeof phoneNumbersTable.$inferSelect;
export type InsertPhoneNumber = typeof phoneNumbersTable.$inferInsert;

export const secretaryConfigTable = pgTable("secretary_config", {
  id: serial("id").primaryKey(),
  userId: varchar("user_id", { length: 256 }).notNull().unique(),
  isEnabled: boolean("is_enabled").notNull().default(false),
  personality: varchar("personality", { length: 64 }).notNull().default("professional"),
  greetingScript: encryptedTextColumn("greeting_script", "secretary_config.greeting_script"),
  screeningRules: encryptedTextColumn("screening_rules", "secretary_config.screening_rules"),
  businessHoursStart: varchar("business_hours_start", { length: 8 }).notNull().default("09:00"),
  businessHoursEnd: varchar("business_hours_end", { length: 8 }).notNull().default("17:00"),
  businessDays: varchar("business_days", { length: 32 }).notNull().default("1,2,3,4,5"),
  routingInstructions: encryptedTextColumn("routing_instructions", "secretary_config.routing_instructions"),
  forwardToNumber: encryptedTextColumn("forward_to_number", "secretary_config.forward_to_number"),
  afterHoursAction: varchar("after_hours_action", { length: 32 }).notNull().default("voicemail"),
  autoAnswer: boolean("auto_answer").notNull().default(false),
  qualificationQuestions: encryptedTextColumn("qualification_questions", "secretary_config.qualification_questions"),
  transferRouting: encryptedTextColumn("transfer_routing", "secretary_config.transfer_routing"),
  outboundScript: encryptedTextColumn("outbound_script", "secretary_config.outbound_script"),
  outboundSchedule: encryptedTextColumn("outbound_schedule", "secretary_config.outbound_schedule"),
  inboundDid: encryptedTextColumn("inbound_did", "secretary_config.inbound_did"),
  outboundDid: encryptedTextColumn("outbound_did", "secretary_config.outbound_did"),
  screeningTimeLimit: integer("screening_time_limit").notNull().default(120),
  screeningScript: encryptedTextColumn("screening_script", "secretary_config.screening_script"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export type SecretaryConfig = typeof secretaryConfigTable.$inferSelect;
export type InsertSecretaryConfig = typeof secretaryConfigTable.$inferInsert;

export const dialingSessionsTable = pgTable("dialing_sessions", {
  id: serial("id").primaryKey(),
  userId: varchar("user_id", { length: 256 }).notNull(),
  mode: varchar("mode", { length: 32 }).notNull().default("power"),
  status: varchar("status", { length: 32 }).notNull().default("idle"),
  totalNumbers: integer("total_numbers").notNull().default(0),
  dialedCount: integer("dialed_count").notNull().default(0),
  answeredCount: integer("answered_count").notNull().default(0),
  queueJson: encryptedTextColumn("queue_json", "dialing_sessions.queue_json"),
  settingsJson: encryptedTextColumn("settings_json", "dialing_sessions.settings_json"),
  startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
  endedAt: timestamp("ended_at", { withTimezone: true }),
});

export type DialingSession = typeof dialingSessionsTable.$inferSelect;
export type InsertDialingSession = typeof dialingSessionsTable.$inferInsert;

export const conferenceRoomsTable = pgTable("conference_rooms", {
  id: serial("id").primaryKey(),
  userId: varchar("user_id", { length: 256 }).notNull(),
  roomName: varchar("room_name", { length: 128 }).notNull(),
  twilioConferenceSid: varchar("twilio_conference_sid", { length: 64 }),
  status: varchar("status", { length: 32 }).notNull().default("active"),
  participantsJson: encryptedTextColumn("participants_json", "conference_rooms.participants_json"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  endedAt: timestamp("ended_at", { withTimezone: true }),
});

export type ConferenceRoom = typeof conferenceRoomsTable.$inferSelect;
export type InsertConferenceRoom = typeof conferenceRoomsTable.$inferInsert;

export const pabloCallSessionsTable = pgTable("pablo_call_sessions", {
  id: serial("id").primaryKey(),
  userId: varchar("user_id", { length: 256 }).notNull(),
  twilioCallSid: varchar("twilio_call_sid", { length: 64 }).notNull(),
  callerNumber: encryptedTextColumn("caller_number", "pablo_call_sessions.caller_number").notNull(),
  callerName: encryptedTextColumn("caller_name", "pablo_call_sessions.caller_name"),
  direction: varchar("direction", { length: 16 }).notNull().default("inbound"),
  status: varchar("status", { length: 32 }).notNull().default("active"),
  conversationJson: encryptedTextColumn("conversation_json", "pablo_call_sessions.conversation_json").notNull().default("[]"),
  extractedInfoJson: encryptedTextColumn("extracted_info_json", "pablo_call_sessions.extracted_info_json"),
  outcome: varchar("outcome", { length: 64 }),
  contactId: integer("contact_id"),
  turnCount: integer("turn_count").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  endedAt: timestamp("ended_at", { withTimezone: true }),
});

export type PabloCallSession = typeof pabloCallSessionsTable.$inferSelect;
export type InsertPabloCallSession = typeof pabloCallSessionsTable.$inferInsert;

export const pabloOutboundCampaignsTable = pgTable("pablo_outbound_campaigns", {
  id: serial("id").primaryKey(),
  userId: varchar("user_id", { length: 256 }).notNull(),
  name: encryptedTextColumn("name", "pablo_outbound_campaigns.name").notNull(),
  script: encryptedTextColumn("script", "pablo_outbound_campaigns.script").notNull(),
  status: varchar("status", { length: 32 }).notNull().default("draft"),
  leadsJson: encryptedTextColumn("leads_json", "pablo_outbound_campaigns.leads_json").notNull().default("[]"),
  totalLeads: integer("total_leads").notNull().default(0),
  dialedCount: integer("dialed_count").notNull().default(0),
  answeredCount: integer("answered_count").notNull().default(0),
  convertedCount: integer("converted_count").notNull().default(0),
  scheduleJson: encryptedTextColumn("schedule_json", "pablo_outbound_campaigns.schedule_json"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export type PabloOutboundCampaign = typeof pabloOutboundCampaignsTable.$inferSelect;
export type InsertPabloOutboundCampaign = typeof pabloOutboundCampaignsTable.$inferInsert;

export const callCenterAgentsTable = pgTable("call_center_agents", {
  id: serial("id").primaryKey(),
  userId: varchar("user_id", { length: 256 }).notNull(),
  name: encryptedTextColumn("name", "call_center_agents.name").notNull(),
  phone: encryptedTextColumn("phone", "call_center_agents.phone").notNull(),
  email: encryptedTextColumn("email", "call_center_agents.email"),
  isActive: boolean("is_active").notNull().default(true),
  lastCallAt: timestamp("last_call_at", { withTimezone: true }),
  totalCalls: integer("total_calls").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type CallCenterAgent = typeof callCenterAgentsTable.$inferSelect;
export type InsertCallCenterAgent = typeof callCenterAgentsTable.$inferInsert;

export const inboundScreeningsTable = pgTable("inbound_screenings", {
  id: serial("id").primaryKey(),
  userId: varchar("user_id", { length: 256 }).notNull(),
  twilioCallSid: varchar("twilio_call_sid", { length: 64 }).notNull(),
  callerNumber: encryptedTextColumn("caller_number", "inbound_screenings.caller_number").notNull(),
  callerName: encryptedTextColumn("caller_name", "inbound_screenings.caller_name"),
  pabloSessionId: integer("pablo_session_id"),
  agentId: integer("agent_id"),
  agentName: varchar("agent_name", { length: 128 }),
  transferredToPhone: encryptedTextColumn("transferred_to_phone", "inbound_screenings.transferred_to_phone"),
  outcome: varchar("outcome", { length: 32 }).notNull().default("pending"),
  screeningDurationSeconds: integer("screening_duration_seconds").default(0),
  summary: encryptedTextColumn("summary", "inbound_screenings.summary"),
  extractedData: encryptedTextColumn("extracted_data", "inbound_screenings.extracted_data"),
  contactId: integer("contact_id"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  completedAt: timestamp("completed_at", { withTimezone: true }),
});

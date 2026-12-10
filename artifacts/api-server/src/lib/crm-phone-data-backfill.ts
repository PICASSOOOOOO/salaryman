import { db } from "@workspace/db";
import {
  callCenterAgentsTable,
  callHistoryTable,
  conferenceRoomsTable,
  contactInteractionsTable,
  contactsTable,
  crmActivitiesTable,
  dialingSessionsTable,
  inboundScreeningsTable,
  leadImportsTable,
  leadNotesTable,
  leadRecordsTable,
  pabloCallSessionsTable,
  pabloOutboundCampaignsTable,
  phoneNumbersTable,
  secretaryConfigTable,
  voicemailsTable,
} from "@workspace/db";
import { eq, sql, type SQL } from "drizzle-orm";
import {
  withActivityPhoneIndex,
  withContactIndexes,
  withLeadIndexes,
} from "./crm-data-indexes";
import { withCallHistoryIndexes } from "./phone-data-indexes";
import { validateAppDataKeyring } from "./app-data-crypto";

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];
type ValueRow = Record<string, unknown>;

type BackfillTable = {
  name: string;
  table: string;
  predicate: SQL;
  update: (tx: Transaction, id: number) => Promise<void>;
};

const BACKFILL_BATCH_SIZE = 25;
const CONFIRMATION_PHRASE = "ENCRYPT_PRODUCTION_CRM_PHONE_DATA";

const encryptedTextColumns = [
  ["contacts", "name"], ["contacts", "email"], ["contacts", "phone"],
  ["contacts", "address"], ["contacts", "age"], ["contacts", "ethnicity"],
  ["contacts", "hometown"], ["contacts", "timezone"], ["contacts", "kids"],
  ["contacts", "bio"], ["contacts", "company"],
  ["contact_interactions", "note"],
  ["lead_imports", "errors_json"],
  ["lead_records", "name"], ["lead_records", "phone"], ["lead_records", "email"],
  ["lead_records", "company"], ["lead_records", "job_title"], ["lead_records", "pablo_notes_json"],
  ["lead_notes", "note"],
  ["crm_activities", "phone"], ["crm_activities", "contact_name"],
  ["crm_activities", "body"], ["crm_activities", "summary"], ["crm_activities", "recording_url"],
  ["call_history", "caller_name"], ["call_history", "recipient_number"],
  ["call_history", "transcript"], ["call_history", "summary"], ["call_history", "recording_url"],
  ["call_history", "notes"], ["call_history", "contact_snapshot_json"],
  ["call_history", "transcript_events_json"], ["call_history", "connection_quality_json"],
  ["voicemails", "from_number"], ["voicemails", "from_name"], ["voicemails", "recording_url"],
  ["voicemails", "transcript"], ["voicemails", "summary"],
  ["pablo_call_sessions", "caller_number"], ["pablo_call_sessions", "caller_name"],
  ["pablo_call_sessions", "conversation_json"], ["pablo_call_sessions", "extracted_info_json"],
  ["phone_numbers", "friendly_name"], ["phone_numbers", "greeting"],
  ["secretary_config", "qualification_questions"], ["secretary_config", "transfer_routing"],
  ["secretary_config", "outbound_script"], ["secretary_config", "outbound_schedule"],
  ["secretary_config", "inbound_did"], ["secretary_config", "outbound_did"],
  ["secretary_config", "screening_script"],
  ["dialing_sessions", "queue_json"], ["dialing_sessions", "settings_json"],
  ["conference_rooms", "participants_json"],
  ["pablo_outbound_campaigns", "name"], ["pablo_outbound_campaigns", "script"],
  ["pablo_outbound_campaigns", "leads_json"], ["pablo_outbound_campaigns", "schedule_json"],
  ["call_center_agents", "name"], ["call_center_agents", "phone"], ["call_center_agents", "email"],
  ["inbound_screenings", "caller_number"], ["inbound_screenings", "caller_name"],
  ["inbound_screenings", "transferred_to_phone"], ["inbound_screenings", "summary"],
  ["inbound_screenings", "extracted_data"],
] as const;

const indexedColumns = [
  ["contacts", "email_index"], ["contacts", "phone_index"],
  ["lead_records", "email_index"], ["lead_records", "phone_index"],
  ["crm_activities", "phone_index"],
  ["call_history", "recipient_number_index"], ["call_history", "recording_url_index"],
] as const;

const requiredColumns = [
  ...encryptedTextColumns.map(([table, column]) => [table, column, "text"] as const),
  ...indexedColumns.map(([table, column]) => [table, column, "character varying"] as const),
  ["lead_records", "custom_fields_json", "jsonb"] as const,
];

function rows(result: unknown): ValueRow[] {
  if (!result || typeof result !== "object" || !("rows" in result)) return [];
  const values = (result as { rows?: unknown }).rows;
  return Array.isArray(values) ? values as ValueRow[] : [];
}

function idsFromResult(result: unknown): number[] {
  return rows(result)
    .map((row) => Number(row.id))
    .filter((id) => Number.isSafeInteger(id) && id > 0);
}

function assertRoundTrip(before: ValueRow, after: ValueRow, fields: string[]): void {
  for (const field of fields) {
    if (JSON.stringify(before[field]) !== JSON.stringify(after[field])) {
      throw new Error("Encrypted backfill round-trip verification failed.");
    }
  }
}

async function findIds(
  tx: Transaction,
  table: string,
  predicate: SQL,
  limit: number,
): Promise<number[]> {
  const result = await tx.execute(sql`
    SELECT id
    FROM ${sql.raw(table)}
    WHERE ${predicate}
    ORDER BY id
    LIMIT ${limit}
    FOR UPDATE SKIP LOCKED
  `);
  return idsFromResult(result);
}

async function countMatching(table: string, predicate: SQL): Promise<number> {
  const result = await db.execute(sql`
    SELECT count(*)::int AS count
    FROM ${sql.raw(table)}
    WHERE ${predicate}
  `);
  return Number(rows(result)[0]?.count ?? 0);
}

export async function backfillContactRowInTransaction(tx: Transaction, id: number): Promise<void> {
  const [before] = await tx.select().from(contactsTable).where(eq(contactsTable.id, id)).limit(1);
  if (!before) return;
  const fields = [
    "name", "email", "phone", "address", "age", "ethnicity",
    "hometown", "timezone", "kids", "bio", "company",
  ];
  await tx.update(contactsTable).set(withContactIndexes({
    name: before.name,
    email: before.email,
    phone: before.phone,
    address: before.address,
    age: before.age,
    ethnicity: before.ethnicity,
    hometown: before.hometown,
    timezone: before.timezone,
    kids: before.kids,
    bio: before.bio,
    company: before.company,
  })).where(eq(contactsTable.id, id));
  const [after] = await tx.select().from(contactsTable).where(eq(contactsTable.id, id)).limit(1);
  if (!after) throw new Error("Encrypted backfill row disappeared during verification.");
  assertRoundTrip(before as ValueRow, after as ValueRow, fields);
}

async function updateContactInteraction(tx: Transaction, id: number): Promise<void> {
  const [before] = await tx.select().from(contactInteractionsTable)
    .where(eq(contactInteractionsTable.id, id)).limit(1);
  if (!before) return;
  await tx.update(contactInteractionsTable)
    .set({ note: before.note })
    .where(eq(contactInteractionsTable.id, id));
  const [after] = await tx.select().from(contactInteractionsTable)
    .where(eq(contactInteractionsTable.id, id)).limit(1);
  if (!after) throw new Error("Encrypted backfill row disappeared during verification.");
  assertRoundTrip(before as ValueRow, after as ValueRow, ["note"]);
}

async function updateLeadImport(tx: Transaction, id: number): Promise<void> {
  const [before] = await tx.select().from(leadImportsTable)
    .where(eq(leadImportsTable.id, id)).limit(1);
  if (!before) return;
  await tx.update(leadImportsTable)
    .set({ errorsJson: before.errorsJson })
    .where(eq(leadImportsTable.id, id));
  const [after] = await tx.select().from(leadImportsTable)
    .where(eq(leadImportsTable.id, id)).limit(1);
  if (!after) throw new Error("Encrypted backfill row disappeared during verification.");
  assertRoundTrip(before as ValueRow, after as ValueRow, ["errorsJson"]);
}

async function updateLead(tx: Transaction, id: number): Promise<void> {
  const [before] = await tx.select().from(leadRecordsTable)
    .where(eq(leadRecordsTable.id, id)).limit(1);
  if (!before) return;
  const fields = ["name", "phone", "email", "company", "jobTitle", "pabloNotesJson", "customFieldsJson"];
  await tx.update(leadRecordsTable).set(withLeadIndexes({
    name: before.name,
    phone: before.phone,
    email: before.email,
    company: before.company,
    jobTitle: before.jobTitle,
    pabloNotesJson: before.pabloNotesJson,
    customFieldsJson: before.customFieldsJson,
  })).where(eq(leadRecordsTable.id, id));
  const [after] = await tx.select().from(leadRecordsTable)
    .where(eq(leadRecordsTable.id, id)).limit(1);
  if (!after) throw new Error("Encrypted backfill row disappeared during verification.");
  assertRoundTrip(before as ValueRow, after as ValueRow, fields);
}

async function updateLeadNote(tx: Transaction, id: number): Promise<void> {
  const [before] = await tx.select().from(leadNotesTable)
    .where(eq(leadNotesTable.id, id)).limit(1);
  if (!before) return;
  await tx.update(leadNotesTable).set({ note: before.note }).where(eq(leadNotesTable.id, id));
  const [after] = await tx.select().from(leadNotesTable)
    .where(eq(leadNotesTable.id, id)).limit(1);
  if (!after) throw new Error("Encrypted backfill row disappeared during verification.");
  assertRoundTrip(before as ValueRow, after as ValueRow, ["note"]);
}

async function updateActivity(tx: Transaction, id: number): Promise<void> {
  const [before] = await tx.select().from(crmActivitiesTable)
    .where(eq(crmActivitiesTable.id, id)).limit(1);
  if (!before) return;
  const fields = ["phone", "contactName", "body", "summary", "recordingUrl"];
  await tx.update(crmActivitiesTable).set(withActivityPhoneIndex({
    phone: before.phone,
    contactName: before.contactName,
    body: before.body,
    summary: before.summary,
    recordingUrl: before.recordingUrl,
  })).where(eq(crmActivitiesTable.id, id));
  const [after] = await tx.select().from(crmActivitiesTable)
    .where(eq(crmActivitiesTable.id, id)).limit(1);
  if (!after) throw new Error("Encrypted backfill row disappeared during verification.");
  assertRoundTrip(before as ValueRow, after as ValueRow, fields);
}

async function updateCallHistory(tx: Transaction, id: number): Promise<void> {
  const [before] = await tx.select().from(callHistoryTable)
    .where(eq(callHistoryTable.id, id)).limit(1);
  if (!before) return;
  const fields = [
    "callerName", "recipientNumber", "transcript", "summary", "recordingUrl",
    "notes", "contactSnapshotJson", "transcriptEventsJson", "connectionQualityJson",
  ];
  await tx.update(callHistoryTable).set(withCallHistoryIndexes({
    callerName: before.callerName,
    recipientNumber: before.recipientNumber,
    transcript: before.transcript,
    summary: before.summary,
    recordingUrl: before.recordingUrl,
    notes: before.notes,
    contactSnapshotJson: before.contactSnapshotJson,
    transcriptEventsJson: before.transcriptEventsJson,
    connectionQualityJson: before.connectionQualityJson,
  })).where(eq(callHistoryTable.id, id));
  const [after] = await tx.select().from(callHistoryTable)
    .where(eq(callHistoryTable.id, id)).limit(1);
  if (!after) throw new Error("Encrypted backfill row disappeared during verification.");
  assertRoundTrip(before as ValueRow, after as ValueRow, fields);
}

async function updateVoicemail(tx: Transaction, id: number): Promise<void> {
  const [before] = await tx.select().from(voicemailsTable)
    .where(eq(voicemailsTable.id, id)).limit(1);
  if (!before) return;
  const fields = ["fromNumber", "fromName", "recordingUrl", "transcript", "summary"];
  await tx.update(voicemailsTable).set({
    fromNumber: before.fromNumber,
    fromName: before.fromName,
    recordingUrl: before.recordingUrl,
    transcript: before.transcript,
    summary: before.summary,
  }).where(eq(voicemailsTable.id, id));
  const [after] = await tx.select().from(voicemailsTable)
    .where(eq(voicemailsTable.id, id)).limit(1);
  if (!after) throw new Error("Encrypted backfill row disappeared during verification.");
  assertRoundTrip(before as ValueRow, after as ValueRow, fields);
}

async function updatePabloCall(tx: Transaction, id: number): Promise<void> {
  const [before] = await tx.select().from(pabloCallSessionsTable)
    .where(eq(pabloCallSessionsTable.id, id)).limit(1);
  if (!before) return;
  const fields = ["callerNumber", "callerName", "conversationJson", "extractedInfoJson"];
  await tx.update(pabloCallSessionsTable).set({
    callerNumber: before.callerNumber,
    callerName: before.callerName,
    conversationJson: before.conversationJson,
    extractedInfoJson: before.extractedInfoJson,
  }).where(eq(pabloCallSessionsTable.id, id));
  const [after] = await tx.select().from(pabloCallSessionsTable)
    .where(eq(pabloCallSessionsTable.id, id)).limit(1);
  if (!after) throw new Error("Encrypted backfill row disappeared during verification.");
  assertRoundTrip(before as ValueRow, after as ValueRow, fields);
}

async function updateEncryptedFields(
  tx: Transaction,
  table: any,
  id: number,
  fields: string[],
): Promise<void> {
  const idColumn = table.id;
  const [before] = await tx.select().from(table).where(eq(idColumn, id)).limit(1);
  if (!before) return;
  const values = Object.fromEntries(fields.map((field) => [field, (before as ValueRow)[field]]));
  await tx.update(table).set(values).where(eq(idColumn, id));
  const [after] = await tx.select().from(table).where(eq(idColumn, id)).limit(1);
  if (!after) throw new Error("Encrypted backfill row disappeared during verification.");
  assertRoundTrip(before as ValueRow, after as ValueRow, fields);
}

const backfillTables: BackfillTable[] = [
  {
    name: "contacts",
    table: "contacts",
    predicate: sql`(
      (name <> '' AND name NOT LIKE 'app:v2:%')
      OR (email <> '' AND email NOT LIKE 'app:v2:%')
      OR (phone <> '' AND phone NOT LIKE 'app:v2:%')
      OR (address <> '' AND address NOT LIKE 'app:v2:%')
      OR (age <> '' AND age NOT LIKE 'app:v2:%')
      OR (ethnicity <> '' AND ethnicity NOT LIKE 'app:v2:%')
      OR (hometown <> '' AND hometown NOT LIKE 'app:v2:%')
      OR (timezone <> '' AND timezone NOT LIKE 'app:v2:%')
      OR (kids <> '' AND kids NOT LIKE 'app:v2:%')
      OR (bio <> '' AND bio NOT LIKE 'app:v2:%')
      OR (company <> '' AND company NOT LIKE 'app:v2:%')
      OR (email <> '' AND email_index IS NULL)
      OR (phone <> '' AND phone_index IS NULL)
    )`,
    update: backfillContactRowInTransaction,
  },
  {
    name: "contact_interactions",
    table: "contact_interactions",
    predicate: sql`note IS NOT NULL AND note <> '' AND note NOT LIKE 'app:v2:%'`,
    update: updateContactInteraction,
  },
  {
    name: "lead_imports",
    table: "lead_imports",
    predicate: sql`errors_json IS NOT NULL AND errors_json <> '' AND errors_json NOT LIKE 'app:v2:%'`,
    update: updateLeadImport,
  },
  {
    name: "lead_records",
    table: "lead_records",
    predicate: sql`(
      (name <> '' AND name NOT LIKE 'app:v2:%')
      OR (phone <> '' AND phone NOT LIKE 'app:v2:%')
      OR (email <> '' AND email NOT LIKE 'app:v2:%')
      OR (company <> '' AND company NOT LIKE 'app:v2:%')
      OR (job_title <> '' AND job_title NOT LIKE 'app:v2:%')
      OR (pablo_notes_json IS NOT NULL AND pablo_notes_json <> '' AND pablo_notes_json NOT LIKE 'app:v2:%')
      OR (
        custom_fields_json IS NOT NULL
        AND custom_fields_json <> '{}'::jsonb
        AND NOT (
          jsonb_typeof(custom_fields_json) = 'string'
          AND custom_fields_json #>> '{}' LIKE 'app:v2:%'
        )
      )
      OR (email <> '' AND email_index IS NULL)
      OR (phone <> '' AND phone_index IS NULL)
    )`,
    update: updateLead,
  },
  {
    name: "lead_notes",
    table: "lead_notes",
    predicate: sql`note IS NOT NULL AND note <> '' AND note NOT LIKE 'app:v2:%'`,
    update: updateLeadNote,
  },
  {
    name: "crm_activities",
    table: "crm_activities",
    predicate: sql`(
      (phone <> '' AND phone NOT LIKE 'app:v2:%')
      OR (contact_name IS NOT NULL AND contact_name <> '' AND contact_name NOT LIKE 'app:v2:%')
      OR (body IS NOT NULL AND body <> '' AND body NOT LIKE 'app:v2:%')
      OR (summary IS NOT NULL AND summary <> '' AND summary NOT LIKE 'app:v2:%')
      OR (recording_url IS NOT NULL AND recording_url <> '' AND recording_url NOT LIKE 'app:v2:%')
      OR (phone <> '' AND phone_index IS NULL)
    )`,
    update: updateActivity,
  },
  {
    name: "call_history",
    table: "call_history",
    predicate: sql`(
      (caller_name IS NOT NULL AND caller_name <> '' AND caller_name NOT LIKE 'app:v2:%')
      OR (recipient_number <> '' AND recipient_number NOT LIKE 'app:v2:%')
      OR (transcript IS NOT NULL AND transcript <> '' AND transcript NOT LIKE 'app:v2:%')
      OR (summary IS NOT NULL AND summary <> '' AND summary NOT LIKE 'app:v2:%')
      OR (recording_url IS NOT NULL AND recording_url <> '' AND recording_url NOT LIKE 'app:v2:%')
      OR (notes IS NOT NULL AND notes <> '' AND notes NOT LIKE 'app:v2:%')
      OR (contact_snapshot_json IS NOT NULL AND contact_snapshot_json <> '' AND contact_snapshot_json NOT LIKE 'app:v2:%')
      OR (transcript_events_json IS NOT NULL AND transcript_events_json <> '' AND transcript_events_json NOT LIKE 'app:v2:%')
      OR (connection_quality_json IS NOT NULL AND connection_quality_json <> '' AND connection_quality_json NOT LIKE 'app:v2:%')
      OR (recipient_number <> '' AND recipient_number_index IS NULL)
      OR (recording_url IS NOT NULL AND recording_url <> '' AND recording_url_index IS NULL)
    )`,
    update: updateCallHistory,
  },
  {
    name: "voicemails",
    table: "voicemails",
    predicate: sql`(
      (from_number <> '' AND from_number NOT LIKE 'app:v2:%')
      OR (from_name IS NOT NULL AND from_name <> '' AND from_name NOT LIKE 'app:v2:%')
      OR (recording_url IS NOT NULL AND recording_url <> '' AND recording_url NOT LIKE 'app:v2:%')
      OR (transcript IS NOT NULL AND transcript <> '' AND transcript NOT LIKE 'app:v2:%')
      OR (summary IS NOT NULL AND summary <> '' AND summary NOT LIKE 'app:v2:%')
    )`,
    update: updateVoicemail,
  },
  {
    name: "pablo_call_sessions",
    table: "pablo_call_sessions",
    predicate: sql`(
      (caller_number <> '' AND caller_number NOT LIKE 'app:v2:%')
      OR (caller_name IS NOT NULL AND caller_name <> '' AND caller_name NOT LIKE 'app:v2:%')
      OR (conversation_json <> '' AND conversation_json NOT LIKE 'app:v2:%')
      OR (extracted_info_json IS NOT NULL AND extracted_info_json <> '' AND extracted_info_json NOT LIKE 'app:v2:%')
    )`,
    update: updatePabloCall,
  },
  {
    name: "phone_numbers",
    table: "phone_numbers",
    predicate: sql`(
      (friendly_name IS NOT NULL AND friendly_name <> '' AND friendly_name NOT LIKE 'app:v2:%')
      OR (greeting IS NOT NULL AND greeting <> '' AND greeting NOT LIKE 'app:v2:%')
    )`,
    update: (tx, id) => updateEncryptedFields(tx, phoneNumbersTable, id, ["friendlyName", "greeting"]),
  },
  {
    name: "secretary_config",
    table: "secretary_config",
    predicate: sql`(
      (qualification_questions IS NOT NULL AND qualification_questions <> '' AND qualification_questions NOT LIKE 'app:v2:%')
      OR (transfer_routing IS NOT NULL AND transfer_routing <> '' AND transfer_routing NOT LIKE 'app:v2:%')
      OR (outbound_script IS NOT NULL AND outbound_script <> '' AND outbound_script NOT LIKE 'app:v2:%')
      OR (outbound_schedule IS NOT NULL AND outbound_schedule <> '' AND outbound_schedule NOT LIKE 'app:v2:%')
      OR (inbound_did IS NOT NULL AND inbound_did <> '' AND inbound_did NOT LIKE 'app:v2:%')
      OR (outbound_did IS NOT NULL AND outbound_did <> '' AND outbound_did NOT LIKE 'app:v2:%')
      OR (screening_script IS NOT NULL AND screening_script <> '' AND screening_script NOT LIKE 'app:v2:%')
    )`,
    update: (tx, id) => updateEncryptedFields(tx, secretaryConfigTable, id, [
      "qualificationQuestions", "transferRouting", "outboundScript", "outboundSchedule",
      "inboundDid", "outboundDid", "screeningScript",
    ]),
  },
  {
    name: "dialing_sessions",
    table: "dialing_sessions",
    predicate: sql`(
      (queue_json IS NOT NULL AND queue_json <> '' AND queue_json NOT LIKE 'app:v2:%')
      OR (settings_json IS NOT NULL AND settings_json <> '' AND settings_json NOT LIKE 'app:v2:%')
    )`,
    update: (tx, id) => updateEncryptedFields(tx, dialingSessionsTable, id, ["queueJson", "settingsJson"]),
  },
  {
    name: "conference_rooms",
    table: "conference_rooms",
    predicate: sql`participants_json IS NOT NULL AND participants_json <> '' AND participants_json NOT LIKE 'app:v2:%'`,
    update: (tx, id) => updateEncryptedFields(tx, conferenceRoomsTable, id, ["participantsJson"]),
  },
  {
    name: "pablo_outbound_campaigns",
    table: "pablo_outbound_campaigns",
    predicate: sql`(
      (name <> '' AND name NOT LIKE 'app:v2:%')
      OR (script <> '' AND script NOT LIKE 'app:v2:%')
      OR (leads_json <> '' AND leads_json NOT LIKE 'app:v2:%')
      OR (schedule_json IS NOT NULL AND schedule_json <> '' AND schedule_json NOT LIKE 'app:v2:%')
    )`,
    update: (tx, id) => updateEncryptedFields(tx, pabloOutboundCampaignsTable, id, [
      "name", "script", "leadsJson", "scheduleJson",
    ]),
  },
  {
    name: "call_center_agents",
    table: "call_center_agents",
    predicate: sql`(
      (name <> '' AND name NOT LIKE 'app:v2:%')
      OR (phone <> '' AND phone NOT LIKE 'app:v2:%')
      OR (email IS NOT NULL AND email <> '' AND email NOT LIKE 'app:v2:%')
    )`,
    update: (tx, id) => updateEncryptedFields(tx, callCenterAgentsTable, id, ["name", "phone", "email"]),
  },
  {
    name: "inbound_screenings",
    table: "inbound_screenings",
    predicate: sql`(
      (caller_number <> '' AND caller_number NOT LIKE 'app:v2:%')
      OR (caller_name IS NOT NULL AND caller_name <> '' AND caller_name NOT LIKE 'app:v2:%')
      OR (transferred_to_phone IS NOT NULL AND transferred_to_phone <> '' AND transferred_to_phone NOT LIKE 'app:v2:%')
      OR (summary IS NOT NULL AND summary <> '' AND summary NOT LIKE 'app:v2:%')
      OR (extracted_data IS NOT NULL AND extracted_data <> '' AND extracted_data NOT LIKE 'app:v2:%')
    )`,
    update: (tx, id) => updateEncryptedFields(tx, inboundScreeningsTable, id, [
      "callerNumber", "callerName", "transferredToPhone", "summary", "extractedData",
    ]),
  },
];

async function findMissingSchemaColumns(): Promise<string[]> {
  const expectedRows = requiredColumns.map(([table, column, dataType]) =>
    sql`(${table}, ${column}, ${dataType})`,
  );
  const result = await db.execute(sql`
    WITH required(table_name, column_name, data_type) AS (
      VALUES ${sql.join(expectedRows, sql`, `)}
    )
    SELECT required.table_name, required.column_name
    FROM required
    LEFT JOIN information_schema.columns actual
      ON actual.table_schema = 'public'
      AND actual.table_name = required.table_name
      AND actual.column_name = required.column_name
      AND actual.data_type = required.data_type
    WHERE actual.column_name IS NULL
    ORDER BY required.table_name, required.column_name
  `);
  return rows(result).map((row) => `${String(row.table_name)}.${String(row.column_name)}`);
}

async function assertBackfillReady(): Promise<void> {
  validateAppDataKeyring();
  const missing = await findMissingSchemaColumns();
  if (missing.length) {
    throw new Error("Required production schema columns are missing or have incompatible types.");
  }
}

export async function getCrmPhoneBackfillStatus(): Promise<{
  ready: boolean;
  missingColumns: string[];
  legacyRowsByTable: Record<string, number>;
}> {
  validateAppDataKeyring();
  const missingColumns = await findMissingSchemaColumns();
  if (missingColumns.length) {
    return { ready: false, missingColumns, legacyRowsByTable: {} };
  }
  const counts = await Promise.all(
    backfillTables.map(async (handler) => [
      handler.name,
      await countMatching(handler.table, handler.predicate),
    ] as const),
  );
  return {
    ready: true,
    missingColumns: [],
    legacyRowsByTable: Object.fromEntries(counts),
  };
}

function assertProductionExecutionAllowed(): void {
  if (
    process.env.NODE_ENV !== "production" ||
    process.env.CRM_PHONE_BACKFILL_ENABLED !== "1"
  ) {
    throw new Error("Production backfill is disabled in this environment.");
  }
}

export async function runCrmPhoneBackfillBatch(): Promise<{
  processedByTable: Record<string, number>;
  processedTotal: number;
  remainingByTable: Record<string, number>;
}> {
  assertProductionExecutionAllowed();
  await assertBackfillReady();

  let remainingBudget = BACKFILL_BATCH_SIZE;
  const processedByTable: Record<string, number> = {};

  for (const handler of backfillTables) {
    if (remainingBudget <= 0) break;
    const processed = await db.transaction(async (tx) => {
      const ids = await findIds(tx, handler.table, handler.predicate, remainingBudget);
      for (const id of ids) await handler.update(tx, id);
      return ids.length;
    });
    processedByTable[handler.name] = processed;
    remainingBudget -= processed;
  }

  const counts = await Promise.all(
    backfillTables.map(async (handler) => [
      handler.name,
      await countMatching(handler.table, handler.predicate),
    ] as const),
  );
  const remainingByTable = Object.fromEntries(counts);
  return {
    processedByTable,
    processedTotal: Object.values(processedByTable).reduce((sum, count) => sum + count, 0),
    remainingByTable,
  };
}

export const CRM_PHONE_BACKFILL_CONFIRMATION = CONFIRMATION_PHRASE;

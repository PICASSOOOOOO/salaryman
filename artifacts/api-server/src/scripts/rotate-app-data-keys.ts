import { pool } from "@workspace/db";
import {
  decryptAppData,
  encryptAppData,
  getAppDataActiveKeyId,
  isAppDataEnvelope,
} from "@workspace/db/app-data-crypto";
import * as schema from "@workspace/db/schema";
import { getTableConfig } from "drizzle-orm/pg-core";
import { getAppDataColumnMetadata } from "@workspace/db";
import {
  decryptStoredUserText,
  encryptStoredUserText,
  pabloMemoryCryptoContext,
} from "../lib/user-data-text-crypto";
import { platformWebhookSecretContext } from "../lib/platform-webhook-crypto";
import {
  decryptSocialCredentials,
  encryptSocialCredentials,
} from "../lib/social-credentials-crypto";
import { decryptCredentialsWithMetadata, encryptCredentials } from "../lib/bot-crypto";
import {
  encryptPlatformAppCredentials,
  readPlatformAppConfigCredentials,
} from "../lib/platform-app-credentials-crypto";
import { pathToFileURL } from "node:url";

type RotationKind = "text" | "integer" | "json";
type EncryptedField = { name: string; context: string; kind: RotationKind };
type EncryptedTable = { name: string; schema?: string; fields: EncryptedField[] };

const SAFE_IDENTIFIER = /^[a-z_][a-z0-9_]*$/;
const ENVELOPE_PATTERN = "^app:v2:[A-Za-z0-9_-]{1,32}:[A-Za-z0-9_-]{16}:[A-Za-z0-9_-]{22}:[A-Za-z0-9_-]*$";
const DEFAULT_BATCH_SIZE = 100;
const MAX_BATCH_SIZE = 500;

function quoteIdentifier(identifier: string): string {
  if (!SAFE_IDENTIFIER.test(identifier)) throw new Error("Unsafe database identifier in rotation registry");
  return `"${identifier}"`;
}

export function discoverEncryptedTables(): EncryptedTable[] {
  const tables = new Map<string, EncryptedTable>();
  for (const value of Object.values(schema)) {
    if (!value || typeof value !== "object") continue;
    try {
      const config = getTableConfig(value as Parameters<typeof getTableConfig>[0]);
      const fields = config.columns.flatMap((column) => {
        const metadata = getAppDataColumnMetadata(column);
        return metadata ? [{ name: column.name, ...metadata }] : [];
      });
      if (!fields.length) continue;
      const key = `${config.schema ?? "public"}.${config.name}`;
      tables.set(key, { name: config.name, schema: config.schema ?? "public", fields });
    } catch {
      // Schema exports also include insert schemas and enums. Only Drizzle tables
      // with explicitly registered encrypted columns enter the rotation plan.
    }
  }
  return [...tables.values()].sort((a, b) =>
    `${a.schema}.${a.name}`.localeCompare(`${b.schema}.${b.name}`),
  );
}

function tableSql(table: EncryptedTable): string {
  return `${quoteIdentifier(table.schema ?? "public")}.${quoteIdentifier(table.name)}`;
}

function staleFieldSql(field: EncryptedField, activeKeyParam: string): string {
  const column = quoteIdentifier(field.name);
  if (field.kind === "json") {
    const value = `(${column} #>> '{}')`;
    return `(${column} IS NOT NULL AND jsonb_typeof(${column}) <> 'null' AND NOT (jsonb_typeof(${column}) = 'string' AND ${value} ~ '${ENVELOPE_PATTERN}' AND split_part(${value}, ':', 3) = ${activeKeyParam}))`;
  }
  return `(${column} IS NOT NULL AND NOT (${column} ~ '${ENVELOPE_PATTERN}' AND split_part(${column}, ':', 3) = ${activeKeyParam}))`;
}

export function encodeForRotation(value: unknown, field: EncryptedField): string | null {
  if (value === null || value === undefined) return null;

  if (field.kind !== "json" && typeof value !== "string" && typeof value !== "number") {
    throw new Error("Unexpected stored value type in rotation registry");
  }
  const stored = field.kind === "json" ? value : String(value);
  if (typeof stored === "string" && isAppDataEnvelope(stored)) {
    const decrypted = decryptAppData(stored, field.context);
    return decrypted.needsReEncryption ? encryptAppData(decrypted.plaintext, field.context) : null;
  }

  const plaintext = field.kind === "json" ? JSON.stringify(stored) : String(stored);
  if (plaintext === undefined) throw new Error("Unsupported JSON value in rotation registry");
  return encryptAppData(plaintext, field.context);
}

function parseOptions(args: string[]) {
  const batchArg = args.find((arg) => arg.startsWith("--batch-size="));
  const batchSize = batchArg ? Number(batchArg.slice("--batch-size=".length)) : DEFAULT_BATCH_SIZE;
  if (!Number.isInteger(batchSize) || batchSize < 1 || batchSize > MAX_BATCH_SIZE) {
    throw new Error(`Batch size must be between 1 and ${MAX_BATCH_SIZE}`);
  }
  return { apply: args.includes("--apply"), batchSize };
}

async function countStaleRows(table: EncryptedTable, activeKeyId: string): Promise<number> {
  const predicates = table.fields.map((field) => staleFieldSql(field, "$1"));
  const result = await pool.query<{ count: string }>(
    `SELECT count(*)::text AS count FROM ${tableSql(table)} WHERE ${predicates.join(" OR ")}`,
    [activeKeyId],
  );
  return Number(result.rows[0]?.count ?? 0);
}

async function rotateTable(table: EncryptedTable, activeKeyId: string, batchSize: number): Promise<number> {
  let rotatedRows = 0;
  const tableName = tableSql(table);
  const selectionFields = table.fields
    .map((field, index) => `${quoteIdentifier(field.name)} AS ${quoteIdentifier(`field_${index}`)}`)
    .join(", ");
  const stalePredicate = table.fields.map((field) => staleFieldSql(field, "$2")).join(" OR ");

  for (;;) {
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const selected = await client.query<Record<string, unknown>>(
        `SELECT ctid::text AS "__row_ctid", ${selectionFields} FROM ${tableName} WHERE ${stalePredicate} ORDER BY ctid LIMIT $1 FOR UPDATE SKIP LOCKED`,
        [batchSize, activeKeyId],
      );
      if (selected.rows.length === 0) {
        await client.query("COMMIT");
        break;
      }

      for (const row of selected.rows) {
        const assignments: string[] = [];
        const values: unknown[] = [];
        for (const [index, field] of table.fields.entries()) {
          const value = encodeForRotation(row[`field_${index}`], field);
          if (value === null) continue;
          values.push(field.kind === "json" ? JSON.stringify(value) : value);
          assignments.push(
            `${quoteIdentifier(field.name)} = $${values.length}${field.kind === "json" ? "::jsonb" : ""}`,
          );
        }
        if (!assignments.length) continue;
        values.push(row.__row_ctid);
        const update = await client.query(
          `UPDATE ${tableName} SET ${assignments.join(", ")} WHERE ctid = $${values.length}::tid`,
          values,
        );
        rotatedRows += update.rowCount ?? 0;
      }
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK").catch(() => undefined);
      throw error;
    } finally {
      client.release();
    }
  }
  return rotatedRows;
}

type ManualValue = { value: unknown; jsonb?: boolean };
type ManualRow = Record<string, unknown> & { id: number };

async function rotateManualTable<T extends ManualRow>(
  table: string,
  fields: string[],
  staleWhere: string,
  activeKeyId: string,
  batchSize: number,
  transform: (row: T) => Record<string, ManualValue>,
): Promise<number> {
  const tableName = `${quoteIdentifier("public")}.${quoteIdentifier(table)}`;
  const selectFields = fields.map(quoteIdentifier).join(", ");
  let rotatedRows = 0;

  for (;;) {
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const selected = await client.query<T>(
        `SELECT ${selectFields} FROM ${tableName} WHERE ${staleWhere} ORDER BY id LIMIT $1 FOR UPDATE SKIP LOCKED`,
        [batchSize, activeKeyId],
      );
      if (selected.rows.length === 0) {
        await client.query("COMMIT");
        break;
      }

      for (const row of selected.rows) {
        const updates = transform(row);
        const values: unknown[] = [];
        const assignments = Object.entries(updates).map(([column, item]) => {
          values.push(item.jsonb ? JSON.stringify(item.value) : item.value);
          return `${quoteIdentifier(column)} = $${values.length}${item.jsonb ? "::jsonb" : ""}`;
        });
        if (!assignments.length) {
          throw new Error("Rotation selected a row that did not require re-encryption");
        }
        values.push(row.id);
        const result = await client.query(
          `UPDATE ${tableName} SET ${assignments.join(", ")} WHERE id = $${values.length}`,
          values,
        );
        rotatedRows += result.rowCount ?? 0;
      }
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK").catch(() => undefined);
      throw error;
    } finally {
      client.release();
    }
  }
  return rotatedRows;
}

function staleTextField(column: string, activeKeyParam = "$2"): string {
  const field = quoteIdentifier(column);
  return `(${field} IS NOT NULL AND ${field} <> '' AND NOT (${field} ~ '${ENVELOPE_PATTERN}' AND split_part(${field}, ':', 3) = ${activeKeyParam}))`;
}

async function rotateLegacyUserMemory(activeKeyId: string, batchSize: number) {
  const stale = staleTextField("content");
  return rotateManualTable(
    "pablo_memories",
    ["id", "user_id", "source", "content"],
    stale,
    activeKeyId,
    batchSize,
    (row): Record<string, ManualValue> => {
      const context = pabloMemoryCryptoContext(String(row.user_id), String(row.source));
      const decoded = decryptStoredUserText(String(row.content), context);
      return decoded.needsReEncryption
        ? { content: { value: encryptStoredUserText(decoded.text, context) } }
        : {};
    },
  );
}

function socialCredentialsStaleSql(activeKeyParam: string) {
  const credentials = quoteIdentifier("credentials");
  const data = `(${credentials} ->> 'data')`;
  return `(${credentials} IS NOT NULL AND jsonb_typeof(${credentials}) = 'object' AND jsonb_object_length(${credentials}) > 0 AND NOT (${credentials} ->> '__socialCredentials' = 'v2' AND ${data} ~ '${ENVELOPE_PATTERN}' AND split_part(${data}, ':', 3) = ${activeKeyParam}))`;
}

async function rotateLegacySocialCredentials(activeKeyId: string, batchSize: number) {
  const stale = socialCredentialsStaleSql("$2");
  return rotateManualTable(
    "social_connections",
    ["id", "user_id", "provider", "credentials"],
    stale,
    activeKeyId,
    batchSize,
    (row): Record<string, ManualValue> => {
      const userId = String(row.user_id);
      const provider = String(row.provider);
      const decoded = decryptSocialCredentials(
        row.credentials as Record<string, string>,
        userId,
        provider,
      );
      return decoded.needsEncryption
        ? {
            credentials: {
              value: encryptSocialCredentials(decoded.credentials, userId, provider),
              jsonb: true,
            },
          }
        : {};
    },
  );
}

function rotateCredentialFields(row: Record<string, unknown>, columns: string[]) {
  const updates: Record<string, ManualValue> = {};
  for (const column of columns) {
    const stored = row[column];
    if (typeof stored !== "string" || !stored) continue;
    const decoded = decryptCredentialsWithMetadata(stored);
    if (decoded.needsReEncryption) {
      updates[column] = { value: encryptCredentials(decoded.plaintext) };
    }
  }
  return updates;
}

async function rotateLegacyBrokerCredentials(activeKeyId: string, batchSize: number) {
  const columns = ["encrypted_access_token", "encrypted_refresh_token"];
  const stale = columns.map((column) => staleTextField(column)).join(" OR ");
  const accounts = await rotateManualTable(
    "bot_trading_accounts",
    ["id", ...columns],
    stale,
    activeKeyId,
    batchSize,
    (row) => rotateCredentialFields(row, columns),
  );
  const brokerColumns = [
    "encrypted_credentials",
    "encrypted_access_token",
    "encrypted_refresh_token",
  ];
  const brokerStale = brokerColumns.map((column) => staleTextField(column)).join(" OR ");
  const connections = await rotateManualTable(
    "bot_broker_connections",
    ["id", ...brokerColumns],
    brokerStale,
    activeKeyId,
    batchSize,
    (row) => rotateCredentialFields(row, brokerColumns),
  );
  return accounts + connections;
}

async function countLegacyBrokerCredentials(activeKeyId: string) {
  const accountCount = await countManualRows(
    "bot_trading_accounts",
    [
      staleTextField("encrypted_access_token", "$1"),
      staleTextField("encrypted_refresh_token", "$1"),
    ].join(" OR "),
    activeKeyId,
  );
  const connectionCount = await countManualRows(
    "bot_broker_connections",
    [
      staleTextField("encrypted_credentials", "$1"),
      staleTextField("encrypted_access_token", "$1"),
      staleTextField("encrypted_refresh_token", "$1"),
    ].join(" OR "),
    activeKeyId,
  );
  return accountCount + connectionCount;
}

function platformCredentialsStaleSql(activeKeyParam: string) {
  const config = quoteIdentifier("config");
  const credentials = `(${config} -> 'credentials')`;
  const data = `(${credentials} ->> 'data')`;
  return `(${config} IS NOT NULL AND ${config} ? 'credentials' AND jsonb_typeof(${credentials}) = 'object' AND jsonb_object_length(${credentials}) > 0 AND NOT (${credentials} ->> '__platformCredentials' = 'v2' AND ${data} ~ '${ENVELOPE_PATTERN}' AND split_part(${data}, ':', 3) = ${activeKeyParam}))`;
}

async function rotateLegacyPlatformCredentials(activeKeyId: string, batchSize: number) {
  const stale = platformCredentialsStaleSql("$2");
  return rotateManualTable(
    "platform_connected_apps",
    ["id", "org_id", "app_slug", "config"],
    stale,
    activeKeyId,
    batchSize,
    (row): Record<string, ManualValue> => {
      const orgId = String(row.org_id);
      const appSlug = String(row.app_slug);
      const decoded = readPlatformAppConfigCredentials(row.config, orgId, appSlug);
      if (!decoded.needsReEncryption) return {};
      const priorConfig = row.config && typeof row.config === "object" && !Array.isArray(row.config)
        ? row.config as Record<string, unknown>
        : {};
      return {
        config: {
          value: {
            ...priorConfig,
            credentials: encryptPlatformAppCredentials(decoded.credentials, orgId, appSlug),
          },
          jsonb: true,
        },
      };
    },
  );
}

async function rotateLegacyWebhookSecrets(activeKeyId: string, batchSize: number) {
  return rotateManualTable(
    "platform_webhooks",
    ["id", "org_id", "secret"],
    staleTextField("secret"),
    activeKeyId,
    batchSize,
    (row): Record<string, ManualValue> => {
      if (typeof row.secret !== "string") return {};
      const context = platformWebhookSecretContext(String(row.org_id), row.id);
      const decoded = decryptStoredUserText(row.secret, context);
      return decoded.needsReEncryption
        ? { secret: { value: encryptStoredUserText(decoded.text, context) } }
        : {};
    },
  );
}

async function main() {
  const { apply, batchSize } = parseOptions(process.argv.slice(2));
  const activeKeyId = getAppDataActiveKeyId();
  const tables = discoverEncryptedTables();
  if (!tables.length) throw new Error("No encrypted application-data columns were found");

  console.log(`[Key rotation] ${apply ? "Applying" : "Dry run"}; active key id=${activeKeyId}; batch size=${batchSize}`);
  let total = 0;
  for (const table of tables) {
    if (apply) {
      const count = await rotateTable(table, activeKeyId, batchSize);
      if (count > 0) console.log(`[Key rotation] ${table.name}: re-encrypted ${count} rows`);
      total += count;
    } else {
      const count = await countStaleRows(table, activeKeyId);
      if (count > 0) console.log(`[Key rotation] ${table.name}: ${count} rows need re-encryption`);
      total += count;
    }
  }
  const manualBackfills = [
    ["pablo_memories", () => apply ? rotateLegacyUserMemory(activeKeyId, batchSize) : countManualRows("pablo_memories", staleTextField("content", "$1"), activeKeyId)],
    ["social_connections", () => apply ? rotateLegacySocialCredentials(activeKeyId, batchSize) : countManualRows("social_connections", socialCredentialsStaleSql("$1"), activeKeyId)],
    ["broker tokens and credentials", () => apply
      ? rotateLegacyBrokerCredentials(activeKeyId, batchSize)
      : countLegacyBrokerCredentials(activeKeyId)],
    ["platform_connected_apps", () => apply
      ? rotateLegacyPlatformCredentials(activeKeyId, batchSize)
      : countManualRows("platform_connected_apps", platformCredentialsStaleSql("$1"), activeKeyId)],
    ["platform_webhooks", () => apply
      ? rotateLegacyWebhookSecrets(activeKeyId, batchSize)
      : countManualRows("platform_webhooks", staleTextField("secret", "$1"), activeKeyId)],
  ] as const;
  for (const [label, rotate] of manualBackfills) {
    const count = await rotate();
    if (count > 0) console.log(`[Key rotation] ${label}: ${apply ? "re-encrypted" : "found"} ${count} rows`);
    total += count;
  }
  console.log(`[Key rotation] ${apply ? "Re-encrypted" : "Found"} ${total} rows; previous keys remain configured for reads.`);
}

async function countManualRows(table: string, staleWhere: string, activeKeyId: string): Promise<number> {
  const result = await pool.query<{ count: string }>(
    `SELECT count(*)::text AS count FROM ${quoteIdentifier("public")}.${quoteIdentifier(table)} WHERE ${staleWhere}`,
    [activeKeyId],
  );
  return Number(result.rows[0]?.count ?? 0);
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  main()
    .catch(() => {
      console.error("[Key rotation] Stopped without logging row data or secret values.");
      process.exitCode = 1;
    })
    .finally(async () => {
      await pool.end();
    });
}

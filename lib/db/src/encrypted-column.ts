import { customType } from "drizzle-orm/pg-core";
import {
  createAppDataBlindIndex,
  decryptAppData,
  encryptAppData,
  isAppDataEnvelope,
} from "./app-data-crypto";

export const APP_DATA_COLUMN_METADATA = Symbol.for("salaryman.appDataEncryptedColumn");

export type AppDataColumnMetadata = {
  context: string;
  kind: "text" | "integer" | "json";
};

function registerColumnMetadata<T>(
  builder: T,
  metadata: AppDataColumnMetadata,
): T {
  const config = (builder as { config: object }).config;
  Object.defineProperty(config, APP_DATA_COLUMN_METADATA, {
    value: metadata,
    enumerable: false,
  });
  return builder;
}

export function getAppDataColumnMetadata(column: unknown): AppDataColumnMetadata | undefined {
  if (!column || typeof column !== "object") return undefined;
  const config = (column as { config?: object }).config;
  if (!config) return undefined;
  return (config as Record<PropertyKey, unknown>)[APP_DATA_COLUMN_METADATA] as
    | AppDataColumnMetadata
    | undefined;
}

/**
 * Text fields encrypted transparently at the PostgreSQL driver boundary.
 * Versioned app envelopes are authenticated; legacy plaintext remains readable.
 */
export function encryptedTextColumn(columnName: string, context: string) {
  const encrypted = customType<{
    data: string;
    driverData: string;
  }>({
    dataType: () => "text",
    toDriver(value) {
      return value === null ? (null as unknown as string) : encryptAppData(value, context);
    },
    fromDriver(value) {
      if (value === null) return null as unknown as string;
      return isAppDataEnvelope(value)
        ? decryptAppData(value, context).plaintext
        : value;
    },
  });
  return registerColumnMetadata(encrypted(columnName), { context, kind: "text" });
}

/**
 * Integer values encrypted in a text column while retaining a numeric ORM type.
 * Legacy integer/text values remain readable until the guarded backfill runs.
 */
export function encryptedIntegerColumn(columnName: string, context: string) {
  const encrypted = customType<{
    data: number;
    driverData: string;
  }>({
    dataType: () => "text",
    toDriver(value) {
      if (value === null) return null as unknown as string;
      if (!Number.isSafeInteger(value)) throw new Error("Encrypted integer fields require a safe integer");
      return encryptAppData(String(value), context);
    },
    fromDriver(value) {
      if (value === null) return null as unknown as number;
      if (typeof value === "number" && Number.isSafeInteger(value)) return value;
      if (typeof value !== "string") throw new Error("Invalid stored integer value");
      const plaintext = value.startsWith("app:")
        ? decryptAppData(value, context).plaintext
        : value;
      if (!/^-?\d+$/.test(plaintext)) throw new Error("Invalid stored integer value");
      const parsed = Number(plaintext);
      if (!Number.isSafeInteger(parsed)) throw new Error("Stored integer is outside the safe range");
      return parsed;
    },
  });
  return registerColumnMetadata(encrypted(columnName), { context, kind: "integer" });
}

/**
 * JSON values encrypted inside a JSONB string scalar. This preserves the
 * existing JSONB column type and reads historic object-shaped values.
 */
export function encryptedJsonColumn<T>(
  columnName: string,
  context: string,
  columnType: "json" | "jsonb" = "jsonb",
) {
  const encrypted = customType<{
    data: T | null;
    driverData: unknown;
  }>({
    dataType: () => columnType,
    toDriver(value) {
      return value === null
        ? null
        : JSON.stringify(encryptAppData(JSON.stringify(value), context));
    },
    fromDriver(value) {
      if (value === null) return null;
      if (typeof value === "string" && isAppDataEnvelope(value)) {
        return JSON.parse(decryptAppData(value, context).plaintext) as T;
      }
      if (typeof value === "string") return JSON.parse(value) as T;
      return value as T;
    },
  });
  return registerColumnMetadata(encrypted(columnName), { context, kind: "json" });
}

/**
 * Stores a keyed exact-match index while returning no index material to callers.
 * Precomputed key-id candidates pass through unchanged for safe key rotation.
 */
export function blindIndexColumn(columnName: string, context: string) {
  const encrypted = customType<{
    data: string;
    driverData: string;
  }>({
    dataType: () => "varchar(100)",
    toDriver(value) {
      if (value === null) return null as unknown as string;
      if (/^[A-Za-z0-9_-]{1,32}:[a-f0-9]{64}$/.test(value)) return value;
      return createAppDataBlindIndex(value, context);
    },
    fromDriver() {
      return "";
    },
  });
  return encrypted(columnName);
}

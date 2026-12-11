import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import * as schema from "./schema";
import { getDatabaseSslLogLine, getDatabaseTlsOptions } from "./postgres-ssl";

const { Pool } = pg;

if (!process.env.DATABASE_URL) {
  throw new Error(
    "DATABASE_URL must be set. Did you forget to provision a database?",
  );
}

const databaseSslOptions = getDatabaseTlsOptions();
if (process.env.NODE_ENV !== "test") {
  console.log(getDatabaseSslLogLine());
}

export const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: databaseSslOptions,
});

pool.on("error", (err) => {
  console.error("[DB Pool] Unexpected error on idle client — connection will be retried automatically", err.message);
});

export const db = drizzle(pool, { schema });

export * from "./schema";
export {
  getDatabaseSslLogLine,
  getDatabaseTlsOptions,
  getDrizzleDatabaseCredentials,
  resolveDatabaseSslMode,
} from "./postgres-ssl";
export { APP_DATA_COLUMN_METADATA, getAppDataColumnMetadata } from "./encrypted-column";

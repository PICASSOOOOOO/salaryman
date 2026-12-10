import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import * as schema from "./schema";
import { getDatabaseTlsOptions } from "./postgres-ssl";

const { Pool } = pg;

if (!process.env.DATABASE_URL) {
  throw new Error(
    "DATABASE_URL must be set. Did you forget to provision a database?",
  );
}

export const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: getDatabaseTlsOptions(),
});

pool.on("error", (err) => {
  console.error("[DB Pool] Unexpected error on idle client — connection will be retried automatically", err.message);
});

export const db = drizzle(pool, { schema });

export * from "./schema";
export { getDatabaseTlsOptions } from "./postgres-ssl";

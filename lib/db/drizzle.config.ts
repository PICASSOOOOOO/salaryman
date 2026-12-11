import { defineConfig } from "drizzle-kit";
import path from "path";
import { getDrizzleDatabaseCredentials } from "./src/postgres-ssl";

if (!process.env.DATABASE_URL) {
  throw new Error("DATABASE_URL, ensure the database is provisioned");
}

export default defineConfig({
  schema: path.join(__dirname, "./src/schema/index.ts"),
  dialect: "postgresql",
  dbCredentials: getDrizzleDatabaseCredentials(process.env.DATABASE_URL),
});

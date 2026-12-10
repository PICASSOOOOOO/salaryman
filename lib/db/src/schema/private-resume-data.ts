import { pgTable, varchar, timestamp } from "drizzle-orm/pg-core";
import { encryptedJsonColumn, encryptedTextColumn } from "../encrypted-column";
import { usersTable } from "./auth";

export const privateResumeDataTable = pgTable("private_resume_data", {
  userId: varchar("user_id", { length: 255 })
    .primaryKey()
    .references(() => usersTable.id, { onDelete: "cascade" }),
  resumeBuilderData: encryptedJsonColumn<Record<string, unknown>>(
    "resume_builder_data",
    "private_resume_data.resume_builder_data",
  ),
  jobCommandResume: encryptedTextColumn(
    "job_command_resume",
    "private_resume_data.job_command_resume",
  ),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
});

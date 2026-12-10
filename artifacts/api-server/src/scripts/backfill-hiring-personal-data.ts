import { inArray, sql } from "drizzle-orm";
import {
  applicantsTable,
  db,
  employeePerformanceNotesTable,
  pool,
  staffTable,
} from "@workspace/db";

async function run(): Promise<void> {
  if (process.env.NODE_ENV === "production") {
    throw new Error("This script is development-only; production backfills require a separately approved process.");
  }
  const apply = process.argv.includes("--apply");
  const applicantsResult = await db.execute(sql`
    SELECT id FROM applicants
    WHERE name NOT LIKE 'app:v2:%'
       OR email NOT LIKE 'app:v2:%'
       OR resume_notes NOT LIKE 'app:v2:%'
    ORDER BY id
  `);
  const staffResult = await db.execute(sql`
    SELECT id FROM staff_members
    WHERE name NOT LIKE 'app:v2:%'
       OR email NOT LIKE 'app:v2:%'
       OR phone NOT LIKE 'app:v2:%'
       OR offboarding_notes NOT LIKE 'app:v2:%'
    ORDER BY id
  `);
  const notesResult = await db.execute(sql`
    SELECT id FROM employee_performance_notes
    WHERE note NOT LIKE 'app:v2:%'
    ORDER BY id
  `);
  const applicantIds = applicantsResult.rows.map((row) => Number((row as { id: number }).id));
  const staffIds = staffResult.rows.map((row) => Number((row as { id: number }).id));
  const noteIds = notesResult.rows.map((row) => Number((row as { id: number }).id));
  if (!apply) {
    console.log(`Dry run: ${applicantIds.length} applicant, ${staffIds.length} staff, and ${noteIds.length} personnel-note records need encryption.`);
    return;
  }

  const updated = await db.transaction(async (tx) => {
    const applicants = applicantIds.length ? await tx.select({
      id: applicantsTable.id,
      name: applicantsTable.name,
      email: applicantsTable.email,
      resumeNotes: applicantsTable.resumeNotes,
    }).from(applicantsTable).where(inArray(applicantsTable.id, applicantIds)).for("update") : [];
    const staff = staffIds.length ? await tx.select({
      id: staffTable.id,
      name: staffTable.name,
      email: staffTable.email,
      phone: staffTable.phone,
      offboardingNotes: staffTable.offboardingNotes,
    }).from(staffTable).where(inArray(staffTable.id, staffIds)).for("update") : [];
    const notes = noteIds.length ? await tx.select({
      id: employeePerformanceNotesTable.id,
      note: employeePerformanceNotesTable.note,
    }).from(employeePerformanceNotesTable)
      .where(inArray(employeePerformanceNotesTable.id, noteIds)).for("update") : [];

    for (const row of applicants) {
      await tx.update(applicantsTable).set({
        name: row.name,
        email: row.email,
        resumeNotes: row.resumeNotes,
      }).where(sql`${applicantsTable.id} = ${row.id}`);
    }
    for (const row of staff) {
      await tx.update(staffTable).set({
        name: row.name,
        email: row.email,
        phone: row.phone,
        offboardingNotes: row.offboardingNotes,
      }).where(sql`${staffTable.id} = ${row.id}`);
    }
    for (const row of notes) {
      await tx.update(employeePerformanceNotesTable).set({ note: row.note })
        .where(sql`${employeePerformanceNotesTable.id} = ${row.id}`);
    }
    return { applicants: applicants.length, staff: staff.length, notes: notes.length };
  });
  console.log(`Encrypted ${updated.applicants} applicant, ${updated.staff} staff, and ${updated.notes} personnel-note records.`);
}

run()
  .catch((error: unknown) => {
    console.error("Hiring personal-data backfill stopped safely; no record values were logged.", error instanceof Error ? error.name : "UnknownError");
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });

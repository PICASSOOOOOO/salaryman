ALTER TABLE "users" ALTER COLUMN "email" TYPE text;
ALTER TABLE "users" ADD COLUMN "email_index" varchar(100);

CREATE UNIQUE INDEX "users_email_index_unique_idx"
  ON "users" USING btree ("email_index")
  WHERE "email_index" IS NOT NULL;

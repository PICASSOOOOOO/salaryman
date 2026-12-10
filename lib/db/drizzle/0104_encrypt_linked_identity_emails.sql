ALTER TABLE "account_identities" ALTER COLUMN "provider_email" TYPE text;
ALTER TABLE "account_identities" ADD COLUMN "provider_email_index" varchar(100);

DROP INDEX "account_identities_provider_email_unique_idx";
CREATE UNIQUE INDEX "account_identities_provider_email_unique_idx"
  ON "account_identities" USING btree ("provider_email_index")
  WHERE "provider_email_index" IS NOT NULL;

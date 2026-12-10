ALTER TABLE "subscribers" ALTER COLUMN "email" TYPE text;
ALTER TABLE "subscribers" ADD COLUMN "email_index" varchar(100);
DROP INDEX IF EXISTS "subscribers_email_unique";
CREATE UNIQUE INDEX "subscribers_email_index_unique_idx"
  ON "subscribers" USING btree ("email_index")
  WHERE "email_index" IS NOT NULL;

ALTER TABLE "feature_trials" ALTER COLUMN "email" TYPE text;
ALTER TABLE "feature_trials" ADD COLUMN "email_index" varchar(100);
DROP INDEX IF EXISTS "idx_feature_trials_email_feature";
CREATE UNIQUE INDEX "idx_feature_trials_email_feature"
  ON "feature_trials" USING btree ("email_index", "feature_key")
  WHERE "email_index" IS NOT NULL;

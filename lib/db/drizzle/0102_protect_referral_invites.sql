BEGIN;

ALTER TABLE "referral_invites"
  ADD COLUMN "target_email_index" varchar(100),
  ADD COLUMN "target_phone_index" varchar(100),
  ADD COLUMN "token_hash" varchar(64),
  ALTER COLUMN "target_email" TYPE text,
  ALTER COLUMN "target_phone" TYPE text,
  ALTER COLUMN "token" DROP NOT NULL;

DROP INDEX "referral_invites_token_idx";
ALTER TABLE "referral_invites" DROP CONSTRAINT "referral_invites_token_unique";
DROP INDEX "referral_invites_target_email_idx";
DROP INDEX "referral_invites_target_phone_idx";
DROP INDEX "referral_invites_uniq_inviter_email";
DROP INDEX "referral_invites_uniq_inviter_phone";

CREATE UNIQUE INDEX "referral_invites_token_hash_unique"
  ON "referral_invites" USING btree ("token_hash")
  WHERE "token_hash" IS NOT NULL;
CREATE INDEX "referral_invites_target_email_index_idx"
  ON "referral_invites" USING btree ("target_email_index");
CREATE INDEX "referral_invites_target_phone_index_idx"
  ON "referral_invites" USING btree ("target_phone_index");
CREATE UNIQUE INDEX "referral_invites_uniq_inviter_email"
  ON "referral_invites" USING btree ("inviter_user_id", "target_email_index")
  WHERE "target_email_index" IS NOT NULL;
CREATE UNIQUE INDEX "referral_invites_uniq_inviter_phone"
  ON "referral_invites" USING btree ("inviter_user_id", "target_phone_index")
  WHERE "target_phone_index" IS NOT NULL;

COMMIT;

ALTER TABLE "org_members" ALTER COLUMN "invite_email" TYPE text;
ALTER TABLE "org_members" ADD COLUMN "invite_email_index" varchar(100);
CREATE INDEX "org_members_invite_email_index_idx"
  ON "org_members" USING btree ("invite_email_index");

ALTER TABLE "org_invites" ALTER COLUMN "invite_email" TYPE text;
ALTER TABLE "org_invites" ADD COLUMN "invite_email_index" varchar(100);
CREATE INDEX "org_invites_invite_email_index_idx"
  ON "org_invites" USING btree ("invite_email_index");

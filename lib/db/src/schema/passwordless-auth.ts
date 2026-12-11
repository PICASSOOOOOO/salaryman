import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { blindIndexColumn, encryptedTextColumn } from "../encrypted-column";
import { usersTable } from "./auth";

export const authEmailChallengesTable = pgTable(
  "auth_email_challenges",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    email: encryptedTextColumn("email", "auth_email_challenges.email").notNull(),
    emailIndex: blindIndexColumn("email_index", "auth_email_challenges.email.index").notNull(),
    tokenHash: varchar("token_hash", { length: 128 }).notNull(),
    purpose: varchar("purpose", { length: 16 }).notNull(),
    returnTo: encryptedTextColumn("return_to", "auth_email_challenges.return_to").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    attempts: integer("attempts").notNull().default(0),
    consumedAt: timestamp("consumed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("auth_email_challenges_lookup_idx").on(table.emailIndex, table.createdAt),
    index("auth_email_challenges_expiry_idx").on(table.expiresAt),
  ],
);

export const authPasskeysTable = pgTable(
  "auth_passkeys",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: varchar("user_id").notNull().references(() => usersTable.id, { onDelete: "cascade" }),
    credentialId: text("credential_id").notNull(),
    publicKey: text("public_key").notNull(),
    counter: integer("counter").notNull().default(0),
    transports: jsonb("transports").$type<string[]>().notNull().default([]),
    deviceType: varchar("device_type", { length: 32 }).notNull(),
    backedUp: boolean("backed_up").notNull().default(false),
    name: encryptedTextColumn("name", "auth_passkeys.name"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("auth_passkeys_credential_id_unique_idx").on(table.credentialId),
    index("auth_passkeys_user_idx").on(table.userId),
  ],
);

export const authWebauthnChallengesTable = pgTable(
  "auth_webauthn_challenges",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    challenge: encryptedTextColumn("challenge", "auth_webauthn_challenges.challenge").notNull(),
    challengeIndex: blindIndexColumn("challenge_index", "auth_webauthn_challenges.challenge.index").notNull(),
    purpose: varchar("purpose", { length: 24 }).notNull(),
    userId: varchar("user_id").references(() => usersTable.id, { onDelete: "cascade" }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("auth_webauthn_challenges_challenge_unique_idx").on(table.challenge),
    index("auth_webauthn_challenges_expiry_idx").on(table.expiresAt),
  ],
);

export const authGoogleStatesTable = pgTable(
  "auth_google_states",
  {
    stateHash: varchar("state_hash", { length: 64 }).primaryKey(),
    nonce: encryptedTextColumn("nonce", "auth_google_states.nonce").notNull(),
    codeVerifier: encryptedTextColumn("code_verifier", "auth_google_states.code_verifier").notNull(),
    returnTo: encryptedTextColumn("return_to", "auth_google_states.return_to").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("auth_google_states_expiry_idx").on(table.expiresAt)],
);

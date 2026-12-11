import { createClerkClient, verifyToken, type User as ClerkUser } from "@clerk/backend";
import { and, eq, sql } from "drizzle-orm";
import { accountIdentitiesTable, db, usersTable, type User as DbUser } from "@workspace/db";
import { linkedEmailLookupCondition, normalizeUserEmail, userEmailLookupCondition } from "./user-email-index";

export type AuthProviderKind = "replit" | "clerk";

const CLERK_IDENTITY_PROVIDER = "clerk";

export interface ClerkAuthConfig {
  publishableKey: string;
  secretKey: string;
}

export interface VerifiedClerkProfile {
  clerkUserId: string;
  email: string | null;
  emailVerified: boolean;
  firstName: string | null;
  lastName: string | null;
  profileImageUrl: string | null;
  username: string | null;
}

export function isClerkAuthConfigured(
  env: Record<string, string | undefined> = process.env,
): boolean {
  return Boolean(
    env.CLERK_PUBLISHABLE_KEY?.trim() &&
    env.CLERK_SECRET_KEY?.trim(),
  );
}

export function resolveAuthProvider(
  env: Record<string, string | undefined> = process.env,
): AuthProviderKind {
  const explicit = env.AUTH_PROVIDER?.trim().toLowerCase();
  if (explicit) {
    if (explicit === "clerk" || explicit === "replit") {
      return explicit;
    }
    throw new Error(`Invalid AUTH_PROVIDER "${env.AUTH_PROVIDER}". Use clerk or replit.`);
  }

  // On Replit, REPL_ID is always present and Replit-managed Clerk secrets may
  // exist in the environment unused. Default to Replit Auth unless AUTH_PROVIDER
  // explicitly opts into Clerk. Off Replit (e.g. Render), auto-select Clerk when
  // external Clerk keys are configured.
  if (env.REPL_ID?.trim()) {
    return "replit";
  }
  if (isClerkAuthConfigured(env)) {
    return "clerk";
  }
  return "replit";
}

export function getClerkAuthConfig(
  env: Record<string, string | undefined> = process.env,
): ClerkAuthConfig {
  const publishableKey = env.CLERK_PUBLISHABLE_KEY?.trim();
  const secretKey = env.CLERK_SECRET_KEY?.trim();
  const missing = [
    !publishableKey && "CLERK_PUBLISHABLE_KEY",
    !secretKey && "CLERK_SECRET_KEY",
  ].filter(Boolean);
  if (missing.length > 0) {
    throw new Error(`External Clerk auth is enabled but missing: ${missing.join(", ")}.`);
  }
  return {
    publishableKey: publishableKey!,
    secretKey: secretKey!,
  };
}

export function extractVerifiedClerkProfile(clerkUser: Pick<
  ClerkUser,
  "id" | "firstName" | "lastName" | "imageUrl" | "username" | "primaryEmailAddressId" | "emailAddresses"
>): VerifiedClerkProfile {
  const addresses = clerkUser.emailAddresses ?? [];
  const primary = clerkUser.primaryEmailAddressId
    ? addresses.find((addr) => addr.id === clerkUser.primaryEmailAddressId)
    : undefined;
  const verifiedAddress =
    (primary?.verification?.status === "verified" ? primary : undefined) ??
    addresses.find((addr) => addr.verification?.status === "verified");

  const normalizedEmail = verifiedAddress?.emailAddress
    ? normalizeUserEmail(verifiedAddress.emailAddress) || null
    : null;

  return {
    clerkUserId: clerkUser.id,
    email: normalizedEmail,
    emailVerified: Boolean(normalizedEmail),
    firstName: clerkUser.firstName ?? null,
    lastName: clerkUser.lastName ?? null,
    profileImageUrl: clerkUser.imageUrl ?? null,
    username: clerkUser.username ?? null,
  };
}

export async function verifyClerkSessionToken(
  token: string,
  env: Record<string, string | undefined> = process.env,
): Promise<VerifiedClerkProfile> {
  const { secretKey } = getClerkAuthConfig(env);
  const claims = await verifyToken(token, { secretKey });
  const clerkUserId = typeof claims.sub === "string" ? claims.sub.trim() : "";
  if (!clerkUserId) {
    throw new Error("Clerk session token did not contain a subject.");
  }

  const client = createClerkClient({ secretKey });
  const clerkUser = await client.users.getUser(clerkUserId);
  return extractVerifiedClerkProfile(clerkUser);
}

export async function upsertClerkUser(
  profile: VerifiedClerkProfile,
): Promise<{ user: DbUser; isNew: boolean }> {
  const clerkUserId = profile.clerkUserId.trim();
  const email = profile.emailVerified && profile.email
    ? normalizeUserEmail(profile.email) || null
    : null;
  if (!clerkUserId) {
    throw new Error("Clerk profile is missing a user ID.");
  }

  return db.transaction(async (tx) => {
    if (email) {
      await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${email}))`);
    }
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${"clerk-subject:" + clerkUserId}))`);

    const [linkedIdentity] = await tx
      .select()
      .from(accountIdentitiesTable)
      .where(and(
        eq(accountIdentitiesTable.provider, CLERK_IDENTITY_PROVIDER),
        eq(accountIdentitiesTable.providerUserId, clerkUserId),
      ))
      .limit(1);

    let user: DbUser | undefined;
    if (linkedIdentity) {
      const [found] = await tx
        .select()
        .from(usersTable)
        .where(eq(usersTable.id, linkedIdentity.userId))
        .limit(1);
      if (!found) {
        throw new Error("Linked SALARYMAN account is no longer available.");
      }
      user = found;
      if (email && email !== linkedIdentity.providerEmail) {
        await tx
          .update(accountIdentitiesTable)
          .set({
            providerEmail: email,
            providerEmailIndex: email,
            providerUsername: profile.username,
            updatedAt: new Date(),
          })
          .where(eq(accountIdentitiesTable.id, linkedIdentity.id));
      }
    }

    if (!user && email) {
      const [byEmail] = await tx
        .select()
        .from(usersTable)
        .where(userEmailLookupCondition(email))
        .limit(1);
      if (byEmail) {
        user = byEmail;
      } else {
        const [byLinkedEmail] = await tx
          .select({ userId: accountIdentitiesTable.userId })
          .from(accountIdentitiesTable)
          .where(linkedEmailLookupCondition(email))
          .limit(1);
        if (byLinkedEmail) {
          const [found] = await tx
            .select()
            .from(usersTable)
            .where(eq(usersTable.id, byLinkedEmail.userId))
            .limit(1);
          user = found;
        }
      }
    }

    if (user) {
      const nextEmail = normalizeUserEmail(user.email ?? email ?? "") || null;
      const [updated] = await tx
        .update(usersTable)
        .set({
          email: nextEmail,
          emailIndex: nextEmail,
          firstName: user.firstName ?? profile.firstName,
          lastName: user.lastName ?? profile.lastName,
          profileImageUrl: user.profileImageUrl ?? profile.profileImageUrl,
          updatedAt: new Date(),
        })
        .where(eq(usersTable.id, user.id))
        .returning();

      if (!linkedIdentity) {
        await tx
          .insert(accountIdentitiesTable)
          .values({
            userId: user.id,
            provider: CLERK_IDENTITY_PROVIDER,
            providerUserId: clerkUserId,
            providerEmail: email,
            providerEmailIndex: email,
            providerUsername: profile.username,
          })
          .onConflictDoNothing();
      }

      return { user: updated ?? user, isNew: false };
    }

    const [created] = await tx
      .insert(usersTable)
      .values({
        id: clerkUserId,
        email,
        emailIndex: email,
        firstName: profile.firstName,
        lastName: profile.lastName,
        profileImageUrl: profile.profileImageUrl,
        updatedAt: new Date(),
      })
      .onConflictDoNothing()
      .returning();

    const finalUser = created ?? (
      await tx.select().from(usersTable).where(eq(usersTable.id, clerkUserId)).limit(1)
    )[0];
    if (!finalUser) {
      throw new Error("Unable to create local user record for Clerk user.");
    }

    await tx
      .insert(accountIdentitiesTable)
      .values({
        userId: finalUser.id,
        provider: CLERK_IDENTITY_PROVIDER,
        providerUserId: clerkUserId,
        providerEmail: email,
        providerEmailIndex: email,
        providerUsername: profile.username,
      })
      .onConflictDoNothing();

    return { user: finalUser, isNew: true };
  });
}

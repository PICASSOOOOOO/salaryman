import { createHash } from "node:crypto";
import { and, eq, isNull, isNotNull, inArray, or } from "drizzle-orm";
import {
  businessFilesTable,
  callHistoryTable,
  chatChannelsTable,
  chatMessagesTable,
  db,
  filesFoldersTable,
  musicTracksTable,
  orgMembersTable,
  organizationsTable,
  screenSessionsTable,
  serviceListingsTable,
  sharedMediaTable,
  usersTable,
} from "@workspace/db";
import { canAccessObject, getObjectAclPolicy, ObjectPermission } from "./objectAcl";
import { canDoInOrg } from "./org-permissions";
import { getCallRecordingAccess } from "./phone-recording-access";
import { callHistoryRecordingUrlIndexCandidates } from "./phone-data-indexes";

const USER_UPLOAD_SCOPE_LENGTH = 32;

export function userUploadScope(userId: string): string {
  return createHash("sha256").update(userId).digest("hex").slice(0, USER_UPLOAD_SCOPE_LENGTH);
}

export function isUserScopedObjectPath(objectPath: string, userId: string): boolean {
  const scope = userUploadScope(userId);
  return new RegExp(`^/objects/user-uploads/${scope}/[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$`, "i").test(objectPath);
}

async function isPublicProfileImage(objectPath: string): Promise<boolean> {
  const [user] = await db.select({ id: usersTable.id })
    .from(usersTable)
    .where(eq(usersTable.profileImageUrl, objectPath))
    .limit(1);
  return Boolean(user);
}

async function isOwnedFile(userId: string, objectPath: string): Promise<boolean> {
  const [file] = await db.select({
    isFolder: filesFoldersTable.isFolder,
    isLocked: filesFoldersTable.isLocked,
    expiresAt: filesFoldersTable.expiresAt,
  }).from(filesFoldersTable).where(and(
    eq(filesFoldersTable.userId, userId),
    eq(filesFoldersTable.objectPath, objectPath),
  )).limit(1);

  return Boolean(file && !file.isFolder && !file.isLocked && (!file.expiresAt || file.expiresAt > new Date()));
}

async function isOwnedMusicTrack(userId: string, objectPath: string): Promise<boolean> {
  const [track] = await db.select({ id: musicTracksTable.id })
    .from(musicTracksTable)
    .where(and(
      eq(musicTracksTable.userId, userId),
      eq(musicTracksTable.objectPath, objectPath),
    ))
    .limit(1);
  return Boolean(track);
}

async function canReadSharedMedia(userId: string, objectPath: string): Promise<boolean> {
  const rows = await db.select({
    fromUserId: sharedMediaTable.fromUserId,
    toUserId: sharedMediaTable.toUserId,
    callHistoryId: sharedMediaTable.callHistoryId,
    mediaType: sharedMediaTable.mediaType,
  }).from(sharedMediaTable).where(eq(sharedMediaTable.objectPath, objectPath)).limit(25);

  for (const row of rows) {
    if (row.callHistoryId != null && row.mediaType === "recording") {
      const access = await getCallRecordingAccess(userId, row.callHistoryId);
      if (access.allowed && access.call?.recordingUrl === objectPath) return true;
      continue;
    }
    if (row.fromUserId === userId || row.toUserId === userId) return true;
  }
  return false;
}

async function canReadCallRecording(userId: string, objectPath: string): Promise<boolean> {
  const candidates = callHistoryRecordingUrlIndexCandidates(objectPath);
  const [indexed, legacy] = await Promise.all([
    candidates.length
      ? db.select({ id: callHistoryTable.id }).from(callHistoryTable)
          .where(inArray(callHistoryTable.recordingUrlIndex, candidates))
          .limit(25)
      : Promise.resolve([]),
    db.select({
      id: callHistoryTable.id,
      recordingUrl: callHistoryTable.recordingUrl,
    }).from(callHistoryTable).where(and(
      isNull(callHistoryTable.recordingUrlIndex),
      isNotNull(callHistoryTable.recordingUrl),
    )),
  ]);
  const calls = [
    ...indexed,
    ...legacy.filter((call) => call.recordingUrl === objectPath).map(({ id }) => ({ id })),
  ].filter((call, index, all) => all.findIndex((other) => other.id === call.id) === index);

  for (const call of calls) {
    if ((await getCallRecordingAccess(userId, call.id)).allowed) return true;
  }
  return false;
}

async function canReadChatAttachment(userId: string, objectPath: string): Promise<boolean> {
  const channels = await db.select({
    type: chatChannelsTable.type,
    orgId: chatChannelsTable.orgId,
    user1Id: chatChannelsTable.user1Id,
    user2Id: chatChannelsTable.user2Id,
  }).from(chatMessagesTable)
    .innerJoin(chatChannelsTable, eq(chatChannelsTable.id, chatMessagesTable.channelId))
    .where(eq(chatMessagesTable.attachmentObjectPath, objectPath))
    .limit(25);

  for (const channel of channels) {
    if (channel.type === "pablo" && channel.user1Id === userId) return true;
    if (channel.type === "private" && (channel.user1Id === userId || channel.user2Id === userId)) return true;
    if (channel.type === "company" && channel.orgId != null) {
      const [member] = await db.select({ userId: orgMembersTable.userId })
        .from(orgMembersTable)
        .where(and(
          eq(orgMembersTable.orgId, channel.orgId),
          eq(orgMembersTable.userId, userId),
          eq(orgMembersTable.status, "active"),
        ))
        .limit(1);
      if (member) return true;
    }
  }
  return false;
}

async function canReadBusinessFile(userId: string, objectPath: string): Promise<boolean> {
  const [file] = await db.select({
    orgId: businessFilesTable.orgId,
  }).from(businessFilesTable).where(and(
    eq(businessFilesTable.objectPath, objectPath),
    eq(businessFilesTable.status, "ready"),
    isNull(businessFilesTable.deletedAt),
  )).limit(1);

  return Boolean(file && (await canDoInOrg(userId, file.orgId, "crm.view")).allowed);
}

/** Work handed in on CLASSIFIEDS: the boss who posted the job can open it. */
async function canReadClassifiedWork(userId: string, objectPath: string): Promise<boolean> {
  const rows = await db.select({
    posterUserId: serviceListingsTable.posterUserId,
    claimerUserId: serviceListingsTable.claimerUserId,
  }).from(serviceListingsTable).where(eq(serviceListingsTable.deliveryFile, objectPath)).limit(10);
  // Only trust a path that really came from the worker's own uploads.
  return rows.some((row) => row.posterUserId === userId
    && !!row.claimerUserId && isUserScopedObjectPath(objectPath, row.claimerUserId));
}

async function canMonitorScreenObject(userId: string, objectPath: string): Promise<boolean> {
  const sessions = await db.select({
    userId: screenSessionsTable.userId,
    orgId: screenSessionsTable.orgId,
  }).from(screenSessionsTable).where(or(
    eq(screenSessionsTable.lastScreenshotUrl, objectPath),
    eq(screenSessionsTable.recordingUrl, objectPath),
  )).limit(25);

  for (const session of sessions) {
    // A screenshot URL is user-supplied, so only accept it as an object path
    // when storage issued it in that user's private upload namespace.
    if (!isUserScopedObjectPath(objectPath, session.userId)) continue;
    if (session.userId === userId) return true;

    const [org] = await db.select({ ownerUserId: organizationsTable.ownerUserId })
      .from(organizationsTable)
      .where(eq(organizationsTable.id, session.orgId))
      .limit(1);
    if (org?.ownerUserId === userId) return true;

    const [member] = await db.select({ role: orgMembersTable.role, status: orgMembersTable.status })
      .from(orgMembersTable)
      .where(and(
        eq(orgMembersTable.orgId, session.orgId),
        eq(orgMembersTable.userId, userId),
      ))
      .limit(1);
    if (member?.status === "active" && ["owner", "admin", "ceo", "executive", "director", "manager"].includes(member.role)) {
      return true;
    }
  }
  return false;
}

/**
 * Authorize a private object read using an explicit object ACL first, then
 * narrowly scoped application records for older uploads that predate ACLs.
 * Unknown or unregistered private objects are denied.
 */
export async function canReadPrivateObject({
  objectPath,
  objectFile,
  userId,
}: {
  objectPath: string;
  objectFile: Parameters<typeof getObjectAclPolicy>[0];
  userId?: string;
}): Promise<boolean> {
  try {
    const acl = await getObjectAclPolicy(objectFile);
    if (acl) {
      return await canAccessObject({
        userId,
        objectFile,
        requestedPermission: ObjectPermission.READ,
      });
    }
  } catch {
    // Invalid ACL metadata must not turn a failed check into a public read.
    return false;
  }

  // Profile photos are intentionally visible wherever user profiles appear.
  // New avatar updates are constrained to the owner's scoped upload namespace.
  if (await isPublicProfileImage(objectPath)) return true;
  if (!userId) return false;

  if (isUserScopedObjectPath(objectPath, userId)) return true;

  return (
    await isOwnedFile(userId, objectPath)
    || await isOwnedMusicTrack(userId, objectPath)
    || await canReadSharedMedia(userId, objectPath)
    || await canReadCallRecording(userId, objectPath)
    || await canReadChatAttachment(userId, objectPath)
    || await canReadBusinessFile(userId, objectPath)
    || await canReadClassifiedWork(userId, objectPath)
    || await canMonitorScreenObject(userId, objectPath)
  );
}

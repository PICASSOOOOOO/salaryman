import { beforeEach, describe, expect, it, vi } from "vitest";

const objectAccessMockState = vi.hoisted(() => ({
  select: vi.fn(),
  users: [] as Array<{ id: string }>,
  musicTracks: [] as Array<{ id: number }>,
}));

vi.mock("@workspace/db", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@workspace/db")>();
  return {
    ...actual,
    db: { select: objectAccessMockState.select },
  };
});

import { musicTracksTable, usersTable } from "@workspace/db";
import { canReadPrivateObject, isUserScopedObjectPath, userUploadScope } from "./object-access";

function emptyQuery() {
  let table: unknown;
  const rows = () => table === usersTable
    ? objectAccessMockState.users
    : table === musicTracksTable
      ? objectAccessMockState.musicTracks
      : [];
  const builder: any = {
    from: (value: unknown) => { table = value; return builder; },
    innerJoin: () => builder,
    where: () => builder,
    limit: () => Promise.resolve(rows()),
    then: (resolve: (value: unknown) => unknown, reject: (error: unknown) => unknown) =>
      Promise.resolve(rows()).then(resolve, reject),
  };
  return builder;
}

function objectFile(metadata: Record<string, unknown> = {}) {
  return {
    getMetadata: vi.fn(async () => [{ metadata }]),
  } as any;
}

describe("private object access", () => {
  beforeEach(() => {
    objectAccessMockState.users = [];
    objectAccessMockState.musicTracks = [];
    objectAccessMockState.select.mockImplementation(emptyQuery);
  });

  it("binds new upload paths to one account and a generated object ID", () => {
    const ownerId = "user-owner";
    const path = `/objects/user-uploads/${userUploadScope(ownerId)}/550e8400-e29b-41d4-a716-446655440000`;
    expect(isUserScopedObjectPath(path, ownerId)).toBe(true);
    expect(isUserScopedObjectPath(path, "different-user")).toBe(false);
    expect(isUserScopedObjectPath(`${path}/extra`, ownerId)).toBe(false);
  });

  it("allows the account that received a private upload URL and denies others", async () => {
    const ownerId = "user-owner";
    const objectPath = `/objects/user-uploads/${userUploadScope(ownerId)}/550e8400-e29b-41d4-a716-446655440000`;
    const file = objectFile();
    expect(await canReadPrivateObject({ objectPath, objectFile: file, userId: ownerId })).toBe(true);
    expect(await canReadPrivateObject({ objectPath, objectFile: file, userId: "user-other" })).toBe(false);
    expect(await canReadPrivateObject({ objectPath, objectFile: file })).toBe(false);
  });

  it("keeps server-created music files restricted to the track owner", async () => {
    const objectPath = "/objects/uploads/server-created-track";
    const file = objectFile();
    objectAccessMockState.musicTracks = [{ id: 42 }];
    expect(await canReadPrivateObject({
      objectPath,
      objectFile: file,
      userId: "track-owner",
    })).toBe(true);

    objectAccessMockState.musicTracks = [];
    expect(await canReadPrivateObject({
      objectPath,
      objectFile: file,
      userId: "other-user",
    })).toBe(false);
  });

  it("keeps explicitly public ACL objects public and recognizes profile image references", async () => {
    const publicObjectPath = "/objects/public/asset";
    const publicFile = objectFile({
      "custom:aclPolicy": JSON.stringify({ owner: "owner", visibility: "public" }),
    });
    expect(await canReadPrivateObject({
      objectPath: publicObjectPath,
      objectFile: publicFile,
    })).toBe(true);

    objectAccessMockState.users = [{ id: "profile-owner" }];
    expect(await canReadPrivateObject({
      objectPath: "/objects/legacy-avatar/one",
      objectFile: objectFile(),
    })).toBe(true);
  });

  it("fails closed when stored ACL metadata is malformed", async () => {
    const objectPath = "/objects/private/asset";
    expect(await canReadPrivateObject({
      objectPath,
      objectFile: objectFile({ "custom:aclPolicy": "not-json" }),
      userId: "owner",
    })).toBe(false);
  });
});

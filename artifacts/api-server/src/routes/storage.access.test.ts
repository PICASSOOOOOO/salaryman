import express from "express";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

const storageMockState = vi.hoisted(() => ({
  getObjectEntityFile: vi.fn(),
  downloadObject: vi.fn(),
  getObjectEntityUploadURL: vi.fn(),
  normalizeObjectEntityPath: vi.fn(),
}));
const accessMockState = vi.hoisted(() => ({
  canReadPrivateObject: vi.fn(),
  userUploadScope: vi.fn(() => "a".repeat(32)),
}));

vi.mock("../lib/objectStorage", () => ({
  ObjectStorageService: class {
    getObjectEntityFile = storageMockState.getObjectEntityFile;
    downloadObject = storageMockState.downloadObject;
    getObjectEntityUploadURL = storageMockState.getObjectEntityUploadURL;
    normalizeObjectEntityPath = storageMockState.normalizeObjectEntityPath;
  },
  ObjectNotFoundError: class ObjectNotFoundError extends Error {},
}));
vi.mock("../lib/object-access", () => accessMockState);

import storageRouter from "./storage";

function buildApp(authenticatedUserId?: string) {
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    const userId = authenticatedUserId;
    (req as any).isAuthenticated = () => Boolean(userId);
    if (userId) (req as any).user = { id: userId };
    next();
  });
  app.use("/api", storageRouter);
  return app;
}

describe("private object download route", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    storageMockState.getObjectEntityFile.mockResolvedValue({ name: "bucket/private-object" });
    storageMockState.downloadObject.mockResolvedValue(new Response("private-bytes", {
      headers: { "Cache-Control": "private, max-age=3600" },
    }));
    storageMockState.getObjectEntityUploadURL.mockResolvedValue("https://storage.test/upload");
    storageMockState.normalizeObjectEntityPath.mockReturnValue("/objects/user-uploads/owner/id");
    accessMockState.canReadPrivateObject.mockResolvedValue(false);
    accessMockState.userUploadScope.mockReturnValue("a".repeat(32));
  });

  it("does not serve private bytes unless the object policy authorizes the requester", async () => {
    const denied = await request(buildApp("unrelated-user")).get("/api/storage/objects/uploads/private");
    expect(denied.status).toBe(404);
    expect(storageMockState.downloadObject).not.toHaveBeenCalled();

    accessMockState.canReadPrivateObject.mockResolvedValue(true);
    const allowed = await request(buildApp("owner-user")).get("/api/storage/objects/uploads/private");
    expect(allowed.status).toBe(200);
    expect(allowed.text).toBe("private-bytes");
    expect(allowed.headers["cache-control"]).toBe("private, no-store");
    expect(accessMockState.canReadPrivateObject).toHaveBeenLastCalledWith(expect.objectContaining({
      objectPath: "/objects/uploads/private",
      userId: "owner-user",
    }));
  });

  it("keeps reserved namespaces on their purpose-built routes", async () => {
    const response = await request(buildApp("owner-user"))
      .get("/api/storage/objects/organization-documents/private");
    expect(response.status).toBe(404);
    expect(storageMockState.getObjectEntityFile).not.toHaveBeenCalled();
  });

  it("issues generic upload URLs in a per-user namespace", async () => {
    const response = await request(buildApp("owner-user"))
      .post("/api/storage/uploads/request-url")
      .send({ name: "avatar.png", size: 1, contentType: "image/png" });
    expect(response.status).toBe(200);
    expect(storageMockState.getObjectEntityUploadURL).toHaveBeenCalledWith(
      undefined,
      `user-uploads/${"a".repeat(32)}`,
      { contentType: "image/png", contentLength: 1 },
    );
  });

  it.each(["text/html", "application/x-msdownload", "application/octet-stream"])(
    "rejects unsupported user upload type %s",
    async (contentType) => {
      const response = await request(buildApp("owner-user"))
        .post("/api/storage/uploads/request-url")
        .send({ name: "payload.bin", size: 1, contentType });
      expect(response.status).toBe(400);
      expect(storageMockState.getObjectEntityUploadURL).not.toHaveBeenCalled();
    },
  );

  it("rejects images larger than the avatar limit", async () => {
    const response = await request(buildApp("owner-user"))
      .post("/api/storage/uploads/request-url")
      .send({ name: "avatar.png", size: 25 * 1024 * 1024 + 1, contentType: "image/png" });
    expect(response.status).toBe(400);
    expect(storageMockState.getObjectEntityUploadURL).not.toHaveBeenCalled();
  });
});

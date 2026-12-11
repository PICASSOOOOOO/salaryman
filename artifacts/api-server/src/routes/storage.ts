import { Router, type IRouter, type Request, type Response } from "express";
import { Readable } from "stream";
import {
  RequestUploadUrlBody,
  RequestUploadUrlResponse,
} from "@workspace/api-zod";
import { ObjectStorageService, ObjectNotFoundError } from "../lib/objectStorage";
import { canReadPrivateObject, userUploadScope } from "../lib/object-access";
import {
  isAllowedUserUploadType,
  MAX_USER_IMAGE_UPLOAD_BYTES,
  MAX_USER_UPLOAD_BYTES,
  normalizeUserUploadType,
} from "../lib/user-upload-policy";

const router: IRouter = Router();
const objectStorageService = new ObjectStorageService();

/**
 * POST /storage/uploads/request-url
 *
 * Request a presigned URL for file upload.
 * The client sends JSON metadata (name, size, contentType) — NOT the file.
 * Then uploads the file directly to the returned presigned URL.
 */
router.post("/storage/uploads/request-url", async (req: Request, res: Response) => {
  if (!req.isAuthenticated?.() || !req.user) { res.status(401).json({ error: "Unauthorized" }); return; }
  const parsed = RequestUploadUrlBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Missing or invalid required fields" });
    return;
  }

  try {
    const { name } = parsed.data;
    const size = parsed.data.size ?? 0;
    const contentType = normalizeUserUploadType(parsed.data.contentType);
    const maxSize = contentType.startsWith("image/") ? MAX_USER_IMAGE_UPLOAD_BYTES : MAX_USER_UPLOAD_BYTES;
    if (!isAllowedUserUploadType(contentType) || size > maxSize) {
      res.status(400).json({ error: "Unsupported upload type or file size" });
      return;
    }

    const uploadURL = await objectStorageService.getObjectEntityUploadURL(
      undefined,
      `user-uploads/${userUploadScope(req.user.id)}`,
      { contentType, contentLength: size },
    );
    const objectPath = objectStorageService.normalizeObjectEntityPath(uploadURL);

    res.json(
      RequestUploadUrlResponse.parse({
        uploadURL,
        objectPath,
        metadata: { name, size, contentType },
      }),
    );
  } catch (error) {
    console.error("Error generating upload URL:", error);
    res.status(500).json({ error: "Failed to generate upload URL" });
  }
});

/**
 * GET /storage/public-objects/*
 *
 * Serve public assets from PUBLIC_OBJECT_SEARCH_PATHS.
 * These are unconditionally public — no authentication or ACL checks.
 * IMPORTANT: Always provide this endpoint when object storage is set up.
 */
router.get("/storage/public-objects/*filePath", async (req: Request, res: Response) => {
  try {
    const raw = req.params.filePath;
    const filePath = Array.isArray(raw) ? raw.join("/") : raw;
    const file = await objectStorageService.searchPublicObject(filePath);
    if (!file) {
      res.status(404).json({ error: "File not found" });
      return;
    }

    const response = await objectStorageService.downloadObject(file);

    res.status(response.status);
    response.headers.forEach((value, key) => res.setHeader(key, value));

    if (response.body) {
      const nodeStream = Readable.fromWeb(response.body as ReadableStream<Uint8Array>);
      nodeStream.pipe(res);
    } else {
      res.end();
    }
  } catch (error) {
    console.error("Error serving public object:", error);
    res.status(500).json({ error: "Failed to serve public object" });
  }
});

/**
 * GET /storage/objects/*
 *
 * Serve object entities from PRIVATE_OBJECT_DIR.
 * Private object reads require an explicit ACL or an application record that
 * grants the current user access. Public assets use /public-objects instead.
 */
router.get("/storage/objects/*path", async (req: Request, res: Response) => {
  try {
    const raw = req.params.path;
    const wildcardPath = Array.isArray(raw) ? raw.join("/") : raw;
    // These namespaces are served only through their purpose-built,
    // authorization-checked routes.
    if (
      wildcardPath === "organization-documents" ||
      wildcardPath.startsWith("organization-documents/") ||
      wildcardPath === "organization-document-staging" ||
      wildcardPath.startsWith("organization-document-staging/") ||
      wildcardPath === "1999-emulator-saves" ||
      wildcardPath.startsWith("1999-emulator-saves/")
    ) {
      res.status(404).json({ error: "Object not found" });
      return;
    }
    const objectPath = `/objects/${wildcardPath}`;
    const objectFile = await objectStorageService.getObjectEntityFile(objectPath);
    const userId = req.isAuthenticated?.() ? req.user?.id : undefined;
    const allowed = await canReadPrivateObject({ objectPath, objectFile, userId });
    if (!allowed) {
      res.status(404).json({ error: "Object not found" });
      return;
    }

    const response = await objectStorageService.downloadObject(objectFile);

    res.status(response.status);
    response.headers.forEach((value, key) => res.setHeader(key, value));
    res.setHeader("Cache-Control", "private, no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");

    if (response.body) {
      const nodeStream = Readable.fromWeb(response.body as ReadableStream<Uint8Array>);
      nodeStream.pipe(res);
    } else {
      res.end();
    }
  } catch (error) {
    console.error("Error serving object:", error);
    if (error instanceof ObjectNotFoundError) {
      res.status(404).json({ error: "Object not found" });
      return;
    }
    res.status(500).json({ error: "Failed to serve object" });
  }
});

export default router;

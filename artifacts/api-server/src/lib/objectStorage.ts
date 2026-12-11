import { Readable } from "stream";
import { randomUUID } from "crypto";
import {
  ObjectAclPolicy,
  ObjectPermission,
  canAccessObject,
  getObjectAclPolicy,
  setObjectAclPolicy,
} from "./objectAcl";
import {
  getObjectStorageProvider,
  getPrivateObjectDirectory,
  getPublicObjectDirectories,
  getStoredObjectFile,
  signStoredObjectURL,
  uploadStoredObject,
} from "./object-storage-backends";
import type { StoredObjectFile } from "./object-storage-types";

export class ObjectNotFoundError extends Error {
  constructor() {
    super("Object not found");
    this.name = "ObjectNotFoundError";
    Object.setPrototypeOf(this, ObjectNotFoundError.prototype);
  }
}

export class ObjectStorageService {
  constructor() {}

  getPublicObjectSearchPaths(): Array<string> {
    return getPublicObjectDirectories();
  }

  getPrivateObjectDir(): string {
    return getPrivateObjectDirectory();
  }

  async searchPublicObject(filePath: string): Promise<StoredObjectFile | null> {
    for (const searchPath of this.getPublicObjectSearchPaths()) {
      const fullPath = `${searchPath}/${filePath}`;

      const { bucketName, objectName } = parseObjectPath(fullPath);
      const file = getStoredObjectFile(bucketName, objectName);

      const [exists] = await file.exists();
      if (exists) {
        return file;
      }
    }

    return null;
  }

  async downloadObject(file: StoredObjectFile, cacheTtlSec: number = 3600): Promise<Response> {
    const [metadata] = await file.getMetadata();
    const aclPolicy = await getObjectAclPolicy(file);
    const isPublic = aclPolicy?.visibility === "public";

    const nodeStream = file.createReadStream();
    const webStream = Readable.toWeb(nodeStream) as ReadableStream;

    const headers: Record<string, string> = {
      "Content-Type": (metadata.contentType as string) || "application/octet-stream",
      "Cache-Control": `${isPublic ? "public" : "private"}, max-age=${cacheTtlSec}`,
    };
    if (metadata.size !== undefined) {
      headers["Content-Length"] = String(metadata.size);
    }

    return new Response(webStream, { headers });
  }

  async getObjectEntityUploadURL(
    objectId: string = randomUUID(),
    namespace: "uploads" | "organization-document-staging" | "1999-emulator-saves" | `user-uploads/${string}` = "uploads",
    uploadConstraints?: { contentType: string; contentLength: number },
  ): Promise<string> {
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(objectId)) {
      throw new Error("Invalid object ID");
    }
    if (
      namespace.startsWith("user-uploads/")
      && !/^user-uploads\/[0-9a-f]{32}$/.test(namespace)
    ) {
      throw new Error("Invalid user upload namespace");
    }
    const privateObjectDir = this.getPrivateObjectDir();

    const fullPath = `${privateObjectDir}/${namespace}/${objectId}`;

    const { bucketName, objectName } = parseObjectPath(fullPath);
    return signStoredObjectURL({
      bucketName,
      objectName,
      method: "PUT",
      ttlSec: 900,
      ...(getObjectStorageProvider() === "r2" && uploadConstraints
        ? { contentType: uploadConstraints.contentType, contentLength: uploadConstraints.contentLength }
        : {}),
    });
  }

  async copyUploadToOrganizationDocument(objectPath: string, uploadId: string): Promise<string> {
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(uploadId)) {
      throw new Error("Invalid upload ID");
    }
    const source = await this.getObjectEntityFile(objectPath);
    const privateObjectDir = this.getPrivateObjectDir();
    const { bucketName, objectName } = parseObjectPath(`${privateObjectDir}/organization-documents/${uploadId}`);
    const destination = getStoredObjectFile(bucketName, objectName);
    await source.copy(destination);
    return `/objects/organization-documents/${uploadId}`;
  }

  // Upload a raw buffer into the private object dir and return its canonical
  // "/objects/<id>" path. Used server-side to host an image (e.g. a user's
  // selfie, or a re-hosted AI result) without a client round-trip.
  async uploadBuffer(buffer: Buffer, contentType: string): Promise<string> {
    const privateObjectDir = this.getPrivateObjectDir();
    const objectId = randomUUID();
    const fullPath = `${privateObjectDir}/uploads/${objectId}`;
    const { bucketName, objectName } = parseObjectPath(fullPath);
    const file = getStoredObjectFile(bucketName, objectName);
    await file.save(buffer, { contentType, resumable: false });
    const privatePrefix = privateObjectDir.replace(/^\/+/, "").split("/").slice(1).join("/");
    const storedKey = privatePrefix && objectName.startsWith(`${privatePrefix}/`)
      ? objectName.slice(privatePrefix.length + 1)
      : objectName;
    return `/objects/${storedKey}`;
  }

  async uploadPublicBuffer(relativePath: string, buffer: Buffer, contentType: string): Promise<void> {
    if (relativePath.startsWith("/") || relativePath.split("/").some((part) => !part || part === "." || part === "..")) {
      throw new Error("Public object path must be a safe relative path.");
    }
    const publicPath = `${this.getPublicObjectSearchPaths()[0]}/${relativePath}`;
    const { bucketName, objectName } = parseObjectPath(publicPath);
    await uploadStoredObject(bucketName, objectName, buffer, {
      contentType,
      cacheControl: "public, max-age=86400",
    });
  }

  // Permanently delete an "/objects/..." entity. Used to purge sensitive,
  // single-use uploads (e.g. a source selfie) once they've served their purpose.
  // Never throws — returns false if the object is missing or deletion fails.
  async deleteObject(objectPath: string): Promise<boolean> {
    try {
      const file = await this.getObjectEntityFile(objectPath);
      await file.delete({ ignoreNotFound: true });
      return true;
    } catch {
      return false;
    }
  }

  // Mint a short-lived, publicly-fetchable signed GET URL for an existing
  // "/objects/..." entity. Needed so an EXTERNAL service (e.g. the image model)
  // can fetch an otherwise access-protected object directly over HTTPS.
  async signDownloadURL(objectPath: string, ttlSec = 900): Promise<string> {
    const file = await this.getObjectEntityFile(objectPath);
    return signStoredObjectURL({
      bucketName: file.bucket.name,
      objectName: file.name,
      method: "GET",
      ttlSec,
    });
  }

  async getObjectEntityFile(objectPath: string): Promise<StoredObjectFile> {
    if (!objectPath.startsWith("/objects/")) {
      throw new ObjectNotFoundError();
    }

    const parts = objectPath.slice(1).split("/");
    if (parts.length < 2) {
      throw new ObjectNotFoundError();
    }

    const entityId = parts.slice(1).join("/");
    let entityDir = this.getPrivateObjectDir();
    if (!entityDir.endsWith("/")) {
      entityDir = `${entityDir}/`;
    }
    const objectEntityPath = `${entityDir}${entityId}`;
    const { bucketName, objectName } = parseObjectPath(objectEntityPath);
    const objectFile = getStoredObjectFile(bucketName, objectName);
    const [exists] = await objectFile.exists();
    if (!exists) {
      throw new ObjectNotFoundError();
    }
    return objectFile;
  }

  normalizeObjectEntityPath(rawPath: string): string {
    if (rawPath.startsWith("https://") && getObjectStorageProvider() === "r2") {
      const url = new URL(rawPath);
      const r2Path = url.pathname;
      const privateDirectory = this.getPrivateObjectDir();
      const prefix = `/${privateDirectory.replace(/^\/+|\/+$/g, "")}/`;
      if (r2Path.startsWith(prefix)) {
        return `/objects/${r2Path.slice(prefix.length)}`;
      }
      return r2Path;
    }
    if (!rawPath.startsWith("https://storage.googleapis.com/")) {
      return rawPath;
    }

    const url = new URL(rawPath);
    const rawObjectPath = url.pathname;

    let objectEntityDir = this.getPrivateObjectDir();
    if (!objectEntityDir.endsWith("/")) {
      objectEntityDir = `${objectEntityDir}/`;
    }

    if (!rawObjectPath.startsWith(objectEntityDir)) {
      return rawObjectPath;
    }

    const entityId = rawObjectPath.slice(objectEntityDir.length);
    return `/objects/${entityId}`;
  }

  async trySetObjectEntityAclPolicy(
    rawPath: string,
    aclPolicy: ObjectAclPolicy
  ): Promise<string> {
    const normalizedPath = this.normalizeObjectEntityPath(rawPath);
    if (!normalizedPath.startsWith("/")) {
      return normalizedPath;
    }

    const objectFile = await this.getObjectEntityFile(normalizedPath);
    await setObjectAclPolicy(objectFile, aclPolicy);
    return normalizedPath;
  }

  async canAccessObjectEntity({
    userId,
    objectFile,
    requestedPermission,
  }: {
    userId?: string;
    objectFile: StoredObjectFile;
    requestedPermission?: ObjectPermission;
  }): Promise<boolean> {
    return canAccessObject({
      userId,
      objectFile,
      requestedPermission: requestedPermission ?? ObjectPermission.READ,
    });
  }
}

function parseObjectPath(path: string): {
  bucketName: string;
  objectName: string;
} {
  if (!path.startsWith("/")) {
    path = `/${path}`;
  }
  const pathParts = path.split("/");
  if (pathParts.length < 3) {
    throw new Error("Invalid path: must contain at least a bucket name");
  }

  const bucketName = pathParts[1];
  const objectName = pathParts.slice(2).join("/");

  return {
    bucketName,
    objectName,
  };
}

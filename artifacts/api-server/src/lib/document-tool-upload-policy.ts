import { isAllowedBusinessUploadType, normalizeBusinessUploadType } from "./business-file-upload-policy";

export const MAX_DOCUMENT_TOOL_UPLOAD_BYTES = 512 * 1024 * 1024;

export type DocumentToolUpload = {
  name: string;
  size: number;
  contentType: string;
};

export function parseDocumentToolUpload(value: unknown): DocumentToolUpload | null {
  if (!value || typeof value !== "object") return null;
  const body = value as Record<string, unknown>;
  const name = typeof body.name === "string" ? body.name.trim() : "";
  const size = body.size;
  const contentType = normalizeBusinessUploadType(body.contentType);

  if (
    !name ||
    name.length > 500 ||
    !isAllowedBusinessUploadType(contentType) ||
    !Number.isSafeInteger(size) ||
    (size as number) < 1 ||
    (size as number) > MAX_DOCUMENT_TOOL_UPLOAD_BYTES
  ) {
    return null;
  }

  return { name, size: size as number, contentType };
}

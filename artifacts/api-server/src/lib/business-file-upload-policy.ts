const ALLOWED_BUSINESS_UPLOAD_TYPES = new Set([
  "application/json",
  "application/pdf",
  "application/rtf",
  "application/vnd.ms-excel",
  "application/vnd.ms-powerpoint",
  "application/vnd.ms-word",
  "application/vnd.oasis.opendocument.presentation",
  "application/vnd.oasis.opendocument.spreadsheet",
  "application/vnd.oasis.opendocument.text",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "image/gif",
  "image/jpeg",
  "image/png",
  "image/webp",
  "text/csv",
  "text/markdown",
  "text/plain",
  "audio/aac",
  "audio/flac",
  "audio/mp4",
  "audio/mpeg",
  "audio/ogg",
  "audio/wav",
  "audio/webm",
  "video/mp4",
  "video/mpeg",
  "video/quicktime",
  "video/webm",
]);

export function normalizeBusinessUploadType(value: unknown): string {
  return typeof value === "string" ? value.split(";", 1)[0].trim().toLowerCase() : "";
}

export function isAllowedBusinessUploadType(value: unknown): boolean {
  return ALLOWED_BUSINESS_UPLOAD_TYPES.has(normalizeBusinessUploadType(value));
}

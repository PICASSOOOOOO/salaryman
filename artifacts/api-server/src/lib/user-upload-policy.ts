const ALLOWED_USER_UPLOAD_TYPES = new Set([
  "audio/aac",
  "audio/aiff",
  "audio/flac",
  "audio/mp4",
  "audio/mpeg",
  "audio/ogg",
  "audio/opus",
  "audio/wav",
  "audio/webm",
  "audio/x-aiff",
  "audio/x-wav",
  "image/jpeg",
  "image/png",
  "image/webp",
]);

export const MAX_USER_UPLOAD_BYTES = 512 * 1024 * 1024;
export const MAX_USER_IMAGE_UPLOAD_BYTES = 25 * 1024 * 1024;

export function normalizeUserUploadType(value: unknown): string {
  return typeof value === "string" ? value.split(";", 1)[0].trim().toLowerCase() : "";
}

export function isAllowedUserUploadType(value: unknown): boolean {
  return ALLOWED_USER_UPLOAD_TYPES.has(normalizeUserUploadType(value));
}

import { z } from "zod";

export const RequestUploadUrlBody = z.object({
  name: z.string().trim().min(1).max(500),
  size: z.number().int().min(1).max(512 * 1024 * 1024),
  contentType: z.string().trim().min(1).max(100),
});

export const RequestUploadUrlResponse = z.object({
  uploadURL: z.string(),
  objectPath: z.string(),
  metadata: z.object({
    name: z.string(),
    size: z.number().optional(),
    contentType: z.string(),
  }).optional(),
});

export type RequestUploadUrlBodyType = z.infer<typeof RequestUploadUrlBody>;
export type RequestUploadUrlResponseType = z.infer<typeof RequestUploadUrlResponse>;

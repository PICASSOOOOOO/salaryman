import {
  GetPrivateResumeDataResponse,
  UpdatePrivateResumeDataBody,
  UpdatePrivateResumeDataResponse,
} from "@workspace/api-zod";
import type { z } from "zod/v4";
import { apiFetch } from "./api-client";

export type PrivateResumeData = z.infer<typeof GetPrivateResumeDataResponse>;
export type PrivateResumeDataUpdate = z.infer<typeof UpdatePrivateResumeDataBody>;

export async function readPrivateResumeData(): Promise<PrivateResumeData> {
  const response = await apiFetch("/api/account/private-resume", {
    method: "GET",
    redirectOnUnauthorized: true,
  });
  if (!response.ok) throw new Error("Could not load your securely stored resume data");
  return GetPrivateResumeDataResponse.parse(await response.json());
}

export async function writePrivateResumeData(
  update: PrivateResumeDataUpdate,
): Promise<PrivateResumeData> {
  const parsed = UpdatePrivateResumeDataBody.parse(update);
  const response = await apiFetch("/api/account/private-resume", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(parsed),
  });
  if (!response.ok) throw new Error("Could not save your resume data securely");
  return UpdatePrivateResumeDataResponse.parse(await response.json());
}

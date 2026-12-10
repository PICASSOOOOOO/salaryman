import { beforeEach, describe, expect, it, vi } from "vitest";

const apiFetch = vi.hoisted(() => vi.fn());
vi.mock("./api-client", () => ({ apiFetch }));

import { readPrivateResumeData, writePrivateResumeData } from "./private-resume-data";

describe("private resume data API", () => {
  beforeEach(() => apiFetch.mockReset());

  it("reads the validated response from the authenticated account route", async () => {
    apiFetch.mockResolvedValue({
      ok: true,
      json: async () => ({ resumeBuilderData: { summary: "Private" }, jobCommandResume: null }),
    });

    await expect(readPrivateResumeData()).resolves.toEqual({
      resumeBuilderData: { summary: "Private" },
      jobCommandResume: null,
    });
    expect(apiFetch).toHaveBeenCalledWith("/api/account/private-resume", {
      method: "GET",
      redirectOnUnauthorized: true,
    });
  });

  it("writes only the requested resume field and validates the response", async () => {
    apiFetch.mockResolvedValue({
      ok: true,
      json: async () => ({ resumeBuilderData: null, jobCommandResume: "Updated resume" }),
    });

    await expect(writePrivateResumeData({ jobCommandResume: "Updated resume" }))
      .resolves.toEqual({ resumeBuilderData: null, jobCommandResume: "Updated resume" });
    expect(apiFetch).toHaveBeenCalledWith("/api/account/private-resume", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ jobCommandResume: "Updated resume" }),
    });
  });

  it("rejects failed requests instead of reporting a false save", async () => {
    apiFetch.mockResolvedValue({ ok: false, status: 500 });
    await expect(writePrivateResumeData({ jobCommandResume: "Private" }))
      .rejects.toThrow("Could not save your resume data securely");
  });
});

import { Router, type IRouter } from "express";
import { db, privateResumeDataTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import {
  GetPrivateResumeDataResponse,
  UpdatePrivateResumeDataResponse,
  UpdatePrivateResumeDataBody,
} from "@workspace/api-zod";

const router: IRouter = Router();

router.get("/account/private-resume", async (req, res): Promise<void> => {
  if (!req.isAuthenticated()) {
    res.status(401).json({ error: "Login required" });
    return;
  }

  try {
    const [row] = await db
      .select({
        resumeBuilderData: privateResumeDataTable.resumeBuilderData,
        jobCommandResume: privateResumeDataTable.jobCommandResume,
      })
      .from(privateResumeDataTable)
      .where(eq(privateResumeDataTable.userId, req.user.id));
    res.json(GetPrivateResumeDataResponse.parse({
      resumeBuilderData: row?.resumeBuilderData ?? null,
      jobCommandResume: row?.jobCommandResume ?? null,
    }));
  } catch (err) {
    req.log.error({ err }, "Failed to load encrypted resume data");
    res.status(500).json({ error: "Failed to load resume data" });
  }
});

router.put("/account/private-resume", async (req, res): Promise<void> => {
  if (!req.isAuthenticated()) {
    res.status(401).json({ error: "Login required" });
    return;
  }

  const parsed = UpdatePrivateResumeDataBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  if (parsed.data.resumeBuilderData === undefined && parsed.data.jobCommandResume === undefined) {
    res.status(400).json({ error: "At least one resume field is required" });
    return;
  }
  if (JSON.stringify(parsed.data).length > 100_000) {
    res.status(413).json({ error: "Resume data exceeds the allowed size" });
    return;
  }

  try {
    const [row] = await db
      .insert(privateResumeDataTable)
      .values({
        userId: req.user.id,
        resumeBuilderData: parsed.data.resumeBuilderData ?? null,
        jobCommandResume: parsed.data.jobCommandResume ?? null,
      })
      .onConflictDoUpdate({
        target: privateResumeDataTable.userId,
        set: {
          ...(parsed.data.resumeBuilderData !== undefined
            ? { resumeBuilderData: parsed.data.resumeBuilderData }
            : {}),
          ...(parsed.data.jobCommandResume !== undefined
            ? { jobCommandResume: parsed.data.jobCommandResume }
            : {}),
          updatedAt: new Date(),
        },
      })
      .returning({
        resumeBuilderData: privateResumeDataTable.resumeBuilderData,
        jobCommandResume: privateResumeDataTable.jobCommandResume,
      });
    res.json(UpdatePrivateResumeDataResponse.parse({
      resumeBuilderData: row?.resumeBuilderData ?? null,
      jobCommandResume: row?.jobCommandResume ?? null,
    }));
  } catch (err) {
    req.log.error({ err }, "Failed to save encrypted resume data");
    res.status(500).json({ error: "Failed to save resume data" });
  }
});

export default router;

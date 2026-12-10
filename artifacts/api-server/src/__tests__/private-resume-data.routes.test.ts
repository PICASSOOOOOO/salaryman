import { afterAll, beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import type { Express } from "express";
import { actAs, buildApp, cleanupTestData, createUser, setAuthed } from "./helpers/commsTestApp";

let app: Express;

beforeAll(() => {
  app = buildApp();
});

afterAll(async () => {
  await cleanupTestData();
});

describe("private resume data route", () => {
  it("requires authentication before reading private resume data", async () => {
    setAuthed(false);
    const response = await request(app).get("/api/account/private-resume");
    expect(response.status).toBe(401);
  });

  it("requires authentication before writing private resume data", async () => {
    const response = await request(app)
      .put("/api/account/private-resume")
      .send({ jobCommandResume: "private" });
    expect(response.status).toBe(401);
  });

  it("rejects empty updates instead of clearing either saved field", async () => {
    const user = await createUser();
    actAs(user);

    const response = await request(app)
      .put("/api/account/private-resume")
      .send({});
    expect(response.status).toBe(400);
  });

  it("stores encrypted resume fields per user and preserves independent partial updates", async () => {
    const owner = await createUser();
    const otherUser = await createUser();
    actAs(owner);

    const firstSave = await request(app)
      .put("/api/account/private-resume")
      .send({ jobCommandResume: "Confidential career history" });
    expect(firstSave.status).toBe(200);
    const secondSave = await request(app)
      .put("/api/account/private-resume")
      .send({ resumeBuilderData: { contact: { email: "private@example.test" } } });
    expect(secondSave.status).toBe(200);
    const ownerRead = await request(app).get("/api/account/private-resume");
    expect(ownerRead.body).toEqual({
      resumeBuilderData: { contact: { email: "private@example.test" } },
      jobCommandResume: "Confidential career history",
    });

    actAs(otherUser);
    const otherRead = await request(app).get("/api/account/private-resume");
    expect(otherRead.status).toBe(200);
    expect(otherRead.body).toEqual({ resumeBuilderData: null, jobCommandResume: null });
  });
});

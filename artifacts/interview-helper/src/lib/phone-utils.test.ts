import { describe, expect, it } from "vitest";
import { sanitizeActiveCallSnapshots } from "./phone-utils";

describe("active-call browser snapshot", () => {
  it("keeps only opaque call state and omits contact and transcript data", () => {
    const snapshots = sanitizeActiveCallSnapshots([{
      callSid: "CA01234567890123456789012345678901",
      phone: "+15550000000",
      name: "Sample Contact",
      status: "in-progress",
      startTime: 10,
      elapsed: 4,
      contactId: 15,
      leadId: 22,
      leadStatus: "qualified",
      company: "Example LLC",
      liveTranscript: "private call content",
      conferenceName: "private-room",
      muted: true,
    }]);

    expect(snapshots).toEqual([{
      callSid: "CA01234567890123456789012345678901",
      phone: "",
      name: "",
      status: "in-progress",
      startTime: 10,
      elapsed: 4,
      muted: true,
    }]);
  });
});

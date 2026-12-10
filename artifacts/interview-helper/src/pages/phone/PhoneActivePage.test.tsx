import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

const fixtures = vi.hoisted(() => ({
  apiFetch: vi.fn(),
  activeCalls: [] as Array<Record<string, unknown>>,
  setActiveCalls: vi.fn(),
  isMobile: false,
  navigate: vi.fn(),
  hubNavigate: vi.fn(() => false),
  connectToConference: vi.fn(async () => undefined),
  toggleMute: vi.fn(async () => ({ ok: true })),
  toggleHold: vi.fn(async () => ({ ok: true })),
  transferCall: vi.fn(async () => ({ ok: true })),
  hangupOne: vi.fn(async () => ({ ok: true })),
  hangupAll: vi.fn(async () => ({ ok: true })),
}));

vi.mock("@/lib/api-client", () => ({ apiFetch: fixtures.apiFetch }));
vi.mock("@/hooks/use-mobile", () => ({
  useIsMobile: () => fixtures.isMobile,
  useBoomerMode: () => [false],
}));
vi.mock("@/hooks/use-auth", () => ({
  useAuth: () => ({ user: { id: "test-user" }, isAuthenticated: true, isLoading: false }),
}));
vi.mock("wouter", () => ({
  useLocation: () => ["/phone/active", fixtures.navigate],
}));
vi.mock("./CalllHomeContext", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./CalllHomeContext")>()),
  useCalllHomeNavigate: () => fixtures.hubNavigate,
}));
vi.mock("@/contexts/ActiveCallContext", () => ({
  useActiveCallContext: () => ({
    activeCalls: fixtures.activeCalls,
    setActiveCalls: fixtures.setActiveCalls,
    toggleMute: fixtures.toggleMute,
    toggleHold: fixtures.toggleHold,
    transferCall: fixtures.transferCall,
    hangupOne: fixtures.hangupOne,
    hangupAll: fixtures.hangupAll,
  }),
}));
vi.mock("@/contexts/TwilioDeviceContext", () => ({
  useTwilioDeviceContext: () => ({ connectToConference: fixtures.connectToConference }),
}));
vi.mock("@/hooks/useReliableOutboundBridge", () => ({
  useReliableOutboundBridge: () => vi.fn(async (create: () => Promise<unknown>) => create()),
}));

import PhoneActivePage from "./PhoneActivePage";

function response(payload: Record<string, unknown>) {
  return { ok: true, status: 200, json: vi.fn().mockResolvedValue(payload) };
}

describe("CALLL HOME active CRM call", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    vi.stubGlobal("__BUILD_VERSION__", "test");
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    fixtures.isMobile = false;
    fixtures.activeCalls = [{
      callSid: "CAactive-crm",
      phone: "+15551234567",
      name: "Jordan Lee",
      status: "ringing",
      startTime: Date.now(),
      elapsed: 2,
      direction: "outbound",
      contactId: 101,
      leadId: 1,
      leadStatus: "new",
      company: "Northstar",
    }];
    fixtures.setActiveCalls.mockReset();
    fixtures.apiFetch.mockReset().mockImplementation((url: string) => {
      if (url.includes("/twilio/dialing/1/attempts")) {
        return Promise.resolve(response({
          session: {
            id: 1,
            status: "running",
            dialedCount: 1,
            totalNumbers: 1,
            settingsJson: JSON.stringify({ crmOrgId: 9 }),
          },
          attempts: [],
        }));
      }
      if (url.includes("/api/leads/1")) {
        return Promise.resolve(response({ lead: { id: 1, status: "proposal" } }));
      }
      return Promise.resolve(response({}));
    });
    fixtures.navigate.mockReset();
    fixtures.hubNavigate.mockReset().mockReturnValue(false);
    fixtures.connectToConference.mockClear();
    sessionStorage.setItem("phone_dialing_session", JSON.stringify({
      id: 1,
      mode: "power",
      total: 1,
      dialed: 1,
      queue: [{
        phone: "+15551234567",
        name: "Jordan Lee",
        company: "Northstar",
        contactId: 101,
        leadId: 1,
        leadStatus: "new",
        consentGiven: true,
      }],
      canEditLeadStatus: true,
    }));
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
    sessionStorage.removeItem("phone_dialing_session");
  });

  it("shows call and CRM stages together and saves a lead-stage change", async () => {
    await act(async () => {
      root.render(<PhoneActivePage />);
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    expect(container.textContent).toContain("RINGING");
    expect(container.textContent).toContain("CRM LEAD");
    const stageSelect = container.querySelector<HTMLSelectElement>('select[aria-label="CRM lead stage for Jordan Lee"]');
    expect(stageSelect?.value).toBe("new");
    expect(stageSelect?.disabled).toBe(false);

    await act(async () => {
      if (!stageSelect) throw new Error("Missing CRM lead stage control");
      stageSelect.value = "proposal";
      stageSelect.dispatchEvent(new Event("change", { bubbles: true }));
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    const update = fixtures.apiFetch.mock.calls.find(([url, init]) =>
      String(url).includes("/api/leads/1") && init?.method === "PATCH",
    );
    expect(update).toBeDefined();
    expect(JSON.parse(update?.[1]?.body as string)).toEqual({ status: "proposal" });
    const savedSession = JSON.parse(sessionStorage.getItem("phone_dialing_session") ?? "{}");
    expect(savedSession).toMatchObject({ id: 1, mode: "power" });
    expect(savedSession).not.toHaveProperty("queue");
    expect(JSON.stringify(savedSession)).not.toContain("Jordan Lee");
    expect(JSON.stringify(savedSession)).not.toContain("+15550000000");
  });
});

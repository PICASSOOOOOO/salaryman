import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

const fixtures = vi.hoisted(() => ({
  apiFetch: vi.fn(),
  isMobile: false,
  navigate: vi.fn(),
  hubNavigate: vi.fn(() => false),
  bridgeOutbound: vi.fn(),
  addActiveCallsBatch: vi.fn(),
}));

vi.mock("@/lib/api-client", () => ({ apiFetch: fixtures.apiFetch }));
vi.mock("@/hooks/use-mobile", () => ({
  useIsMobile: () => fixtures.isMobile,
  useBoomerMode: () => [false],
}));
vi.mock("@/hooks/use-plan", () => ({
  usePlan: () => ({ features: new Set(["phone_advanced"]) }),
}));
vi.mock("wouter", () => ({
  useLocation: () => ["/phone", fixtures.navigate],
}));
vi.mock("./CalllHomeContext", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./CalllHomeContext")>()),
  useCalllHomeNavigate: () => fixtures.hubNavigate,
}));
vi.mock("@/hooks/useReliableOutboundBridge", () => ({
  useReliableOutboundBridge: () => fixtures.bridgeOutbound,
}));
vi.mock("./PhoneCountrySelect", () => ({
  PhoneCountrySelect: ({ value, onChange }: { value: string; onChange: (value: string) => void }) => (
    <select aria-label="Local number country" value={value} onChange={(event) => onChange(event.target.value)}>
      <option value="US">United States</option>
    </select>
  ),
}));
vi.mock("@/lib/phone-utils", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/phone-utils")>();
  return { ...actual, addActiveCallsBatch: fixtures.addActiveCallsBatch };
});

import PhoneSessionsPage from "./PhoneSessionsPage";

const eligibleLead = {
  id: 1,
  leadId: 1,
  contactId: 101,
  name: "Jordan Lee",
  phone: "+15551234567",
  company: "Northstar",
  leadStatus: "qualified",
  phoneCallPermission: true,
  dialable: true,
  unavailableReason: null,
};
const blockedLead = {
  id: 2,
  leadId: 2,
  contactId: null,
  name: "Taylor Morgan",
  phone: "+15557654321",
  company: "Acme",
  leadStatus: "new",
  phoneCallPermission: false,
  dialable: false,
  unavailableReason: "Recorded phone-call permission is required.",
};

function response(status: number, payload: Record<string, unknown>) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: vi.fn().mockResolvedValue(payload),
  };
}

describe("CALLL HOME CRM autodialer", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    vi.stubGlobal("__BUILD_VERSION__", "test");
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    fixtures.isMobile = false;
    fixtures.navigate.mockReset();
    fixtures.hubNavigate.mockReset().mockReturnValue(false);
    fixtures.addActiveCallsBatch.mockReset();
    fixtures.apiFetch.mockReset().mockImplementation((url: string) => {
      if (url.includes("/twilio/dialing/queue")) {
        return Promise.resolve(response(200, {
          queue: [eligibleLead, blockedLead],
          canEditLeadStatus: true,
        }));
      }
      if (url.includes("/twilio/dialing/policy")) {
        return Promise.resolve(response(200, {
          policy: { maxConcurrency: 3, minDelaySeconds: 1, maxQueueSize: 250 },
          canManage: false,
        }));
      }
      if (url.includes("/twilio/dialing/start")) {
        return Promise.resolve(response(200, {
          ok: true,
          sessionId: 55,
          mode: "auto",
          calls: [{
            ok: true,
            phone: eligibleLead.phone,
            name: eligibleLead.name,
            callSid: "CAautodialer-test",
            status: "queued",
            leadId: eligibleLead.leadId,
            contactId: eligibleLead.contactId,
            leadStatus: eligibleLead.leadStatus,
            company: eligibleLead.company,
          }],
          queue: [{
            phone: eligibleLead.phone,
            name: eligibleLead.name,
            company: eligibleLead.company,
            contactId: eligibleLead.contactId,
            leadId: eligibleLead.leadId,
            leadStatus: eligibleLead.leadStatus,
            consentGiven: true,
          }],
          settings: { concurrency: 1, delayBetweenCalls: 5, crmCanEditLeadStatus: true },
          paused: false,
        }));
      }
      return Promise.resolve(response(200, {}));
    });
    fixtures.bridgeOutbound.mockReset().mockImplementation(async (create: () => Promise<unknown>) => create());
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
  });

  it("loads the org CRM queue without starting any calls until the user starts a session", async () => {
    await act(async () => {
      root.render(<PhoneSessionsPage />);
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    expect(container.textContent).toContain("Jordan Lee");
    expect(container.textContent).toContain("QUALIFIED");
    expect(container.textContent).toContain("Taylor Morgan");
    expect(container.textContent).toContain("Recorded phone-call permission is required.");
    expect(container.querySelector<HTMLButtonElement>('button[disabled]')?.textContent).toContain("START SESSION");
    expect(fixtures.apiFetch.mock.calls.some(([url]) => String(url).includes("/twilio/dialing/start"))).toBe(false);

    await act(async () => {
      container.querySelector<HTMLElement>('[data-testid="queue-lead-1"]')?.click();
    });
    expect(container.querySelector<HTMLElement>('[data-testid="queue-lead-2"]')?.getAttribute("aria-disabled")).toBe("true");

    await act(async () => {
      [...container.querySelectorAll("button")].find((button) => button.textContent?.includes("START SESSION"))?.click();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(fixtures.apiFetch.mock.calls.some(([url]) => String(url).includes("/twilio/dialing/start"))).toBe(true);
    const startRequest = fixtures.apiFetch.mock.calls.find(([url]) => String(url).includes("/twilio/dialing/start"));
    expect(JSON.parse(startRequest?.[1]?.body as string)).toMatchObject({ leadIds: [1] });
  });

  it("uses a single-column queue at narrow mobile widths", async () => {
    fixtures.isMobile = true;
    await act(async () => {
      root.render(<PhoneSessionsPage />);
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(container.querySelector<HTMLElement>('[data-testid="autodialer-main-grid"]')?.style.gridTemplateColumns).toBe("1fr");
    expect(container.querySelector('[data-testid="queue-lead-1"]')).not.toBeNull();
  });
});

// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

const mocks = vi.hoisted(() => ({
  data: {
    primaryEmail: "primary@example.test",
    linkedEmails: [
      { id: "linked-1", email: "avery.long.secondary.address@example.test" },
    ],
    maxEmails: 3,
    remainingSlots: 1,
  } as any,
  fetch: vi.fn(),
  confirm: vi.fn(() => true),
}));

vi.mock("@/lib/api-client", () => ({
  apiFetch: (...args: unknown[]) => mocks.fetch(...args),
  apiUrl: (path: string) => `/preview${path}`,
}));

import ReplitSignInEmails from "./ReplitSignInEmails";

let root: Root;
let container: HTMLDivElement;

async function render() {
  await act(async () => {
    root.render(<ReplitSignInEmails />);
  });
}

beforeEach(async () => {
  mocks.data = {
    primaryEmail: "primary@example.test",
    linkedEmails: [
      { id: "linked-1", email: "avery.long.secondary.address@example.test" },
    ],
    maxEmails: 3,
    remainingSlots: 1,
  };
  mocks.fetch.mockReset().mockImplementation(async (path: string, options?: RequestInit) => {
    if (options?.method === "DELETE") {
      mocks.data = { ...mocks.data, linkedEmails: [], remainingSlots: 2 };
      return { ok: true, json: async () => ({ success: true }) };
    }
    return { ok: true, json: async () => mocks.data };
  });
  window.confirm = mocks.confirm;
  window.innerWidth = 320;
  window.history.replaceState({}, "", "/profile");
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await render();
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

describe("ReplitSignInEmails", () => {
  it("shows the primary address, linked sign-in, count, and add link", () => {
    expect(container.textContent).toContain("primary@example.test");
    expect(container.textContent).toContain("avery.long.secondary.address@example.test");
    expect(container.textContent).toContain("1 LEFT");

    const email = Array.from(container.querySelectorAll("span")).find((span) =>
      span.textContent === "avery.long.secondary.address@example.test",
    );
    expect(email?.className).toContain("break-all");

    const addLink = container.querySelector<HTMLAnchorElement>('a[href*="/api/auth/replit/connect"]');
    expect(addLink?.target).toBe("_top");
    expect(addLink?.href).toContain("returnTo=%2Fprofile");
  });

  it("removes only the selected linked identity and refreshes the list", async () => {
    const remove = container.querySelector<HTMLButtonElement>('button[aria-label="Remove avery.long.secondary.address@example.test"]');
    expect(remove).not.toBeNull();
    await act(async () => remove?.click());

    expect(mocks.confirm).toHaveBeenCalled();
    expect(mocks.fetch).toHaveBeenCalledWith(
      "/api/auth/replit/emails/linked-1",
      { method: "DELETE" },
    );
    expect(container.textContent).not.toContain("avery.long.secondary.address@example.test");
    expect(container.textContent).toContain("2 LEFT");
  });
});

import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  agentOptions: [] as any[],
  fetch: vi.fn(),
  resolve4: vi.fn(),
  resolve6: vi.fn(),
}));

vi.mock("node:dns/promises", () => ({
  default: { resolve4: mocks.resolve4, resolve6: mocks.resolve6 },
}));

vi.mock("undici", () => ({
  Agent: class {
    constructor(options: unknown) {
      mocks.agentOptions.push(options);
    }
    destroy() {
      return Promise.resolve();
    }
  },
  fetch: mocks.fetch,
}));

import { SafeFetchError, safeFetch } from "./safe-fetch";

describe("safeFetch", () => {
  beforeEach(() => {
    mocks.agentOptions.length = 0;
    mocks.resolve4.mockReset().mockResolvedValue(["93.184.216.34"]);
    mocks.resolve6.mockReset().mockResolvedValue([]);
    mocks.fetch.mockReset().mockResolvedValue(new Response("safe"));
  });

  it("pins the connection to the public address that passed validation", async () => {
    const response = await safeFetch("https://example.test/resource");
    const init = mocks.fetch.mock.calls[0][1];
    const lookup = mocks.agentOptions[0].connect.lookup;
    const callbackResult = await new Promise<unknown[]>((resolve, reject) => {
      lookup("example.test", {}, (...args: unknown[]) => {
        if (args[0]) reject(args[0]);
        else resolve(args);
      });
    });

    expect(await response.text()).toBe("safe");
    expect(callbackResult).toEqual([null, "93.184.216.34", 4]);
    expect(init.dispatcher).toBeDefined();
  });

  it("rejects a hostname that resolves to any private address before fetching", async () => {
    mocks.resolve4.mockResolvedValue(["93.184.216.34", "169.254.169.254"]);

    await expect(safeFetch("https://example.test/resource")).rejects.toBeInstanceOf(SafeFetchError);
    expect(mocks.fetch).not.toHaveBeenCalled();
  });

  it("revalidates and pins redirected hosts independently", async () => {
    mocks.fetch
      .mockResolvedValueOnce(new Response(null, { status: 302, headers: { location: "https://next.test/path" } }))
      .mockResolvedValueOnce(new Response("done"));
    mocks.resolve4
      .mockResolvedValueOnce(["93.184.216.34"])
      .mockResolvedValueOnce(["1.1.1.1"]);

    await safeFetch("https://first.test/start");

    expect(mocks.fetch).toHaveBeenCalledTimes(2);
    expect(mocks.agentOptions).toHaveLength(2);
    const secondLookup = mocks.agentOptions[1].connect.lookup;
    const callbackResult = await new Promise<unknown[]>((resolve, reject) => {
      secondLookup("next.test", {}, (...args: unknown[]) => {
        if (args[0]) reject(args[0]);
        else resolve(args);
      });
    });
    expect(callbackResult).toEqual([null, "1.1.1.1", 4]);
  });
});

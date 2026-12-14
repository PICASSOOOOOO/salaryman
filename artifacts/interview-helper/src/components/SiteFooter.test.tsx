// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { SiteFooter } from "./SiteFooter";

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe("SiteFooter", () => {
  it("shows the requested company address and direct legal links", async () => {
    await act(async () => {
      root.render(<SiteFooter />);
    });

    expect(container.textContent).toContain("Picasso AI LLC, 375 Redondo Ave #287, Long Beach, CA 90814");
    const links = Array.from(container.querySelectorAll("a")).map((link) => ({
      label: link.textContent?.trim(),
      href: link.getAttribute("href"),
    }));
    expect(links).toEqual([
      { label: "Terms", href: "/legal/terms" },
      { label: "Privacy", href: "/legal/privacy" },
      { label: "SMS terms", href: "/sms-disclaimer" },
      { label: "Contact", href: "/legal/contact" },
      { label: "Updates", href: "/updates" },
    ]);
  });
});

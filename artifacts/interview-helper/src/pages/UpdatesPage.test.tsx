// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import changelog from "@/changelog.json";
import UpdatesPage from "./UpdatesPage";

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

describe("UpdatesPage", () => {
  it("renders every release and every patch from CHANGELOG.json", async () => {
    await act(async () => {
      root.render(<UpdatesPage />);
    });

    const expectedPatches = changelog.reduce((total, release) => total + release.changes.length, 0);
    expect(container.querySelectorAll("details")).toHaveLength(changelog.length);
    expect(container.querySelectorAll("li")).toHaveLength(expectedPatches);
    expect(container.textContent).toContain(changelog[0].version);
    expect(container.textContent).toContain(changelog[changelog.length - 1].version);
  });
});

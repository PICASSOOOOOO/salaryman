import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const root = resolve(import.meta.dirname, "..");
const source = (path: string) => readFileSync(resolve(root, path), "utf8");

describe("frontend startup boundaries", () => {
  it("keeps optional bootstrap work behind the first paint", () => {
    const main = source("main.tsx");
    expect(main).not.toMatch(/^import .*errorReporter/m);
    expect(main).not.toMatch(/^import .*global-ui-sound/m);
    expect(main).toContain('import("./lib/errorReporter")');
    expect(main).toContain("armAudioAutoUnlock();");
    expect(main).toContain("installDeferredGlobalUiSound();");
  });

  it("removes Replit-injected feedback controls from every route", () => {
    const main = source("main.tsx");
    expect(main).toContain("replit-agent-inbox-widget");
    expect(main).toContain("replit-cdn.com/feedback-widget/");
    expect(main).toContain("new MutationObserver(removeReplitInjectedUi)");
  });

  it("warms optional Pablo only when idle on a fast, non-data-saver connection", () => {
    const app = source("App.tsx");
    const twilio = source("contexts/TwilioDeviceContext.tsx");
    const music = source("contexts/MusicPlayerContext.tsx");
    const chat = source("components/DeferredChatPanel.tsx");

    expect(app).toContain('const Console = lazy(() => import("@/pages/Console"));');
    expect(app).not.toContain('import Console from "@/pages/Console";');
    expect(app).toContain('const PabloTerminal = lazy(loadPabloTerminal);');
    expect(app).toContain("requestIdleCallback");
    expect(app).toContain("connection?.saveData");
    expect(app).toContain('connection.effectiveType !== "4g"');
    expect(twilio).toContain("await import('@twilio/voice-sdk')");
    expect(twilio).not.toMatch(/^import \\{ Device, Call \\}/m);
    expect(music).toContain('await import("@/lib/audioConvert")');
    expect(music).not.toMatch(/^import .*audioConvert/m);
    expect(chat).not.toContain('import("@/components/ChatPanel")');
    expect(chat).toContain('navigate("/comms")');
  });

  it("keeps unfinished gameplay media off the public landing page", () => {
    const app = source("App.tsx");
    const landing = source("pages/ProfessionalHome.tsx");
    expect(app).toContain('lazy(() => import("@/pages/ProfessionalHome"))');
    expect(landing).not.toContain("<video");
    expect(landing).not.toContain(".mp4");
    expect(landing).toContain("Make work possible.");
    expect(landing).toContain("PABLO PRIME");
    expect(landing).not.toContain("PIXEL AGENTS");
    expect(landing).toContain('href: "/business/autopilot"');
  });

  it("forces successful sign-in into the requested work route", () => {
    const app = source("App.tsx");
    expect(app).toContain("window.location.replace(returnTo)");
    expect(app).toContain('?? "/"');
  });

  it("holds background auth requests until onboarding session hydration resolves", () => {
    const app = source("App.tsx");
    const heartbeat = source("hooks/use-heartbeat.ts");
    expect(app).toContain("useHeartbeat(isAuthenticated && onboardingResolved && !isLoading)");
    expect(app).toContain("if (!isAuthenticated || !onboardingResolved) return;");
    expect(heartbeat).toContain("if (!enabled || !user) return;");
  });

  it("lets route chunks own charts and syntax libraries", () => {
    const vite = source("../vite.config.ts");
    expect(vite).not.toContain('return "vendor-syntax"');
    expect(vite).not.toContain('return "vendor-markdown"');
    expect(vite).not.toContain('return "vendor-charts"');
  });

  it("releases inactive primary surfaces instead of hiding them", () => {
    const app = source("App.tsx");
    expect(app).toContain("{isHome && (");
    expect(app).toContain("{isConsoleTerminal && (");
    expect(app).not.toContain('display: isHome ? "block" : "none"');
    expect(app).not.toContain('display: isConsoleTerminal ? "block" : "none"');
  });

  it("bounds and pauses the office canvas workload", () => {
    const office = source("pixel-office/LiveOffice.tsx");
    const isoOffice = source("components/IsoOffice.tsx");
    const loop = source("pixel-office/office/engine/gameLoop.ts");
    expect(office).toContain("lowGfx ? 1 : Math.max(1, Math.min(2, window.devicePixelRatio || 1))");
    expect(office).toContain("maxFps: lowGfx ? 30 : undefined");
    expect(isoOffice).toContain("lowGfx ? 1 : Math.min(2, window.devicePixelRatio || 1)");
    expect(isoOffice).toContain("1000 / 30");
    expect(loop).toContain("document.visibilityState === 'hidden'");
    expect(loop).toContain("document.addEventListener('visibilitychange'");
    expect(loop).toContain("document.removeEventListener('visibilitychange'");
  });

  it("keeps the exterior world out of the active application", () => {
    const app = source("App.tsx");
    expect(app).not.toContain('lazy(() => import("@/pages/WorldPlay"))');
    expect(app).not.toContain('lazy(() => import("@/pages/LandRegistry"))');
    expect(app).not.toContain('lazy(() => import("@/pages/Subway"))');
    expect(app).toContain('<Route path="/world/*">{() => <GameLock><Redirect to="/desktop" /></GameLock>}</Route>');
    expect(app).toContain('<Route path="/subway">{() => <GameLock><Redirect to="/desktop" /></GameLock>}</Route>');
    expect(app).toContain('<Route path="/tower/*">{() => <GameLock><Redirect to="/desktop" /></GameLock>}</Route>');
    expect(app).toContain('<Route path="/desktop">{() => <GameLock><Redirect to={SALARYMAN_SIM_ENABLED ? SALARYMAN_SIM_PATH : "/"} /></GameLock>}</Route>');
  });
});
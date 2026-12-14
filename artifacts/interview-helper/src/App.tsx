import { apiFetch } from '@/lib/api-client';
import { Suspense, lazy, memo, useEffect, useState } from "react";
import { Switch, Route, Router as WouterRouter, useLocation, Redirect, Link } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import AbandonmentBanner from "@/components/AbandonmentBanner";
import AdSenseBanner from "@/components/AdSenseBanner";
import { useHeartbeat } from "@/hooks/use-heartbeat";
import { MobileModuleNav } from "@/components/MobileBottomBar";
import { installAppHistoryTracking } from "@/lib/app-navigation";
import { routeAccess } from "@/lib/app-route-access";
import { ProGate } from "@/components/ProGate";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { useUndoShortcut } from "@/hooks/use-undo";
import { useSwipeNavigation } from "@/hooks/useSwipeNavigation";
import { NavBarVisibilityProvider, useNavBarVisibility } from "@/hooks/use-navbar-visibility";
import { FeatureStateProvider } from "@/hooks/use-feature-state";
import { PledgeStorePopupProvider } from "@/components/PledgeStorePopup";
import { useAuth } from "@/hooks/use-auth";
import { usePageMeta } from "@/hooks/use-page-meta";
import { hydrateSettingsFromServer, initSettingsSync } from "@/lib/settings-sync";
import { hydrateOnboardingStatus, resetOnboardingStatus, useOnboardingResolved } from "@/lib/onboarding-sync";
import { ActiveCallProvider } from "@/contexts/ActiveCallContext";
import { TwilioDeviceProvider } from "@/contexts/TwilioDeviceContext";
import { MusicPlayerProvider } from "@/contexts/MusicPlayerContext";
import { isEmbedMode } from "@/lib/embed-mode";
import { sanitizeReturnPath } from "@/lib/safe-path";
import { DeviceControlBridge } from "@/components/DeviceControlBridge";
import { DeferredChatPanel } from "@/components/DeferredChatPanel";
import { SignInPage } from "@/components/SignInPrompt";
import { PHONE_ROUTE_TO_TAB } from "@/pages/phone/CalllHomeContext";

import { ClerkProvider, SignIn, SignUp, useClerk } from "@clerk/react";
import { publishableKeyFromHost } from "@clerk/react/internal";
import { dark } from "@clerk/themes";
import { NavBar } from "@/components/NavBar";
import AlphaWipeBanner from "@/components/AlphaWipeBanner";
import { isTutorialDone, isPasscodeUnlocked } from "@/lib/tutorial-progress";
import { isGameReleaseLocked } from "@/lib/game-release";
import { FEEDBACK_ENABLED } from "@/pages/feedback/release";
import {
  readLocalStoryActive,
  readStoryBeginIntent,
  clearStoryBeginIntent,
  fetchServerStoryActive,
} from "@/lib/story-gate";
import { MessageCircle } from "lucide-react";

const Home = lazy(() => import("@/pages/Home"));
const ProfessionalHome = lazy(() => import("@/pages/ProfessionalHome"));
const Console = lazy(() => import("@/pages/Console"));
const loadPabloTerminal = () => import("@/pages/PabloTerminal");
const PabloTerminal = lazy(loadPabloTerminal);
const PabloCreate = lazy(() => import("@/pages/PabloCreate"));
const Onboarding = lazy(() => import("@/pages/Onboarding"));
const PabloDeck = lazy(() => import("@/pages/PabloDeck"));
const PledgeStore = lazy(() => import("@/pages/PledgeStore"));
const DesktopDownload = lazy(() => import("@/pages/DesktopDownload"));
const Profile = lazy(() => import("@/pages/Profile"));
const SettingsWorkspace = lazy(() => import("@/pages/SettingsWorkspace"));
const SalarymanOSSettings = lazy(() => import("@/pages/SalarymanOSSettings"));
const AdminHub = lazy(() => import("@/pages/Profile").then((m) => ({ default: m.AdminHub })));
const ModeratorPanel = lazy(() => import("@/pages/ModeratorPanel"));
const ProfilePicker = lazy(() => import("@/pages/ProfilePicker"));
const MemberProfile = lazy(() => import("@/pages/MemberProfile"));
const Wallet = lazy(() => import("@/pages/Wallet"));
const GameBank = lazy(() => import("@/pages/Game/Bank"));
const GameEconomy = lazy(() => import("@/pages/Game/Economy"));
const BillboardAdmin = lazy(() => import("@/pages/BillboardAdmin"));
const MobileTerminal = lazy(() => import("@/pages/MobileTerminal"));
const SeoModule = lazy(() => import("@/pages/SeoModule"));
const NotFound = lazy(() => import("@/pages/not-found"));

const ActiveCallBar = lazy(() => import("@/components/FloatingCallBar").then((m) => ({ default: m.ActiveCallBar })));
const NotificationToaster = lazy(() => import("@/components/NotificationToaster").then((m) => ({ default: m.NotificationToaster })));
const CommandPalette = lazy(() => import("@/components/CommandPalette").then((m) => ({ default: m.CommandPalette })));

const ContactCollector = lazy(() => import("@/pages/ContactCollector"));
const Hiring = lazy(() => import("@/pages/Hiring"));
const JobOffers = lazy(() => import("@/pages/JobOffers"));
const JobBoard = lazy(() => import("@/pages/JobBoard"));
const Calendar = lazy(() => import("@/pages/Calendar"));
const Documents = lazy(() => import("@/pages/Documents"));
const ResumeBuilder = lazy(() => import("@/pages/ResumeBuilder"));
const Invoices = lazy(() => import("@/pages/Invoices"));
const Deals = lazy(() => import("@/pages/Deals"));
const CrmWorkspace = lazy(() => import("@/pages/CrmWorkspace"));
const OrgWebsite = lazy(() => import("@/pages/OrgWebsite"));
const LeadsPage = lazy(() => import("@/pages/LeadsPage"));

const DarkRoom = lazy(() => import("@/pages/DarkRoom"));
const NineteenNinetyNine = lazy(() => import("@/pages/1999"));
const ContentStudio = lazy(() => import("@/pages/ContentStudio"));
const WriterStudio = lazy(() => import("@/pages/WriterStudio"));
const Classroom = lazy(() => import("@/pages/Classroom"));
const VideoStudio = lazy(() => import("@/pages/VideoStudio"));
const SchematicDecoder = lazy(() => import("@/pages/SchematicDecoder"));
const TerrenceStudio = lazy(() => import("@/pages/TerrenceStudio"));
const MusicJukebox = lazy(() => import("@/pages/MusicJukebox"));
const Campaigns = lazy(() => import("@/pages/Campaigns"));
const PabloAutomationWorkspace = lazy(() => import("@/pages/PabloAutomationWorkspace"));
const PhoneSecretaryPage = lazy(() => import("@/pages/phone/PhoneSecretaryPage"));
const Armory = lazy(() => import("@/pages/Armory"));
const OrgHub = lazy(() => import("@/pages/OrgHub"));
const OrganizationDocuments = lazy(() => import("@/pages/OrganizationDocuments"));
const BrandKit = lazy(() => import("@/pages/BrandKit"));
const DataVault = lazy(() => import("@/pages/DataVault"));
const Colleagues = lazy(() => import("@/pages/Colleagues"));
const Comms = lazy(() => import("@/pages/Comms"));
const CyberDeck = lazy(() => import("@/pages/CyberDeck"));

const Reporting = lazy(() => import("@/pages/Reporting"));
const Dashboard = lazy(() => import("@/pages/Dashboard"));
const WorkspaceHome = lazy(() => import("@/pages/WorkspaceHome"));
const WorkspaceNotepad = lazy(() => import("@/pages/WorkspaceNotepad"));
const WorkspaceCalculator = lazy(() => import("@/pages/WorkspaceCalculator"));
const Goals = lazy(() => import("@/pages/Goals"));
const VideoAnalyzer = lazy(() => import("@/pages/VideoAnalyzer"));
const JobCommandCenter = lazy(() => import("@/pages/JobCommandCenter"));
const ClaudeTemplates = lazy(() => import("@/pages/ClaudeTemplates"));
const ProductionStudio = lazy(() => import("@/pages/ProductionStudio"));
const SceneComposer = lazy(() => import("@/pages/SceneComposer"));

const LegalHub = lazy(() => import("@/pages/legal/LegalHub"));
const LegalTerms = lazy(() => import("@/pages/legal/TermsOfService"));
const LegalPrivacy = lazy(() => import("@/pages/legal/PrivacyPolicy"));
const LegalContact = lazy(() => import("@/pages/legal/ContactPage"));
const LegalRefunds = lazy(() => import("@/pages/legal/RefundPolicy"));
const LegalReturns = lazy(() => import("@/pages/legal/ReturnPolicy"));
const LegalCancellation = lazy(() => import("@/pages/legal/CancellationPolicy"));
const LegalPromotions = lazy(() => import("@/pages/legal/PromotionsPolicy"));
const LegalRestrictions = lazy(() => import("@/pages/legal/RestrictionsPolicy"));
const SmsOptIn = lazy(() => import("@/pages/SmsOptIn"));
const SmsDisclaimer = lazy(() => import("@/pages/SmsDisclaimer"));

const BusinessHub = lazy(() => import("@/pages/BusinessHub"));
const Payroll = lazy(() => import("@/pages/Payroll"));
const GustoPayroll = lazy(() => import("@/pages/GustoPayroll"));
const Bills = lazy(() => import("@/pages/Bills"));
const Expenses = lazy(() => import("@/pages/Expenses"));
const BalanceSheet = lazy(() => import("@/pages/BalanceSheet"));
const Accounting = lazy(() => import("@/pages/Accounting"));
const TurboTax = lazy(() => import("@/pages/TurboTax"));
const TimeTracking = lazy(() => import("@/pages/TimeTracking"));
const TaskBoard = lazy(() => import("@/pages/TaskBoard"));
const TeamDirectory = lazy(() => import("@/pages/TeamDirectory"));
const Announcements = lazy(() => import("@/pages/Announcements"));
const Estimates = lazy(() => import("@/pages/Estimates"));
const Contracts = lazy(() => import("@/pages/Contracts"));
const Vendors = lazy(() => import("@/pages/Vendors"));
const ProfitLoss = lazy(() => import("@/pages/ProfitLoss"));
const Partnerships = lazy(() => import("@/pages/Partnerships"));
const OrgAccounts = lazy(() => import("@/pages/OrgAccounts"));
const MyApps = lazy(() => import("@/pages/MyApps"));
const PabloOffice = lazy(() => import("@/pages/PabloOffice"));

const CalllHomePage = lazy(() => import("@/pages/phone/CalllHomePage"));
const MeshtasticCommsPage = lazy(() => import("@/pages/MeshtasticCommsPage"));

// /phone opens CALLL HOME directly. Entitlement UX stays inside the product.
function PhoneGate({ redirectTo }: { redirectTo?: string } = {}) {
  if (redirectTo) return <Redirect to={redirectTo} />;
  return <CalllHomePage />;
}

function LegacyUpgradeRedirect() {
  const params = new URLSearchParams(window.location.search);
  params.set("view", "prime");
  return <Redirect to={`/pricing?${params.toString()}`} />;
}

function PledgeStoreRoute() {
  return <PledgeStore />;
}

const MeetPage = lazy(() => import("@/pages/MeetPage"));
const MeetLaunchPage = lazy(() => import("@/pages/MeetLaunchPage"));
const AdminTickets = lazy(() => import("@/pages/AdminTickets"));
const FeedbackAdmin = lazy(() => import("@/pages/FeedbackAdmin"));
const SiteFeedbackAdmin = lazy(() => import("@/pages/SiteFeedbackAdmin"));
const FeedbackPage = lazy(() => import("@/pages/feedback/FeedbackPage"));
const ArtLibrary = lazy(() => import("@/pages/ArtLibrary"));
const CutscenePage = lazy(() => import("@/pages/CutscenePage"));
const BotVendingMachine = lazy(() => import("@/pages/BotVendingMachine"));
const RealtyStore = lazy(() => import("@/pages/RealtyStore"));
const BusinessFloorPlanner = lazy(() => import("@/pages/BusinessFloorPlanner"));
const Marketplace = lazy(() => import("@/pages/Marketplace"));
const BusinessServices = lazy(() => import("@/pages/BusinessServices"));
const VendingMachine = lazy(() => import("@/pages/VendingMachine"));
const DevTasksAdmin = lazy(() => import("@/pages/DevTasksAdmin"));
const AlphaApply = lazy(() => import("@/pages/AlphaApply"));
const AlphaAdmin = lazy(() => import("@/pages/AlphaAdmin"));

const MediaCenter = lazy(() => import("@/pages/MediaCenter"));
const PromptSensei = lazy(() => import("@/pages/PromptSensei"));
const InsuranceHub = lazy(() => import("@/pages/InsuranceHub"));
const PlatformAPI = lazy(() => import("@/pages/PlatformAPI"));
const SocialMediaManager = lazy(() => import("@/pages/SocialMediaManager"));
const MarketingCommandCenter = lazy(() => import("@/pages/MarketingCommandCenter"));
const StemStudio = lazy(() => import("@/pages/StemStudio"));
const DesignStudio = lazy(() => import("@/pages/DesignStudio"));
const WebScraper = lazy(() => import("@/pages/WebScraper"));
const MyOffice = lazy(() => import("@/pages/MyOffice"));
const OfficeMonitor = lazy(() => import("@/pages/OfficeMonitor"));
const TheaterPage = lazy(() => import("@/pages/TheaterPage"));
const DeviceLink = lazy(() => import("@/pages/DeviceLink"));

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      retry: 1,
    },
  },
});

const basePath = import.meta.env.BASE_URL.replace(/\/$/, "");
const FULLSCREEN_ROUTES = ["/mobile", "/terminal", "/profile/admin/billboards", "/admin/billboards", "/meet", "/pablo", "/pablo/deck", "/onboarding", "/theater", "/device-link", "/sms-opt-in", "/my-office/monitor", "/1999"];

function LoadingFallback() {
  return (
    <div
      className="app-loading-screen"
      role="status"
      aria-live="polite"
      aria-label="Pablo is synchronizing this workspace"
    >
      <div className="app-loading-card">
        <div className="app-loading-signal" aria-hidden="true">
          <span />
          <span />
          <span />
          <span />
        </div>
         <p className="app-loading-label">LOADING PABLO</p>
         <p className="app-loading-detail">LOADING YOUR WORKSPACE</p>
      </div>
    </div>
  );
}

function FeatureAuthGate({ context, children, backHref }: {
  context: string;
  children: React.ReactNode;
  backHref?: string;
}) {
  const { isAuthenticated, isLoading } = useAuth();
  if (isLoading) return <LoadingFallback />;
  if (!isAuthenticated) {
    return (
      <>
        {backHref && (
          <Link
            href={backHref}
            className="fixed left-4 top-4 z-[100000] text-xs font-semibold tracking-wider text-black"
          >
            ← BACK
          </Link>
        )}
        <SignInPage context={context} />
      </>
    );
  }
  return <>{children}</>;
}

function FeatureRouteAccessFallback({
  isLoading,
  isEmbed,
  returnTo,
}: {
  isLoading: boolean;
  isEmbed: boolean;
  returnTo: string;
}) {
  if (isLoading) return <LoadingFallback />;
  if (!isEmbed) {
    return <SignInPage context="Sign in or create an account to use this feature." returnTo={returnTo} />;
  }
  const href = `${basePath}/sign-in?returnTo=${encodeURIComponent(returnTo)}`;
  return (
    <main className="grid min-h-[70dvh] place-items-center bg-[#FFFAF0] p-4 text-center text-black">
      <div>
        <h1 className="text-sm font-bold tracking-widest">SIGN IN REQUIRED</h1>
        <p className="my-3 text-xs text-black/60">Sign in or create an account to open this feature.</p>
        <a
          href={href}
          target="_top"
          rel="noreferrer"
          className="inline-block border border-black bg-black px-5 py-3 text-xs font-bold tracking-widest text-white"
        >
          CONTINUE
        </a>
      </div>
    </main>
  );
}

// Paid features show the paid pop-up (log in / upgrade) instead of the page until the plan includes them.
function PaidRouteGate({ access, children }: { access: ReturnType<typeof routeAccess>; children: React.ReactNode }) {
  if (access.kind !== "paid") return <>{children}</>;
  return <ProGate featureKey={access.featureKey} feature={access.feature}>{children}</ProGate>;
}

const MemoHome = memo(Home as React.ComponentType);
function GameLock({ children }: { children: React.ReactNode }) {
  const env = (import.meta as any).env ?? {};
  if (isGameReleaseLocked({
    production: Boolean(env.PROD),
    releaseChannel: env.VITE_GAME_RELEASE_CHANNEL,
    trailerReady: env.VITE_GAME_TRAILER_READY,
  })) {
    return <GameComingSoon />;
  }
  return <>{children}</>;
}

function GameComingSoon() {
  return (
    <main
      className="flex min-h-[100dvh] items-center justify-center bg-[#070910] px-5 text-center text-zinc-100"
      data-testid="game-coming-soon"
    >
      <section className="w-full max-w-lg rounded-2xl border border-fuchsia-400/25 bg-[#0d101a] p-7 shadow-[0_0_60px_rgba(217,70,239,.12)] sm:p-10">
        <div className="mb-3 font-mono text-[10px] tracking-[.3em] text-fuchsia-300/80">SALARYMAN · GAME RELEASE</div>
        <h1 className="font-mono text-2xl font-bold tracking-[.16em] text-white sm:text-3xl">COMING SOON</h1>
        <p className="mx-auto mt-4 max-w-sm text-sm leading-6 text-zinc-400">
          The game will open after its official trailer is ready. It remains available in the PTU.
        </p>
      </section>
    </main>
  );
}

function HomeOrCover() {
  const [location] = useLocation();
  const { isAuthenticated } = useAuth();
  // This component is kept-alive (always mounted, just hidden via display:none
  // on non-home routes). Guard on the actual path so the homepage surface does
  // not interfere with deep routes (e.g. /my-office).
  if (location.split("?")[0] !== "/") return null;
  if (isAuthenticated) return <Redirect to="/workspace" />;
  // The homepage is the browser product index. Pablo's full nebula/chat
  // experience remains a dedicated destination at /pablo.
  return <ProfessionalHome />;
}

const FLOATING_BAR_ROUTES = [
  "/business/crm",
  "/",
  "/console",
  "/business",
  "/intel",
];

function AppShell() {
  useUndoShortcut();
  const { isAuthenticated, isLoading, user } = useAuth();
  const onboardingResolved = useOnboardingResolved();
  useHeartbeat(isAuthenticated && onboardingResolved && !isLoading);
  usePageMeta();
  const [location] = useLocation();
  const { hideNavBar } = useNavBarVisibility();

  useEffect(() => {
    const root = document.documentElement;
    const syncViewport = () => {
      const viewport = window.visualViewport;
      const height = viewport?.height ?? window.innerHeight;
      const top = viewport?.offsetTop ?? 0;
      const keyboardInset = Math.max(0, window.innerHeight - height - top);
      root.style.setProperty("--app-viewport-height", `${height}px`);
      root.style.setProperty("--app-viewport-top", `${top}px`);
      root.style.setProperty("--app-keyboard-inset", `${keyboardInset}px`);
      root.classList.toggle("app-keyboard-open", keyboardInset > 120);
    };
    syncViewport();
    window.addEventListener("resize", syncViewport);
    window.visualViewport?.addEventListener("resize", syncViewport);
    window.visualViewport?.addEventListener("scroll", syncViewport);
    return () => {
      window.removeEventListener("resize", syncViewport);
      window.visualViewport?.removeEventListener("resize", syncViewport);
      window.visualViewport?.removeEventListener("scroll", syncViewport);
      root.classList.remove("app-keyboard-open");
    };
  }, []);

  const pathname = location.split("?")[0];
  useEffect(() => {
    // Warm Pablo's optional route only when the browser is idle and the
    // connection is suitable. Avoid spending mobile data on users who may
    // never open it, especially on data-saver and slower networks.
    if (pathname !== "/") return;
    const connection = (navigator as Navigator & {
      connection?: { saveData?: boolean; effectiveType?: string };
    }).connection;
    if (connection?.saveData || (connection?.effectiveType && connection.effectiveType !== "4g")) return;

    const idleWindow = window as Window & {
      requestIdleCallback?: (callback: () => void, options?: { timeout?: number }) => number;
      cancelIdleCallback?: (handle: number) => void;
    };
    if (idleWindow.requestIdleCallback) {
      const handle = idleWindow.requestIdleCallback(() => { void loadPabloTerminal(); }, { timeout: 2500 });
      return () => idleWindow.cancelIdleCallback?.(handle);
    }

    const timer = window.setTimeout(() => { void loadPabloTerminal(); }, 1500);
    return () => window.clearTimeout(timer);
  }, [pathname]);
  // ── Route-change audio backstop ────────────────────────────────────────────
  // Pages own starting their background audio and stopping it on unmount, but a
  // page that forgets to clean up would leak its procedural score/bed (module
  // singletons in soundEngine survive route changes) into the next route. On
  // every navigation, force-stop the engine background tiers the DESTINATION
  // route does not legitimately run. The destination's own mount effects restart
  // whatever it needs, and soundEngine's running-flag guards make a redundant
  // stop a no-op, so this never fights the page that owns the route. The radio /
  // Hummingbird and the global Shadow Radio HTMLAudio tiers self-clean through
  // the background coordinator, so
  // they are handled by the coordinator's claim/release, not stopped here.
  useEffect(() => {
    let cancelled = false;
    void import("@/soundEngine").then(({ stopAllBackgroundAudio }) => {
      if (cancelled) return;
      stopAllBackgroundAudio();
    });
    return () => { cancelled = true; };
  }, [pathname]);

  const isRootRoute = pathname === "/";
  const isAuthRoute = pathname === "/sign-in" || pathname === "/sign-up";
  const isDeviceLinkRoute = pathname === "/device-link";
  const isPabloRoute = pathname === "/pablo";
  const isOfficeMonitorRoute = pathname === "/my-office/monitor";
  const isFullscreenRoute = FULLSCREEN_ROUTES.some(r => pathname === r || pathname.startsWith(r + "/"));
  const isEmbed = isEmbedMode();
  // The browser product has one visual contract: cream/white surfaces and
  // black ink. The downloadable game owns the cyberpunk palette.
  const isLightWorkspace = true;
  // ProfessionalHome owns the root header. Keep the global workspace chrome
  // off / so the homepage does not render two navigation systems.
  // Pablo is immersive, but it still uses the same frozen app chrome as every
  // other browser surface. The terminal owns the space between those bars.
  const showNavBar = (!isFullscreenRoute || isPabloRoute) && !hideNavBar && !isRootRoute && !isAuthRoute && !isEmbed;
  // EMBED — when a page is iframed as a chrome-free monitor (?embed=1, e.g. the
  // /my-office surveillance pane), suppress ALL app-level floating chrome
  // (alpha banner, audio control, toaster) so the iframe reads as one clean
  // feed instead of a miniature copy of the whole app.
  const isHome = pathname === "/";
  const consoleSubRoutes = ["/console/agents", "/console/video", "/console/vault", "/console/scraper"];
  const isConsoleTerminal = pathname === "/console";
  const isConsoleSubRoute = consoleSubRoutes.some(r => pathname === r || pathname.startsWith(r + "/"));
  const isConsole = isConsoleTerminal || pathname.startsWith("/console/");
  const isPrimarySurfaceActive = isHome || (isConsole && !isConsoleSubRoute);
  const access = routeAccess(pathname);
  const signInRequired = access.kind === "account";

  // /mobile is the business workspace, not a gameplay surface.
  const isGameRoute = false;

  // Edge-swipe back/forward navigation. Disabled on game/canvas routes that
  // already own touch gestures. Swipe right from the left edge → previous
  // page; swipe left from the right edge → forward in browser history.
  useSwipeNavigation({ enabled: !isGameRoute });

  const isPhoneRoute = pathname === "/phone" || pathname.startsWith("/phone/");
  const isLegalRoute = pathname === "/legal" || pathname.startsWith("/legal/");
  const showFloatingBar = isAuthenticated && !isFullscreenRoute && !isGameRoute && !isPhoneRoute && !isLegalRoute &&
    !isEmbed && FLOATING_BAR_ROUTES.some(r => pathname === r || pathname.startsWith(r + "/"));
  // Server-authoritative onboarding skip: resolve the server state as soon as
  // Clerk reports a signed-in user. Background API work is kept below until
  // this handshake completes.
  useEffect(() => {
    if (!isAuthenticated || !user?.id) {
      resetOnboardingStatus();
      return;
    }
    void hydrateOnboardingStatus(user.id);
  }, [isAuthenticated, user?.id]);

  // Cross-device settings sync: once the server-authoritative onboarding read
  // finishes, pull the player's saved display / visual-quality preferences down
  // to this device and mirror further local changes back up. This deliberately
  // avoids the Clerk-to-API bootstrap 401 window.
  useEffect(() => {
    if (!isAuthenticated || !onboardingResolved) return;
    void hydrateSettingsFromServer();
    const teardown = initSettingsSync();
    return teardown;
  }, [isAuthenticated, onboardingResolved]);

  useEffect(() => {
    if (!isAuthenticated || !onboardingResolved) return;
    const sendHeartbeat = () => {
      apiFetch('/api/world/heartbeat', { method: 'POST', credentials: 'include' }).catch(() => {});
    };
    sendHeartbeat();
    const hbInterval = setInterval(sendHeartbeat, 30000);
    return () => clearInterval(hbInterval);
  }, [isAuthenticated, onboardingResolved]);

  useEffect(() => {
    if (isGameRoute) {
      document.body.classList.add("game-route");
    } else {
      document.body.classList.remove("game-route");
    }
    return () => {
      document.body.classList.remove("game-route");
    };
  }, [isGameRoute]);

  useEffect(() => {
    document.body.classList.toggle("workspace-light", isLightWorkspace);
    return () => {
      document.body.classList.remove("workspace-light");
    };
  }, [isLightWorkspace]);

  useEffect(() => {
    document.body.classList.toggle("pablo-immersive", isPabloRoute);
    return () => document.body.classList.remove("pablo-immersive");
  }, [isPabloRoute]);

  return (
    <>
      <DeviceControlBridge />
      {showNavBar && (
          <div className={`app-chrome${isRootRoute ? " app-chrome--home" : ""}`}>
          <AbandonmentBanner />
          <MobileModuleNav />
        </div>
      )}
      {/* Site-wide command palette (nav search bar + ⌘K). Mounted wherever the
          nav chrome shows — never on the /pablo front door, embeds, or
          fullscreen routes, so it doesn't touch those experiences. */}
      <Suspense fallback={null}>
        {showNavBar && <CommandPalette />}
        {showFloatingBar && <ActiveCallBar />}
      {/* Route-independent toaster for the persistent notification stream.
          Immersive gameplay intentionally keeps this surface out of the
          viewport; ordinary fullscreen routes still receive it. */}
        {isAuthenticated && !isEmbed && !isRootRoute && !isGameRoute && !isDeviceLinkRoute && !isOfficeMonitorRoute && <NotificationToaster />}
        {isAuthenticated && !isEmbed && !isAuthRoute && !isDeviceLinkRoute && !isOfficeMonitorRoute && pathname !== "/comms" && (
          <DeferredChatPanel />
        )}
      </Suspense>
      {/* Primary surfaces are mounted only while active. Keeping both large
          trees hidden behind every office/paid-feature route retained their
          state, effects, and DOM for the entire session. Route state already
          persists through the app stores, so unmounting here releases memory
          without weakening the office or paid-feature paths. */}
      <div key={location} className="app-route-surface">
      {isHome && (
        <ErrorBoundary>
          <Suspense fallback={<LoadingFallback />}>
            <HomeOrCover />
          </Suspense>
        </ErrorBoundary>
      )}
      {isConsoleTerminal && (
        signInRequired && (isLoading || !isAuthenticated)
          ? <FeatureRouteAccessFallback isLoading={isLoading} isEmbed={isEmbed} returnTo={location} />
          : (
            <ErrorBoundary>
              <Suspense fallback={<LoadingFallback />}>
                <Console />
              </Suspense>
            </ErrorBoundary>
          )
      )}
      {/* Other routes — lazy-loaded */}
      {!isPrimarySurfaceActive && (
        signInRequired && (isLoading || !isAuthenticated)
          ? <FeatureRouteAccessFallback isLoading={isLoading} isEmbed={isEmbed} returnTo={location} />
          : (
        <ErrorBoundary>
        <Suspense fallback={<LoadingFallback />}>
          <PaidRouteGate access={access}>
          <Switch>
            <Route path="/sign-in/*?" component={ReplitAuthPage} />
            <Route path="/sign-up/*?" component={ReplitAuthPage} />
            {/* Standalone routes */}
            <Route path="/landing">{() => <Redirect to="/" />}</Route>
            <Route path="/pablo/promo">{() => <Redirect to="/" />}</Route>
            <Route path="/pablo/create" component={PabloCreate} />
            <Route path="/pablo/deck">{() => <GameLock><PabloDeck /></GameLock>}</Route>
            <Route path="/pablo">{() => <PabloTerminal />}</Route>
            <Route path="/sms-opt-in" component={SmsOptIn} />
            <Route path="/sms-disclaimer" component={SmsDisclaimer} />
            <Route path="/onboarding" component={Onboarding} />
            <Route path="/profile/admin/billboards" component={BillboardAdmin} />
            <Route path="/profile/admin/tickets" component={AdminTickets} />
            <Route path="/profile/admin/tickets/:id">{(params) => <AdminTickets params={params} />}</Route>
            <Route path="/profile/admin/dev-tasks">{() => (
              <FeatureAuthGate context="Sign in to access development task administration.">
                <DevTasksAdmin />
              </FeatureAuthGate>
            )}</Route>
            <Route path="/profile/admin/feedback" component={FeedbackAdmin} />
            <Route path="/profile/admin/site-feedback" component={SiteFeedbackAdmin} />
            <Route path="/profile/admin/alpha">{() => (
              <FeatureAuthGate context="Sign in to access alpha program administration.">
                <AlphaAdmin />
              </FeatureAuthGate>
            )}</Route>
            <Route path="/profile/admin/art">{() => (
              <FeatureAuthGate context="Sign in to access the admin art library.">
                <ArtLibrary />
              </FeatureAuthGate>
            )}</Route>
            <Route path="/alpha" component={AlphaApply} />
            <Route path="/desktop">{() => <GameLock><DesktopDownload /></GameLock>}</Route>
            <Route path="/download">{() => <Redirect to="/desktop" />}</Route>
            <Route path="/subway">{() => <GameLock><Redirect to="/desktop" /></GameLock>}</Route>
            <Route path="/travel">{() => <GameLock><Redirect to="/desktop" /></GameLock>}</Route>
            <Route path="/profile/admin" component={AdminHub} />
            <Route path="/profile/moderator" component={ModeratorPanel} />
            <Route path="/profile/world-map">{() => <GameLock><Redirect to="/desktop" /></GameLock>}</Route>
            {/* Platform API owns its feature route; keep its old account links working. */}
            <Route path="/profile/platform">{() => <Redirect to={`/platform${window.location.search}`} />}</Route>
            <Route path="/profile/apis">{() => <Redirect to="/platform" />}</Route>
            <Route path="/settings" component={SettingsWorkspace} />
            <Route path="/settings/os">{() => <GameLock><SalarymanOSSettings /></GameLock>}</Route>
            <Route path="/profile" component={Profile} />
            <Route path="/profiles" component={ProfilePicker} />
            <Route path="/profile/:userId" component={MemberProfile} />
            <Route path="/upgrade" component={LegacyUpgradeRedirect} />
            <Route path="/pricing" component={PledgeStoreRoute} />
            <Route path="/wallet">{() => (
              <FeatureAuthGate context="Sign in to view your account and balances.">
                <Wallet />
              </FeatureAuthGate>
            )}</Route>
            {/* Keep game entry points out of PU until the official trailer is ready.
                The PTU channel still routes to the desktop game client. */}
            <Route path="/world">{() => <GameLock><Redirect to="/desktop" /></GameLock>}</Route>
            <Route path="/world/*">{() => <GameLock><Redirect to="/desktop" /></GameLock>}</Route>
            <Route path="/game">{() => <GameLock><Redirect to="/desktop" /></GameLock>}</Route>
            {/* Keep game configuration and finance reachable through SALARYMAN OS. */}
            <Route path="/game/settings">{() => <GameLock><Redirect to="/settings/os?topic=controls" /></GameLock>}</Route>
            <Route path="/game/economy">{() => <GameLock><GameEconomy /></GameLock>}</Route>
            <Route path="/game/bank">{() => <GameLock><GameBank /></GameLock>}</Route>
            {/* Keep the specific legacy office alias ahead of the game catch-all. */}
            <Route path="/game/office">{() => <GameLock><Redirect to="/desktop" /></GameLock>}</Route>
            <Route path="/game/*">{() => <GameLock><Redirect to="/desktop" /></GameLock>}</Route>
            <Route path="/office">{() => <GameLock><PabloOffice /></GameLock>}</Route>
            <Route path="/office/*">{() => <GameLock><Redirect to="/office" /></GameLock>}</Route>
            <Route path="/recreation">{() => <GameLock><Redirect to="/desktop" /></GameLock>}</Route>
            <Route path="/tower">{() => <GameLock><Redirect to="/desktop" /></GameLock>}</Route>
            <Route path="/tower/*">{() => <GameLock><Redirect to="/desktop" /></GameLock>}</Route>
            <Route path="/my-office">{() => <GameLock><MyOffice /></GameLock>}</Route>
            <Route path="/my-office/monitor">{() => <GameLock><OfficeMonitor /></GameLock>}</Route>
            <Route path="/skills">{() => <GameLock><Redirect to="/desktop" /></GameLock>}</Route>
            <Route path="/admin/billboards">{() => <Redirect to="/profile/admin/billboards" />}</Route>
            <Route path="/admin/tickets">{() => <Redirect to="/profile/admin/tickets" />}</Route>
            <Route path="/admin/tickets/:id">{(params) => <Redirect to={`/profile/admin/tickets/${params.id}`} />}</Route>
            <Route path="/admin/dev-tasks">{() => <Redirect to="/profile/admin/dev-tasks" />}</Route>
            <Route path="/admin/feedback">{() => <Redirect to="/profile/admin/feedback" />}</Route>
            <Route path="/admin">{() => {
              const qs = window.location.search;
              return <Redirect to={`/profile/admin${qs}`} />;
            }}</Route>
            <Route path="/mobile">{() => <MobileTerminal />}</Route>
            <Route path="/terminal">{() => <MobileTerminal physicalTerminal />}</Route>
            <Route path="/device-link">{() => (
              <FeatureAuthGate context="Sign in to link and manage your devices." backHref="/">
                <DeviceLink />
              </FeatureAuthGate>
            )}</Route>
            <Route path="/theater" component={TheaterPage} />
            <Route path="/meet/new">{() => <MeetLaunchPage />}</Route>
            <Route path="/meet/:code">{(params) => <MeetPage params={params} />}</Route>

            {/* BUSINESS module */}
            <Route path="/business/marketplace">{() => <Redirect to="/pledge" />}</Route>
            <Route path="/business/floor-plans">{() => <GameLock><BusinessFloorPlanner /></GameLock>}</Route>
            <Route path="/marketplace">{() => <GameLock><Marketplace /></GameLock>}</Route>
            <Route path="/business/services" component={BusinessServices} />
            <Route path="/business/contacts" component={ContactCollector} />
            <Route path="/contacts">{() => <Redirect to="/business/crm" />}</Route>
            <Route path="/business/hiring" component={Hiring} />
            <Route path="/business/jobs" component={JobBoard} />
            <Route path="/business/job-command" component={JobCommandCenter} />
            <Route path="/job-offers">{() => (
              <FeatureAuthGate context="Sign in to view and respond to your job offers.">
                <JobOffers />
              </FeatureAuthGate>
            )}</Route>
            <Route path="/business/interview" component={Console} />
             <Route path="/calendar">{() => <Redirect to="/business/calendar" />}</Route>
            <Route path="/business/calendar" component={Calendar} />
            <Route path="/business/documents">{() => <Documents />}</Route>
            <Route path="/business/resume" component={ResumeBuilder} />
            <Route path="/business/invoices" component={Invoices} />
            <Route path="/business/deals" component={Deals} />
             <Route path="/business/crm" component={CrmWorkspace} />
             <Route path="/crm">{() => <Redirect to="/business/crm" />}</Route>
            <Route path="/business/website" component={OrgWebsite} />
            <Route path="/business/payroll" component={Payroll} />
            <Route path="/business/gusto" component={GustoPayroll} />
            <Route path="/business/time-tracking" component={TimeTracking} />
            <Route path="/business/tasks" component={TaskBoard} />
            <Route path="/business/team" component={TeamDirectory} />
            <Route path="/business/autopilot" component={PabloAutomationWorkspace} />
            <Route path="/claude-templates" component={ClaudeTemplates} />
            <Route path="/business/partnerships" component={Partnerships} />
            <Route path="/business/announcements" component={Announcements} />
            <Route path="/business/estimates" component={Estimates} />
            <Route path="/business/contracts" component={Contracts} />
            <Route path="/business/vendors" component={Vendors} />
            <Route path="/business/profit-loss" component={ProfitLoss} />
            <Route path="/business/bills" component={Bills} />
            <Route path="/business/expenses" component={Expenses} />
            <Route path="/business/leads">{() => <Redirect to="/marketing/leads" />}</Route>
            <Route path="/business" component={BusinessHub} />

            {/* CREATIVE module */}
            <Route path="/1999" component={NineteenNinetyNine} />
            <Route path="/creative/1999">{() => <Redirect to="/1999" />}</Route>
            <Route path="/1999/stems" component={StemStudio} />
            <Route path="/creative/darkroom" component={DarkRoom} />
            <Route path="/creative/scene">{() => <SceneComposer />}</Route>
            <Route path="/creative/studio">{() => <Redirect to="/creative/design" />}</Route>
            <Route path="/creative/production">{() => <Redirect to="/creative/darkroom" />}</Route>
            <Route path="/creative/lab">{() => <Redirect to="/1999" />}</Route>
            <Route path="/hummingbird" component={MusicJukebox} />
            <Route path="/creative/music">{() => <Redirect to="/hummingbird" />}</Route>
            <Route path="/creative/jukebox">{() => <Redirect to="/hummingbird" />}</Route>
            <Route path="/creative/writer" component={WriterStudio} />
            <Route path="/creative/video" component={VideoStudio} />
            <Route path="/creative/schematic" component={SchematicDecoder} />
            <Route path="/creative/terrence-studio" component={TerrenceStudio} />
            <Route path="/terrence-studio" component={TerrenceStudio} />
            <Route path="/creative/campaigns">{() => <Redirect to="/marketing/campaigns" />}</Route>
            <Route path="/creative/brand" component={BrandKit} />
            <Route path="/creative/media" component={DataVault} />
            <Route path="/comms" component={Comms} />
            <Route path="/cyber-deck" component={CyberDeck} />
            <Route path="/social/colleagues">{() => <Redirect to="/comms" />}</Route>
            <Route path="/creative/stems">{() => <Redirect to="/1999/stems" />}</Route>
            <Route path="/creative/design" component={DesignStudio} />
            <Route path="/tools/media-center" component={MediaCenter} />
            <Route path="/creative/classroom" component={Classroom} />
            <Route path="/creative">{() => <Redirect to="/creative/design" />}</Route>

            {/* MARKETING module */}
            <Route path="/marketing/ads">{() => <Redirect to="/bots/ad-studio" />}</Route>
            <Route path="/marketing/campaigns" component={Campaigns} />
            <Route path="/marketing/seo" component={SeoModule} />
            <Route path="/marketing/leads" component={LeadsPage} />
            <Route path="/leads">{() => <Redirect to="/marketing/leads" />}</Route>
            <Route path="/marketing/social" component={SocialMediaManager} />
            <Route path="/marketing/command">{() => (
              <FeatureAuthGate context="Sign in to connect and manage social accounts.">
                <MarketingCommandCenter />
              </FeatureAuthGate>
            )}</Route>
            <Route path="/marketing">{() => (
              <FeatureAuthGate context="Sign in to connect and manage social accounts.">
                <MarketingCommandCenter />
              </FeatureAuthGate>
            )}</Route>

            {/* ARMORY module */}
            <Route path="/armory/inventory">{() => <GameLock><Armory /></GameLock>}</Route>
            <Route path="/armory">{() => <GameLock><Armory /></GameLock>}</Route>

            {/* ORG module — dedicated org-management hub (separate from OFFICE) */}
            <Route path="/org" component={OrgHub} />
            <Route path="/organizations" component={OrgHub} />
            <Route path="/business/shared-documents" component={OrganizationDocuments} />

            {/* Legacy agent status page now belongs to the Agent Command Center. */}
            <Route path="/console" component={Console} />
            <Route path="/console/agents">{() => <Redirect to="/pricing" />}</Route>
            <Route path="/console/video" component={VideoAnalyzer} />
            <Route path="/knowledge">{() => <Redirect to="/creative/media?tab=knowledge" />}</Route>
            <Route path="/knowledge-hub">{() => <Redirect to="/creative/media?tab=knowledge" />}</Route>
            <Route path="/vault">{() => <Redirect to="/creative/media?tab=knowledge" />}</Route>
            <Route path="/console/vault">{() => <Redirect to="/creative/media?tab=knowledge" />}</Route>
            <Route path="/console/scraper">{() => (
              <FeatureAuthGate context="Sign in to extract content and save it to your vault.">
                <WebScraper />
              </FeatureAuthGate>
            )}</Route>

            {/* INTEL module */}
            <Route path="/intel/reports" component={Reporting} />
            <Route path="/intel/dashboard" component={Dashboard} />
            <Route path="/intel/goals" component={Goals} />
            <Route path="/workspace">{() => (
              <FeatureAuthGate context="Sign in to open The Office." backHref="/">
                <WorkspaceHome />
              </FeatureAuthGate>
            )}</Route>
            <Route path="/workspace/notepad">{() => (
              <FeatureAuthGate context="Sign in to access your workspace notes.">
                <WorkspaceNotepad />
              </FeatureAuthGate>
            )}</Route>
            <Route path="/workspace/calculator" component={WorkspaceCalculator} />
            <Route path="/my-apps/:appSlug" component={MyApps} />
            <Route path="/my-apps" component={MyApps} />
            <Route path="/business/accounts" component={OrgAccounts} />
            <Route path="/business/balance-sheet" component={BalanceSheet} />
            <Route path="/business/accounting" component={Accounting} />
            <Route path="/business/taxes" component={TurboTax} />
            <Route path="/intel/balance-sheet">{() => { window.location.href = '/business/balance-sheet'; return null; }}</Route>
             <Route path="/intel/agents">{() => <Redirect to="/pricing" />}</Route>
            <Route path="/intel/video">{() => <Redirect to="/console/video" />}</Route>
            <Route path="/intel/seo">{() => <Redirect to="/marketing/seo" />}</Route>
            <Route path="/intel">{() => <Redirect to="/intel/reports" />}</Route>

            {/* PHONE module — one hub; free comms stay open while paid tabs
                render their Stripe-backed access options in-shell. */}
            <Route path="/phone">{() => <PhoneGate />}</Route>
            <Route path="/phone/mesh" component={MeshtasticCommsPage} />
            <Route path="/phone/secretary">{() => <PhoneSecretaryPage />}</Route>
            <Route path="/phone/:rest*">{(params: { rest: string }) => {
              // Wouter's wildcard parameter shape differs across versions.
              // The browser pathname is authoritative for these legacy links.
              const legacySegment = window.location.pathname.slice('/phone/'.length).split('/')[0] ?? params.rest ?? '';
              const tab = PHONE_ROUTE_TO_TAB[`/phone/${legacySegment}`] ?? '';
              return <PhoneGate redirectTo={tab ? `/phone?tab=${tab}` : '/phone'} />;
            }}</Route>


            {/* INSURANCE module */}
            <Route path="/insurance">{() => (
              <FeatureAuthGate context="Sign in to manage insurance clients, policies, and carrier connections.">
                <InsuranceHub />
              </FeatureAuthGate>
            )}</Route>

            {/* Platform API keys, webhooks, endpoints, and connections are a feature. */}
            <Route path="/platform">{() => <PlatformAPI />}</Route>

            {/* BOTS module */}
            <Route path="/bots/ad-studio">{() => <Redirect to="/business/autopilot?cap=ads" />}</Route>
            {/* Job Command Center moved into BUSINESS — redirect old bookmarks. */}
            <Route path="/bots/jobs">{() => <Redirect to="/business/job-command" />}</Route>
            <Route path="/bots/templates">{() => <Redirect to="/business/autopilot?cap=agents" />}</Route>
            <Route path="/bots/prompt-sensei">{() => <Redirect to="/business/autopilot?cap=agents" />}</Route>
            {/* The isometric "android factory" office was a divergent, no-exit
                dead-end with its own renderer. It now folds into the single
                walkable pixel office (same artwork, live + surveillance). */}
            <Route path="/bots/office">{() => <Redirect to="/office" />}</Route>
            {/* Per-bot "cinematic office" shells are retired; the office is one
                place. Per-bot management still lives at /bots/:id/command etc. */}
            <Route path="/bots/:id/office">{() => <Redirect to="/office" />}</Route>
            <Route path="/cutscene/:id">{() => <GameLock><CutscenePage /></GameLock>}</Route>
            <Route path="/vending">{() => <GameLock><VendingMachine /></GameLock>}</Route>
            <Route path="/store/bots/vending">{() => <Redirect to="/pricing" />}</Route>
            {/* The realty showroom is the functional acquire flow (RealtyStore):
                rent/buy persists server-side via /api/real-estate/acquire. The
                VendingMachine "homebase" tab was a non-persisting V1 stub. */}
            <Route path="/store/realty">{() => <GameLock><RealtyStore /></GameLock>}</Route>
            <Route path="/cutscene">{() => <GameLock><CutscenePage /></GameLock>}</Route>
            <Route path="/bots/factory">{() => <Redirect to="/business/autopilot?cap=agents" />}</Route>
            <Route path="/bots">{() => <Redirect to="/business/autopilot" />}</Route>
            <Route path="/bots/:rest*">{() => <Redirect to="/business/autopilot" />}</Route>

            {/* Old flat routes — redirect to new module paths */}
            <Route path="/dashboard">{() => <Redirect to="/intel/dashboard" />}</Route>
            <Route path="/agents">{() => <Redirect to="/pricing" />}</Route>
            <Route path="/seo">{() => <Redirect to="/marketing/seo" />}</Route>


            {/* Investor portal — standalone page */}
            <Route path="/pledge/agents">{() => <Redirect to="/pricing" />}</Route>
            <Route path="/pledge" component={PledgeStoreRoute} />
            <Route path="/investors" component={PledgeStore} />
            {/* Legacy alias — keeps existing links working */}
            <Route path="/legal/investors">{() => <Redirect to="/investors" />}</Route>

            {/* LEGAL pages */}
            <Route path="/legal" component={LegalHub} />
            {FEEDBACK_ENABLED && <Route path="/feedback" component={FeedbackPage} />}
            <Route path="/legal/terms" component={LegalTerms} />
            <Route path="/legal/privacy" component={LegalPrivacy} />
            <Route path="/legal/contact" component={LegalContact} />
            <Route path="/legal/refunds" component={LegalRefunds} />
            <Route path="/legal/returns" component={LegalReturns} />
            <Route path="/legal/cancellation" component={LegalCancellation} />
            <Route path="/legal/promotions" component={LegalPromotions} />
            <Route path="/legal/restrictions" component={LegalRestrictions} />

            <Route component={NotFound} />
          </Switch>
          </PaidRouteGate>
        </Suspense>
        </ErrorBoundary>
          )
      )}
      {/* Legal links used to render as a fixed footer on every
          authenticated page; it was too small to be useful and partly
          covered the music indicator and other corner widgets. The full
          legal section now lives at /legal (linked from the pledge store
          and the onboarding desk). */}
      </div>
      <AdSenseBanner
        pathname={pathname}
        isAuthenticated={isAuthenticated}
        isAuthLoading={isLoading}
        isEmbed={isEmbed}
      />
    </>
  );
}

function App() {
  // Tag every client-side route entry so the shared back control can distinguish
  // app navigation from a direct browser entry or an external page.
  installAppHistoryTracking();
  return (
    <ErrorBoundary fallbackTitle="APP CRASHED">
      <WouterRouter base={basePath}>
        <QueryClientProvider client={queryClient}>
          <TooltipProvider>
            <TwilioDeviceProvider>
              <ActiveCallProvider>
                <MusicPlayerProvider>
                  <NavBarVisibilityProvider>
                    <FeatureStateProvider>
                      <PledgeStorePopupProvider>
                        <AppShell />
                      </PledgeStorePopupProvider>
                    </FeatureStateProvider>
                  </NavBarVisibilityProvider>
                  <Toaster />
                </MusicPlayerProvider>
              </ActiveCallProvider>
            </TwilioDeviceProvider>
          </TooltipProvider>
        </QueryClientProvider>
      </WouterRouter>
    </ErrorBoundary>
  );
}

export default App;

function ReplitAuthPage() {
  const { isAuthenticated, isLoading, login } = useAuth();
  const returnTo = sanitizeReturnPath(
    new URLSearchParams(window.location.search).get("returnTo"),
  ) ?? "/";
  useEffect(() => {
    if (!isLoading && isAuthenticated) {
      window.location.replace(returnTo);
    }
  }, [isLoading, isAuthenticated, returnTo]);
  return <div className="min-h-[100dvh] bg-[#FFFAF0] px-4 pt-20">
    <header className="fixed inset-x-0 top-0 z-10 border-b border-[#D8D1C3] bg-[#FAF7EF]">
      <div className="flex h-14 items-center gap-2.5 px-4 sm:px-8">
        <img
          src={`${basePath}/icon-192.png`}
          alt=""
          className="h-7 w-7 rounded-md"
        />
        <span className="font-mono text-sm tracking-[0.2em] text-black">SALARYMAN</span>
        <span className="border border-black px-1.5 py-0.5 font-mono text-[8px] tracking-[0.12em] text-black">
          ALPHA {typeof __BUILD_LABEL__ !== 'undefined' ? __BUILD_LABEL__ : 'DEV'}
        </span>
      </div>
    </header>
    <div className="flex min-h-[calc(100dvh-5rem)] items-center justify-center">
      <div className="w-full max-w-md border border-black/10 bg-[#FFFCF5] p-8 text-center">
        <p className="mb-2 text-sm font-bold uppercase tracking-[0.2em]">SALARYMAN ACCESS</p>
        <p className="mb-6 text-sm text-black/60">
          {isLoading
            ? "Checking your session…"
            : isAuthenticated
              ? "Returning you to your destination…"
              : "Sign in or create an account to continue."}
        </p>
        {!isLoading && !isAuthenticated && (
          <button
            type="button"
            onClick={() => login(returnTo)}
            data-testid="sign-in-continue"
            className="inline-block border border-black bg-black px-6 py-3 text-xs font-bold uppercase tracking-widest text-white transition-colors hover:bg-zinc-800"
          >
            CONTINUE
          </button>
        )}
        <noscript>
          <a
            href={`${basePath}/api/login?returnTo=${encodeURIComponent(returnTo)}`}
            className="inline-block border border-black bg-black px-6 py-3 text-xs font-bold uppercase tracking-widest text-white"
          >
            SIGN IN
          </a>
        </noscript>
      </div>
    </div>
  </div>;
}

import { useEffect, useLayoutEffect, useRef, useState } from "react";

const PUBLISHER_ID = "ca-pub-5927169933397652";
const ADSENSE_SCRIPT_ID = "salaryman-adsense-script";
const ADSENSE_SCRIPT_SELECTOR = `script#${ADSENSE_SCRIPT_ID}`;
const loadedAdsenseScripts = new WeakSet<HTMLScriptElement>();

declare global {
  interface Window {
    adsbygoogle?: Array<Record<string, unknown>>;
  }
}

export type AdSlotFillStatus = "pending" | "filled" | "unfilled";

export function readAdSlotFillStatus(insElement: HTMLElement | null): AdSlotFillStatus {
  if (!insElement) return "pending";
  const status = insElement.getAttribute("data-ad-status");
  if (status === "filled") return "filled";
  if (status === "unfilled") return "unfilled";
  const frame = insElement.querySelector("iframe");
  if (frame && frame.getBoundingClientRect().height > 0) return "filled";
  return "pending";
}

function isPabloNebulaRoute(pathname: string): boolean {
  return pathname === "/pablo" || pathname.startsWith("/pablo/");
}

export function isAdEligiblePath(pathname: string): boolean {
  if (isPabloNebulaRoute(pathname)) return false;
  return pathname === "/"
    || pathname === "/desktop"
    || pathname === "/legal"
    || pathname.startsWith("/legal/");
}

export function shouldReloadToKeepPabloAdFree(pathname: string, adsenseScriptPresent: boolean): boolean {
  return isPabloNebulaRoute(pathname) && adsenseScriptPresent;
}

type AdSenseBannerProps = {
  pathname: string;
  isAuthenticated: boolean;
  isAuthLoading: boolean;
  isEmbed: boolean;
};

export default function AdSenseBanner({
  pathname,
  isAuthenticated,
  isAuthLoading,
  isEmbed,
}: AdSenseBannerProps) {
  const slotId = (import.meta.env.VITE_ADSENSE_SLOT_ID ?? "").trim();
  const adRef = useRef<HTMLModElement | null>(null);
  const [fillStatus, setFillStatus] = useState<AdSlotFillStatus>("pending");
  const eligible = !isAuthLoading && !isAuthenticated && !isEmbed && isAdEligiblePath(pathname) && Boolean(slotId);

  useLayoutEffect(() => {
    const scriptPresent = Boolean(document.querySelector(ADSENSE_SCRIPT_SELECTOR));
    if (!shouldReloadToKeepPabloAdFree(pathname, scriptPresent)) return;

    // The AdSense library is document-scoped and can persist after SPA route
    // changes. Reload into a clean /pablo document so page-level ads from an
    // eligible page cannot sit behind the nebula conversation.
    window.location.replace(window.location.href);
  }, [pathname]);

  useEffect(() => {
    setFillStatus("pending");
  }, [eligible, pathname, slotId]);

  useEffect(() => {
    if (!eligible) return;
    const adNode = adRef.current;
    if (!adNode) return;

    let script = document.querySelector<HTMLScriptElement>(ADSENSE_SCRIPT_SELECTOR);
    let active = true;

    const syncFillStatus = () => {
      if (!active) return;
      const next = readAdSlotFillStatus(adRef.current);
      setFillStatus((prev) => (prev === next ? prev : next));
    };

    const observer = typeof MutationObserver !== "undefined"
      ? new MutationObserver(syncFillStatus)
      : null;
    observer?.observe(adNode, {
      attributes: true,
      attributeFilter: ["data-ad-status"],
      childList: true,
      subtree: true,
    });

    const requestAd = () => {
      if (!active || !adRef.current) return;
      // Avoid pushing twice into the same <ins> node (which triggers AdSense 400/TagError).
      if (adRef.current.getAttribute("data-adsbygoogle-status")) {
        syncFillStatus();
        return;
      }
      try {
        (window.adsbygoogle ??= []).push({});
      } catch (error) {
        console.warn("[AdSense] Ad slot could not be initialized.", error);
        if (active) setFillStatus("unfilled");
      }
    };
    const onLoad = () => {
      if (script) loadedAdsenseScripts.add(script);
      requestAd();
    };
    const onError = () => {
      if (script) script.remove();
      if (active) setFillStatus("unfilled");
    };

    if (!script) {
      script = document.createElement("script");
      script.async = true;
      script.crossOrigin = "anonymous";
      script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${PUBLISHER_ID}`;
      script.id = ADSENSE_SCRIPT_ID;
      script.addEventListener("load", onLoad, { once: true });
      script.addEventListener("error", onError, { once: true });
      document.head.appendChild(script);
    } else if (loadedAdsenseScripts.has(script)) {
      requestAd();
    } else {
      script.addEventListener("load", onLoad, { once: true });
      script.addEventListener("error", onError, { once: true });
    }

    return () => {
      active = false;
      observer?.disconnect();
      script?.removeEventListener("load", onLoad);
      script?.removeEventListener("error", onError);
      // A failed script is removed above; successful scripts remain cached so
      // eligible public pages do not reload Google's library on every visit.
    };
  }, [eligible, pathname, slotId]);

  if (!eligible || fillStatus === "unfilled") return null;

  const isFilled = fillStatus === "filled";

  return (
    <aside
      className={isFilled ? "adsense-banner" : "adsense-banner adsense-banner--pending"}
      aria-label="Advertisement"
      aria-hidden={!isFilled}
    >
      <ins
        key={`${pathname}:${slotId}`}
        ref={adRef}
        className="adsbygoogle"
        style={{ display: "block", width: "100%" }}
        data-ad-client={PUBLISHER_ID}
        data-ad-slot={slotId}
        data-ad-format="auto"
        data-full-width-responsive="true"
      />
      {isFilled && <span className="adsense-banner-label">Advertisement</span>}
    </aside>
  );
}
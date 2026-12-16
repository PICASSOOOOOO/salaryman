import { useEffect, useState } from "react";

export type DeviceKind = "phone" | "desktop";

/** Touch-first screens (a finger, no hover) get the phone layout; everything with a mouse gets the desktop one. */
export function detectDevice(): DeviceKind {
  if (typeof window === "undefined" || !window.matchMedia) return "desktop";
  return window.matchMedia("(pointer: coarse)").matches && !window.matchMedia("(hover: hover)").matches ? "phone" : "desktop";
}

export function useDevice(): DeviceKind {
  const [kind, setKind] = useState<DeviceKind>(detectDevice);
  useEffect(() => {
    const mq = [window.matchMedia("(pointer: coarse)"), window.matchMedia("(hover: hover)")];
    const on = () => setKind(detectDevice());
    mq.forEach((m) => m.addEventListener?.("change", on));
    return () => mq.forEach((m) => m.removeEventListener?.("change", on));
  }, []);
  return kind;
}

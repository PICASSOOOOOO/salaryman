import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Volume2, VolumeX } from "lucide-react";
import { apiFetch } from "./api-client";
import { useAuth } from "@/hooks/use-auth";
import { speakWithTTS, type TTSHandle } from "./tts";

const PREFERENCE_KEY_PREFIX = "salaryman:pablo-voice:v1:";
const VOICE_EVENT = "salaryman:pablo-voice-changed";

type VoiceContextValue = {
  enabled: boolean;
  ready: boolean;
  setEnabled: (enabled: boolean) => void;
};

const VoiceContext = createContext<VoiceContextValue>({
  enabled: false,
  ready: false,
  setEnabled: () => {},
});

let runtimeVoiceEnabled = false;
let runtimeVoiceReady = false;
const activeSpeeches = new Set<TTSHandle>();

function setRuntimeVoiceState(enabled: boolean, ready = true) {
  runtimeVoiceEnabled = enabled;
  runtimeVoiceReady = ready;
  if (!enabled) {
    for (const speech of [...activeSpeeches]) speech.cancel();
    activeSpeeches.clear();
  }
}

function preferenceKey(userId: string | null) {
  return `${PREFERENCE_KEY_PREFIX}${userId ? encodeURIComponent(userId) : "guest"}`;
}

function readLocalPreference(key: string): boolean | null {
  try {
    const value = localStorage.getItem(key);
    return value === "1" ? true : value === "0" ? false : null;
  } catch {
    return null;
  }
}

function writeLocalPreference(key: string, enabled: boolean) {
  try {
    localStorage.setItem(key, enabled ? "1" : "0");
  } catch {}
}

export function PabloVoicePreferenceProvider({ children }: { children: ReactNode }) {
  const { isAuthenticated, user } = useAuth();
  const userId = isAuthenticated ? user?.id ?? null : null;
  const [enabled, setEnabledState] = useState(false);
  const [ready, setReady] = useState(false);
  const key = preferenceKey(userId);
  const identityRef = useRef(userId);
  if (identityRef.current !== userId) {
    identityRef.current = userId;
    setRuntimeVoiceState(false, false);
  }

  useEffect(() => {
    let current = true;
    const localPreference = readLocalPreference(key);
    setRuntimeVoiceState(localPreference ?? false, !userId);
    setEnabledState(localPreference ?? false);
    setReady(!userId);

    if (!userId) {
      return () => {
        current = false;
        setRuntimeVoiceState(false, false);
      };
    }

    void apiFetch("/api/account/settings")
      .then(async (response) => {
        if (!response.ok) {
          if (!current) return;
          setRuntimeVoiceState(localPreference ?? false);
          setReady(true);
          return;
        }
        const data = (await response.json()) as { pabloVoiceEnabled?: unknown };
        if (!current) return;
        if (typeof data.pabloVoiceEnabled === "boolean") {
          setRuntimeVoiceState(data.pabloVoiceEnabled);
          setEnabledState(data.pabloVoiceEnabled);
          writeLocalPreference(key, data.pabloVoiceEnabled);
        } else if (localPreference !== null) {
          setRuntimeVoiceState(localPreference);
          void apiFetch("/api/account/settings", {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ pabloVoiceEnabled: localPreference }),
          }).catch(() => {});
        } else {
          setRuntimeVoiceState(false);
        }
        setReady(true);
      })
      .catch(() => {
        if (current) {
          setRuntimeVoiceState(localPreference ?? false);
          setReady(true);
        }
      });

    return () => {
      current = false;
      setRuntimeVoiceState(false, false);
    };
  }, [key, userId]);

  const setEnabled = useCallback((next: boolean) => {
    setRuntimeVoiceState(next);
    setEnabledState(next);
    writeLocalPreference(key, next);
    try {
      window.dispatchEvent(new Event(VOICE_EVENT));
    } catch {}
    if (userId) {
      void apiFetch("/api/account/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pabloVoiceEnabled: next }),
      }).catch(() => {});
    }
  }, [key, userId]);

  const value = useMemo(() => ({ enabled, ready, setEnabled }), [enabled, ready, setEnabled]);
  return <VoiceContext.Provider value={value}>{children}</VoiceContext.Provider>;
}

export function usePabloVoicePreference() {
  return useContext(VoiceContext);
}

export function speakPabloWithTTS(
  text: string,
  onEnd: () => void,
  onError?: (err: Error) => void,
  options?: { endpoint?: string; character?: string; volume?: number },
  userInitiated = false,
): TTSHandle {
  if ((!runtimeVoiceReady || !runtimeVoiceEnabled) && !userInitiated) {
    onEnd();
    return { cancel: () => {} };
  }

  let settled = false;
  let rawHandle: TTSHandle | null = null;
  let wrappedHandle: TTSHandle;
  const finish = () => {
    if (settled) return;
    settled = true;
    activeSpeeches.delete(wrappedHandle);
    onEnd();
  };
  wrappedHandle = {
    cancel: () => {
      if (settled) return;
      rawHandle?.cancel();
      finish();
    },
  };
  activeSpeeches.add(wrappedHandle);
  rawHandle = speakWithTTS(text, finish, (error) => {
    onError?.(error);
    finish();
  }, options);
  return wrappedHandle;
}

export function PabloVoiceToggle({
  variant = "light",
  compact = false,
}: {
  variant?: "light" | "dark";
  compact?: boolean;
}) {
  const { enabled, ready, setEnabled } = usePabloVoicePreference();
  const label = enabled ? "Pablo voice on" : "Pablo voice off";
  const colors = variant === "dark"
    ? "border-white/20 bg-white/5 text-zinc-200 hover:bg-white/10"
    : "border-black/20 bg-white text-black hover:bg-black/5";

  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={enabled}
      title={ready ? label : "Loading voice preference"}
      disabled={!ready}
      onClick={() => setEnabled(!enabled)}
      data-testid="pablo-voice-toggle"
      className={`inline-flex min-h-8 items-center ${compact ? "w-8 justify-center px-0" : "gap-1.5 px-2.5"} rounded-md border text-xs font-medium transition-colors disabled:cursor-wait disabled:opacity-50 ${colors}`}
    >
      {enabled ? <Volume2 className="h-3.5 w-3.5" aria-hidden="true" /> : <VolumeX className="h-3.5 w-3.5" aria-hidden="true" />}
      {!compact && <span>Voice {enabled ? "on" : "off"}</span>}
    </button>
  );
}

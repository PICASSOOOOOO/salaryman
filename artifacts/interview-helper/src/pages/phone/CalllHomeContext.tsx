import { createContext, useCallback, useContext, useRef } from 'react';

type TabKey = 'chat' | 'associates' | 'orgs' | 'responders' | 'contacts' | 'cmd' | 'dial' | 'live' | 'log' | 'rec' | 'vm' | 'conf' | 'auto' | 'ai' | 'cc' | 'sms' | 'numbers';

interface CalllHomeCtx {
  inside: boolean;
  switchTab: (tab: TabKey) => void;
}

const CalllHomeContext = createContext<CalllHomeCtx>({ inside: false, switchTab: () => {} });

export type { TabKey };

export const PHONE_ROUTE_TO_TAB: Record<string, TabKey> = {
  '/phone/contacts': 'contacts',
  '/phone/dialer': 'dial',
  '/phone/active': 'live',
  '/phone/cmd': 'cmd',
  '/phone/history': 'log',
  '/phone/recordings': 'rec',
  '/phone/recording': 'rec',
  '/phone/voicemail': 'vm',
  '/phone/conference': 'conf',
  '/phone/sessions': 'auto',
  '/phone/coach': 'ai',
  '/phone/numbers': 'numbers',
  '/phone/call-center': 'cc',
  '/phone/sms': 'sms',
};

export const CalllHomeProvider = ({ children, switchTab }: { children: React.ReactNode; switchTab: (tab: TabKey) => void }) => (
  <CalllHomeContext.Provider value={{ inside: true, switchTab }}>{children}</CalllHomeContext.Provider>
);

export const useInsideCalllHome = () => useContext(CalllHomeContext).inside;
export const useCalllHomeNav = () => {
  const ctx = useContext(CalllHomeContext);
  return ctx.inside ? ctx.switchTab : null;
};

export function useCalllHomeNavigate() {
  const switchTab = useCalllHomeNav();
  // Keep the returned function identity stable. Pages list it as an effect
  // dependency; a new function every render re-ran their data loads in a loop.
  const switchTabRef = useRef(switchTab);
  switchTabRef.current = switchTab;
  return useCallback((route: string) => {
    const current = switchTabRef.current;
    if (current) {
      const tab = route === '/comms' ? 'chat' : PHONE_ROUTE_TO_TAB[route];
      if (tab) { current(tab); return true; }
    }
    return false;
  }, []);
}

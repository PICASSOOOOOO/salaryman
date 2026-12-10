import { apiFetch } from '@/lib/api-client';
import { useIsMobile } from '@/hooks/use-mobile';
import { useState, useEffect, useCallback, useRef } from 'react';
import { useBoomerMode } from '@/hooks/use-mobile';
import { Zap, PhoneOff, Mic, MicOff, PauseCircle, PlayCircle, ArrowRightLeft, Phone, X, AlertTriangle, Radio, ChevronRight, FileText, MessageSquare, Clock, Shield, Volume2, Hash, User, Activity , PhoneIncoming, VolumeX, Loader2 } from 'lucide-react';
import { useAuth } from '@/hooks/use-auth';
import { useLocation } from 'wouter';
import { useCalllHomeNavigate } from './CalllHomeContext';
import { PhonePageLayout, PhoneCard, PhoneCardHeader, PhoneBtn, EmptyState, StatBlock, MiniWaveform, SignalMeter, INPUT_STYLE } from './PhoneLayout';
import { useActiveCallContext } from '@/contexts/ActiveCallContext';
import {
  slate, destructive, warning, primary, accent, formatPhone, formatDuration, ENDED_STATUSES,
  saveActiveCalls, callStatusToSignalLevel,
  type ActiveCall } from '@/lib/phone-utils';
import { useTwilioDeviceContext } from '@/contexts/TwilioDeviceContext';
import { useReliableOutboundBridge } from '@/hooks/useReliableOutboundBridge';
import { cleanupOutboundCalls, selectPredictiveBridgeTarget } from '@/lib/phone-outbound';
import { getTranslationLanguage, getTranslationPreferences, translateFreeText } from '@/lib/translate';

const SESSION_KEY = 'phone_dialing_session';
const LEAD_STAGE_OPTIONS = [
  ['new', 'NEW'],
  ['contacted', 'CONTACTED'],
  ['qualified', 'QUALIFIED'],
  ['proposal', 'PROPOSAL'],
  ['closed_won', 'CLOSED WON'],
  ['closed_lost', 'CLOSED LOST'],
] as const;

interface DialingSession {
  id: number;
  mode: string;
  total: number;
  dialed: number;
  queue?: Array<{
    phone: string;
    name?: string;
    company?: string;
    contactId?: number;
    leadId?: number;
    leadStatus?: string;
    consentGiven?: boolean;
  }>;
  canEditLeadStatus?: boolean;
  concurrency?: number;
  delayBetweenCalls?: number;
  winnerCallSid?: string;
  paused?: boolean;
  error?: string;
}

interface DialingAttempt {
  id: number;
  queueIndex: number | null;
  callSid: string | null;
  phone: string;
  name: string | null;
  status: string;
  durationSeconds: number | null;
  recordingSid: string | null;
  recordingUrl: string | null;
}

function loadSession(): DialingSession | null {
  try {
    const value: unknown = JSON.parse(sessionStorage.getItem(SESSION_KEY) ?? 'null');
    if (!value || typeof value !== "object" || Array.isArray(value)) return null;
    const session = value as Partial<DialingSession>;
    if (!Number.isSafeInteger(session.id) || !session.mode) return null;
    return {
      id: Number(session.id),
      mode: String(session.mode).slice(0, 32),
      total: Number.isSafeInteger(session.total) ? Number(session.total) : 0,
      dialed: Number.isSafeInteger(session.dialed) ? Number(session.dialed) : 0,
      canEditLeadStatus: Boolean(session.canEditLeadStatus),
      concurrency: Number.isSafeInteger(session.concurrency) ? Number(session.concurrency) : undefined,
      delayBetweenCalls: Number.isSafeInteger(session.delayBetweenCalls) ? Number(session.delayBetweenCalls) : undefined,
      paused: Boolean(session.paused),
    };
  } catch {
    return null;
  }
}

function saveSession(s: DialingSession | null) {
  try {
    if (s) {
      const { id, mode, total, dialed, canEditLeadStatus, concurrency, delayBetweenCalls, paused } = s;
      sessionStorage.setItem(SESSION_KEY, JSON.stringify({
        id, mode, total, dialed, canEditLeadStatus, concurrency, delayBetweenCalls, paused,
      }));
    }
    else sessionStorage.removeItem(SESSION_KEY);
  } catch {}
}

function CallWaveformVisualizer({ active, color: c }: { active: boolean; color: (o: number) => string }) {
  const bars = 24;
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 1, height: 32, padding: '0 8px' }}>
      {Array.from({ length: bars }).map((_, i) => (
        <div key={i} className="phone-wave-bar" style={{
          width: 3, borderRadius: 2, flex: 1,
          background: c(active ? 0.5 : 0.08),
          height: active ? `${20 + ((i * 41) % 75)}%` : '10%',
          animation: active ? `waveform ${0.36 + ((i * 17) % 9) * 0.05}s ease-in-out infinite alternate` : 'none',
          animationDelay: `${i * 0.04}s`,
          transition: 'background 0.3s ease' }} />
      ))}
    </div>
  );
}

function ElapsedTimer({ seconds, boomer }: { seconds: number; boomer: boolean }) {
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;
  const display = hrs > 0
    ? `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
    : `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  return (
    <span style={{
      ...(boomer ? {} : { fontFamily: "var(--font-sans)" }),
      fontSize: '1.8rem',
      color: slate(0.9),
      letterSpacing: '0.15em',
      fontVariantNumeric: 'tabular-nums',
       }}>
      {display}
    </span>
  );
}

export default function PhoneActivePage() {
  const isMobile = useIsMobile();

  const [boomerMode] = useBoomerMode();
  const BASE = import.meta.env.BASE_URL;
  const { user } = useAuth();
  const [, rawNavigate] = useLocation();
  const hubNav = useCalllHomeNavigate();
  const navigate = (path: string) => { if (!hubNav(path)) rawNavigate(path); };
  const userId = user?.id ?? '';
  const { connectToConference } = useTwilioDeviceContext();

  const { activeCalls, setActiveCalls, toggleMute, toggleHold, transferCall: ctxTransfer, hangupOne, hangupAll } = useActiveCallContext();

  const [transferTarget, setTransferTarget] = useState<string | null>(null);
  const [transferNumber, setTransferNumber] = useState('');
  const [error, setError] = useState('');
  const [dialingSession, setDialingSession] = useState<DialingSession | null>(() => loadSession());
  const [advancingNext, setAdvancingNext] = useState(false);
  const [dialingAttempts, setDialingAttempts] = useState<DialingAttempt[]>([]);
  const [expandedCall, setExpandedCall] = useState<string | null>(null);
  const connectedConferenceRef = useRef<string | null>(null);
  const predictiveWinnerCallSidRef = useRef<string | null>(null);
  const [phoneTranslationEnabled, setPhoneTranslationEnabled] = useState(() => {
    try { return localStorage.getItem('sm_translation_conversation') === '1'; } catch { return false; }
  });
  const [translatedTranscripts, setTranslatedTranscripts] = useState<Record<string, string>>({});
  const translatedTranscriptRequests = useRef(new Map<string, string>());

  const apiUrl = useCallback((path: string) => `${BASE}api/${path}`, [BASE]);
  const bridgeOutbound = useReliableOutboundBridge(apiUrl);

  useEffect(() => {
    saveSession(dialingSession);
    if (dialingSession?.error) setError(dialingSession.error);
  }, [dialingSession]);

  useEffect(() => {
    if (!dialingSession) {
      setDialingAttempts([]);
      return;
    }
    let cancelled = false;
    const sync = async () => {
      try {
        const r = await apiFetch(apiUrl(`twilio/dialing/${dialingSession.id}/attempts`), { credentials: 'include' });
        if (!r.ok) return;
        const d = await r.json();
        if (cancelled) return;
        setDialingAttempts(d.attempts ?? []);
        if (d.session) {
          const queue = (() => {
            try {
              const parsed: unknown = JSON.parse(d.session.queueJson ?? "[]");
              return Array.isArray(parsed) ? parsed as DialingSession["queue"] : undefined;
            } catch {
              return undefined;
            }
          })();
          const settings = (() => {
            try { return JSON.parse(d.session.settingsJson ?? '{}') as { winnerCallSid?: string }; }
            catch { return {}; }
          })();
          if (d.session.status === 'completed') {
            setDialingSession(null);
            return;
          }
          const sessionStopped = d.session.status !== 'running';
          setDialingSession(prev => prev ? {
            ...prev,
            dialed: d.session.dialedCount ?? prev.dialed,
            total: d.session.totalNumbers ?? prev.total,
            queue: queue ?? prev.queue,
            winnerCallSid: settings.winnerCallSid,
            paused: prev.paused || sessionStopped,
            error: prev.error ?? (sessionStopped ? 'This dialing session is stopped. Review call history before restarting.' : undefined),
          } : null);
        }
      } catch {}
    };
    void sync();
    const timer = window.setInterval(sync, 2000);
    return () => { cancelled = true; window.clearInterval(timer); };
  }, [apiUrl, dialingSession?.id]);

  // Translation observes the existing live transcript only. It never touches
  // the Twilio media stream or call-control lifecycle.
  useEffect(() => {
    if (!phoneTranslationEnabled) return;
    const { source, target } = getTranslationPreferences();
    for (const call of activeCalls) {
      const text = call.liveTranscript?.trim();
      if (!text || source === target) continue;
      const requestKey = `${call.callSid}:${source}:${target}:${text}`;
      if (translatedTranscriptRequests.current.get(call.callSid) === requestKey) continue;
      translatedTranscriptRequests.current.set(call.callSid, requestKey);
      void translateFreeText(text, source, target)
        .then(translated => setTranslatedTranscripts(prev => ({ ...prev, [call.callSid]: translated })))
        .catch(() => {
          translatedTranscriptRequests.current.delete(call.callSid);
        });
    }
  }, [activeCalls, phoneTranslationEnabled]);

  const fetchHistory = useCallback(async () => {
    try {
      const r = await apiFetch(apiUrl(`twilio/history/${encodeURIComponent(userId)}`), { credentials: 'include' });
      if (r.status === 403) {
        const d = await r.json().catch(() => ({}));
        setError(d.error || 'Access denied — CALLL HOME subscription required.');
        navigate('/pricing');
        return;
      }
    } catch (e: unknown) {
      console.warn('[CalllHome] history sync error:', e instanceof Error ? e.message : e);
      setError('Could not refresh call history');
    }
  }, [apiUrl, userId, navigate]);

  useEffect(() => {
    if (!dialingSession) {
      predictiveWinnerCallSidRef.current = null;
      connectedConferenceRef.current = null;
      return;
    }

    if (dialingSession.mode === 'predictive') {
      const currentWinnerSid = predictiveWinnerCallSidRef.current ?? dialingSession.winnerCallSid ?? null;
      if (currentWinnerSid) {
        const winnerIsLive = activeCalls.some(call =>
          call.callSid === currentWinnerSid && !ENDED_STATUSES.includes(call.status),
        );
        if (winnerIsLive) {
          predictiveWinnerCallSidRef.current = currentWinnerSid;
          return;
        }
        predictiveWinnerCallSidRef.current = null;
        connectedConferenceRef.current = null;
        setDialingSession(prev => prev?.winnerCallSid
          ? { ...prev, winnerCallSid: undefined }
          : prev);
      }

      const sessionCallSids = new Set(dialingAttempts.flatMap(attempt =>
        attempt.callSid ? [attempt.callSid] : [],
      ));
      const sessionCalls = activeCalls.filter(call => sessionCallSids.has(call.callSid));
      const target = selectPredictiveBridgeTarget(sessionCalls);
      if (!target) return;

      predictiveWinnerCallSidRef.current = target.callSid;
      connectedConferenceRef.current = target.conferenceName;
      setDialingSession(prev => prev ? { ...prev, winnerCallSid: target.callSid } : prev);
      connectToConference(target.conferenceName).then(async () => {
        setError('');
        if (target.otherLiveCallSids.length > 0) {
          try {
            await cleanupOutboundCalls(apiUrl, target.otherLiveCallSids);
          } catch (err: unknown) {
            const message = err instanceof Error ? err.message : 'Could not end the other predictive calls';
            await apiFetch(apiUrl(`twilio/dialing/${dialingSession.id}/stop`), {
              method: 'POST',
              credentials: 'include',
            }).catch(() => {});
            setDialingSession(prev => prev ? { ...prev, paused: true, error: message } : prev);
            setError(`Connected to one call, but other calls could not be ended. The session was stopped: ${message}`);
          }
        }
      }).catch(async err => {
        console.warn('[CalllHome] predictive conference connection failed:', err instanceof Error ? err.message : err);
        const message = err instanceof Error ? err.message : 'Could not connect browser audio';
        await apiFetch(apiUrl(`twilio/dialing/${dialingSession.id}/stop`), {
          method: 'POST',
          credentials: 'include',
        }).catch(() => {});
        predictiveWinnerCallSidRef.current = null;
        connectedConferenceRef.current = null;
        setDialingSession(prev => prev ? { ...prev, paused: true, error: message } : prev);
        setError(`The predictive session was stopped because browser audio could not connect. ${message}`);
      });
      return;
    }

    const newlyAnswered = activeCalls.find(ac =>
      ac.status === 'in-progress' && ac.conferenceName && ac.conferenceName !== connectedConferenceRef.current,
    );
    if (newlyAnswered?.conferenceName) {
      const confName = newlyAnswered.conferenceName;
      connectedConferenceRef.current = confName;
      connectToConference(confName).then(() => {
        setError('');
      }).catch(err => {
        connectedConferenceRef.current = null;
        console.warn('[CalllHome] auto-reconnect to answered conference failed:', err instanceof Error ? err.message : err);
        setError(err instanceof Error ? err.message : 'Could not reconnect browser audio. Use RECONNECT and try again.');
      });
    }
  }, [activeCalls, apiFetch, apiUrl, connectToConference, dialingAttempts, dialingSession]);

  useEffect(() => {
    if (!activeCalls.some(ac => ac.status === 'in-progress' && ac.conferenceName)) {
      connectedConferenceRef.current = null;
    }
  }, [activeCalls]);

  useEffect(() => {
    if (!expandedCall) {
      const firstLive = activeCalls.find(c => c.status === 'in-progress');
      if (firstLive) setExpandedCall(firstLive.callSid);
    }
  }, [activeCalls, expandedCall]);

  const advanceSession = async () => {
    if (!dialingSession || dialingSession.paused || advancingNext) return;
    setAdvancingNext(true);
    setError('');
    try {
      const d = await bridgeOutbound(async () => {
        const r = await apiFetch(apiUrl(`twilio/dialing/${dialingSession.id}/next`), { method: 'POST', credentials: 'include' });
        const body = await r.json();
        if (r.status === 403) { navigate('/pricing'); throw new Error(body.error || 'Access denied'); }
        if (!r.ok) {
          if (body.paused) return { paused: true, error: body.error };
          throw new Error(body.error || 'Failed to advance session');
        }
        return body;
      }, created => created.callSid ? [{ callSid: created.callSid, conferenceName: created.conferenceName }] : [], {
        allowNoLegs: true,
        deferConferenceJoin: dialingSession.mode === 'predictive',
      });
      if (d.paused) {
        setDialingSession(prev => prev ? { ...prev, paused: true, error: d.error } : null);
        setError(d.error || 'Dialing stopped. Review call history before restarting.');
      } else if (d.completed) {
        setDialingSession(null);
      } else if (d.ok && d.callSid) {
        const newCall: ActiveCall = {
          callSid: d.callSid,
          phone: d.phone,
          name: d.name || '',
          status: d.status ?? 'queued',
          startTime: Date.now(),
          elapsed: 0,
          direction: 'outbound',
          conferenceName: d.conferenceName,
          contactId: d.contactId,
          leadId: d.leadId,
          leadStatus: d.leadStatus,
          company: d.company,
        };
        setActiveCalls(prev => [...prev, newCall]);
        setDialingSession(prev => prev ? { ...prev, dialed: prev.dialed + 1 } : null);
      } else if (d.skipped) {
        setDialingSession(prev => prev ? { ...prev, dialed: prev.dialed + 1 } : null);
        setError(`Skipped: ${d.error || 'Invalid number'}`);
      } else {
        setError(d.error || 'Failed to advance session');
      }
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : 'Network error';
      await apiFetch(apiUrl(`twilio/dialing/${dialingSession.id}/stop`), { method: 'POST', credentials: 'include' }).catch(() => {});
      setDialingSession(prev => prev ? {
        ...prev,
        paused: true,
        error: `Dialing stopped after an uncertain request. ${message} Review call history before restarting.`,
      } : null);
      setError(`Dialing stopped after an uncertain request. ${message} Review call history before restarting.`);
    }
    setAdvancingNext(false);
  };

  useEffect(() => {
    if (!dialingSession || dialingSession.paused || advancingNext || dialingSession.dialed >= dialingSession.total) return;
    if (dialingSession.mode !== 'auto' && dialingSession.mode !== 'predictive') return;
    if (dialingSession.mode === 'predictive' && predictiveWinnerCallSidRef.current) return;
    const terminal = new Set(['completed', 'failed', 'busy', 'no-answer', 'canceled']);
    const liveCount = activeCalls.filter(call => !terminal.has(call.status)).length;
    const targetConcurrency = dialingSession.mode === 'predictive' ? (dialingSession.concurrency ?? 3) : 1;
    if (liveCount >= targetConcurrency) return;
    const timer = window.setTimeout(() => {
      void advanceSession();
    }, Math.max(500, (dialingSession.delayBetweenCalls ?? 1) * 1000));
    return () => window.clearTimeout(timer);
  }, [
    dialingSession?.id,
    dialingSession?.mode,
    dialingSession?.dialed,
    dialingSession?.total,
    dialingSession?.concurrency,
    dialingSession?.delayBetweenCalls,
    dialingSession?.paused,
    advancingNext,
    activeCalls,
  ]);

  const stopSession = async () => {
    if (!dialingSession) return;
    try {
      const response = await apiFetch(apiUrl(`twilio/dialing/${dialingSession.id}/stop`), { method: 'POST', credentials: 'include' });
      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        throw new Error(body.error || `Could not stop session (${response.status})`);
      }
      setDialingSession(null);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Could not stop session');
    }
  };

  const updateLeadStatus = async (leadId: number, status: string) => {
    try {
      const response = await apiFetch(apiUrl(`leads/${leadId}`), {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ status }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.error || `Could not update CRM lead (${response.status})`);
      setDialingSession((previous) => previous ? {
        ...previous,
        queue: previous.queue?.map((entry) => entry.leadId === leadId ? { ...entry, leadStatus: status } : entry),
      } : null);
      setActiveCalls((previous) => previous.map((call) => call.leadId === leadId ? { ...call, leadStatus: status } : call));
      setError('');
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Could not update CRM lead status');
    }
  };

  const handleMute = async (sid: string, currentMuted: boolean) => {
    const result = await toggleMute(sid, currentMuted);
    if (!result.ok) {
      if (result.status === 403) { navigate('/pricing'); return; }
      setError(result.error || 'Could not mute call');
    }
  };

  const handleHold = async (sid: string, currentHold: boolean) => {
    const result = await toggleHold(sid, currentHold);
    if (!result.ok) {
      if (result.status === 403) { navigate('/pricing'); return; }
      setError(result.error || 'Could not hold call');
    }
  };

  const handleTransfer = async (sid: string) => {
    if (!transferNumber.trim()) return;
    const result = await ctxTransfer(sid, transferNumber);
    if (!result.ok) {
      if (result.status === 403) { navigate('/pricing'); return; }
      setError(result.error || 'Transfer failed');
    } else {
      setTransferTarget(null);
      setTransferNumber('');
    }
  };

  const handleHangup = async (sid: string) => {
    const result = await hangupOne(sid);
    if (!result.ok) {
      if (result.status === 403) { navigate('/pricing'); return; }
      setError(result.error || 'Could not hang up');
    }
  };

  const handleHangupAll = async () => {
    const result = await hangupAll();
    if (!result.ok) {
      if (result.status === 403) { navigate('/pricing'); return; }
      setError(result.error || 'Could not hang up all');
    }
    fetchHistory();
  };

  const liveCount = activeCalls.filter(c => !ENDED_STATUSES.includes(c.status)).length;
  const onHoldCount = activeCalls.filter(c => c.onHold && !ENDED_STATUSES.includes(c.status)).length;
  const mutedCount = activeCalls.filter(c => c.muted && !ENDED_STATUSES.includes(c.status)).length;
  const completedCount = activeCalls.filter(c => c.status === 'completed').length;
  const ringingCount = activeCalls.filter(c => c.status === 'ringing').length;
  const totalElapsed = activeCalls.reduce((a, c) => a + c.elapsed, 0);

  const statusColor = (status: string) => {
    if (ENDED_STATUSES.includes(status)) return slate(0.2);
    if (status === 'ringing') return warning(0.8);
    if (status === 'in-progress') return slate(0.9);
    return slate(0.5);
  };

  const statusLabel = (status: string) => {
    if (status === 'in-progress') return 'CONNECTED';
    if (status === 'ringing') return 'RINGING';
    if (status === 'queued') return 'QUEUED';
    return status.toUpperCase().replace(/-/g, ' ');
  };

  return (
    <PhonePageLayout
      title="ACTIVE CALLS"
      subtitle="Live call monitoring, control, and signal management"
      icon={<Zap size={24} style={{ color: liveCount > 0 ? slate(0.9) : slate(0.5) }} />}
      statusLine={
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <MiniWaveform active={liveCount > 0} bars={6} />
          <span style={{ color: liveCount > 0 ? slate(0.6) : slate(0.2) }}>
            {liveCount > 0 ? `${liveCount} ACTIVE LINE${liveCount !== 1 ? 'S' : ''}` : 'ALL LINES IDLE'}
          </span>
          <SignalMeter level={Math.min(liveCount + 1, 5)} />
        </div>
      }
      actions={
        liveCount > 0 ? (
          <PhoneBtn onClick={handleHangupAll} color={destructive}>
            <PhoneOff size={14} /> HANG UP ALL ({liveCount})
          </PhoneBtn>
        ) : undefined
      }
    >
      {error && (
        <div style={{ marginBottom: 16, padding: '12px 18px', background: slate(0.02), border: `1px solid ${destructive(0.2)}`, borderRadius: 8, fontSize: '0.65rem', color: destructive(0.9), display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <AlertTriangle size={14} />
            {error}
          </div>
          <button onClick={() => setError('')} style={{ background: 'none', border: 'none', color: destructive(0.55), cursor: 'pointer' }}><X size={14} /></button>
        </div>
      )}

      {dialingSession && (
        <PhoneCard style={{ marginBottom: 20 }}>
          <div style={{ padding: '16px 24px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
              <div style={{
                width: 44, height: 44, borderRadius: 10, flexShrink: 0,
                background: slate(0.02),
                border: `1px solid ${slate(0.25)}`, display: 'flex', alignItems: 'center', justifyContent: 'center',
                animation: 'none 2s infinite' }}>
                <Radio size={20} style={{ color: slate(0.8) }} />
              </div>
              <div>
                <div style={{ fontSize: '0.42rem', color: dialingSession.paused ? warning(0.8) : slate(0.55), letterSpacing: '0.2em', marginBottom: 3 }}>
                  {dialingSession.paused ? 'DIALING SESSION PAUSED' : 'ACTIVE DIALING SESSION'}
                </div>
                <div style={{ fontSize: '0.85rem', color: slate(0.9), letterSpacing: '0.05em' }}>
                  {dialingSession.mode.toUpperCase()} · {dialingSession.dialed} / {dialingSession.total} DIALED
                </div>
                <div style={{ marginTop: 8, width: 220, height: 4, background: slate(0.06), borderRadius: 2, overflow: 'hidden' }}>
                  <div style={{
                    height: '100%',
                    width: `${Math.round((dialingSession.dialed / dialingSession.total) * 100)}%`,
                    background: slate(0.02),
                    borderRadius: 2, transition: 'width 0.5s ease' }} />
                </div>
                <div style={{ fontSize: '0.4rem', color: slate(0.55), marginTop: 4 }}>
                  {dialingSession.total - dialingSession.dialed} contacts remaining
                </div>
                {(dialingSession.queue?.length ?? 0) > dialingSession.dialed && (
                  <div style={{ marginTop: 10, display: 'grid', gap: 4 }}>
                    <div style={{ fontSize: '0.4rem', color: slate(0.55), letterSpacing: '0.12em' }}>CALLING NEXT</div>
                    {dialingSession.queue!.slice(dialingSession.dialed, dialingSession.dialed + 5).map((entry, index) => (
                      <div key={`${entry.phone}-${index}`} style={{ fontSize: '0.55rem', color: slate(index === 0 ? 0.9 : 0.55) }}>
                        {index + 1}. {entry.name || 'Unknown contact'} · {formatPhone(entry.phone)}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
            <div style={{ display: 'flex', gap: 8, flexShrink: 0, flexWrap: 'wrap' }}>
              {dialingSession.mode === 'power' && (
                <PhoneBtn
                  onClick={advanceSession}
                  disabled={dialingSession.paused || advancingNext || dialingSession.dialed >= dialingSession.total}
                  color={primary}

                >
                  {advancingNext ? 'DIALING...' : 'NEXT CONTACT'}
                  <ChevronRight size={13} />
                </PhoneBtn>
              )}
              <PhoneBtn onClick={stopSession} color={destructive}>
                <X size={13} /> STOP SESSION
              </PhoneBtn>
            </div>
          </div>
        </PhoneCard>
      )}

      {dialingSession && dialingAttempts.length > 0 && (
        <PhoneCard style={{ marginBottom: 20 }}>
          <PhoneCardHeader>LIVE NUMBER TRACKING</PhoneCardHeader>
          <div style={{ overflowX: 'hidden' }}>
            {dialingAttempts.map((attempt) => {
              const crmLead = dialingSession.queue?.[attempt.queueIndex ?? -1];
              const stage = crmLead?.leadStatus;
              const recording = attempt.recordingSid || attempt.recordingUrl
                ? 'RECORDED'
                : attempt.status === 'answered' || attempt.status === 'in-progress'
                  ? 'RECORDING'
                  : '—';
              return isMobile ? (
                <div key={attempt.id} style={{ padding: 12, borderBottom: `1px solid ${slate(0.08)}`, display: 'grid', gap: 8 }}>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: '0.58rem', color: slate(0.85), overflowWrap: 'anywhere' }}>
                      #{(attempt.queueIndex ?? 0) + 1} · {attempt.name || 'Unknown'}
                    </div>
                    <div style={{ marginTop: 3, fontSize: '0.46rem', color: slate(0.5), overflowWrap: 'anywhere' }}>{formatPhone(attempt.phone)}</div>
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center', fontSize: '0.4rem' }}>
                    <span style={{ color: statusColor(attempt.status), border: `1px solid ${statusColor(attempt.status)}`, borderRadius: 999, padding: '3px 7px' }}>
                      {statusLabel(attempt.status)}
                    </span>
                    {stage && (
                      <span style={{ color: primary(0.8), border: `1px solid ${primary(0.2)}`, borderRadius: 999, padding: '3px 7px' }}>
                        LEAD · {stage.replace('_', ' ').toUpperCase()}
                      </span>
                    )}
                    <span style={{ color: slate(0.55) }}>{formatDuration(attempt.durationSeconds ?? 0)}</span>
                    <span style={{ color: attempt.recordingSid || attempt.recordingUrl ? primary(0.9) : slate(0.4) }}>{recording}</span>
                  </div>
                </div>
              ) : (
                <div
                  key={attempt.id}
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '30px minmax(0, 1fr) 95px 105px 70px 80px',
                    gap: 8,
                    alignItems: 'center',
                    padding: '10px 14px',
                    borderBottom: `1px solid ${slate(0.08)}`,
                    fontSize: '0.48rem',
                  }}
                >
                  <span style={{ color: slate(0.45) }}>#{(attempt.queueIndex ?? 0) + 1}</span>
                  <span style={{ color: slate(0.85), minWidth: 0, overflowWrap: 'anywhere' }}>
                    {attempt.name || 'Unknown'} · {formatPhone(attempt.phone)}
                  </span>
                  <span style={{ color: statusColor(attempt.status) }}>{statusLabel(attempt.status)}</span>
                  <span style={{ color: primary(0.7) }}>{stage ? stage.replace('_', ' ').toUpperCase() : '—'}</span>
                  <span style={{ color: slate(0.6) }}>{formatDuration(attempt.durationSeconds ?? 0)}</span>
                  <span style={{ color: attempt.recordingSid || attempt.recordingUrl ? primary(0.9) : slate(0.4) }}>{recording}</span>
                </div>
              );
            })}
          </div>
        </PhoneCard>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : 'repeat(5, 1fr)', gap: 10, marginBottom: 20 }}>
        <StatBlock label="LIVE" value={liveCount} color={liveCount > 0 ? slate : undefined} sub={liveCount > 0 ? 'active' : 'idle'} />
        <StatBlock label="RINGING" value={ringingCount} color={ringingCount > 0 ? warning : undefined} />
        <StatBlock label="ON HOLD" value={onHoldCount} color={onHoldCount > 0 ? warning : undefined} />
        <StatBlock label="COMPLETED" value={completedCount} color={primary} />
        <StatBlock label="TOTAL TIME" value={formatDuration(totalElapsed)} sub="aggregate" color={accent} />
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 300px', gap: 20, alignItems: 'start' }}>
        <PhoneCard>
          <PhoneCardHeader
            accent={liveCount > 0 ? slate(0.6) : undefined}
            style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
          >
            <span>{liveCount > 0 ? 'LIVE CALL MONITOR' : 'CALL MONITOR'}</span>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              {liveCount > 0 && (
                <div style={{
                  width: 8, height: 8, borderRadius: '50%', background: destructive(0.9),
                  animation: 'pulse 1s infinite' }} />
              )}
              <span style={{ color: liveCount > 0 ? slate(0.7) : slate(0.2), fontSize: '0.5rem' }}>
                {liveCount > 0 ? `${liveCount} LIVE` : 'IDLE'}
              </span>
            </div>
          </PhoneCardHeader>

          {activeCalls.length === 0 ? (
            <EmptyState message="NO ACTIVE CALLS — USE DIALER OR CONTACTS TO INITIATE CALLS" icon={<Phone size={32} />} />
          ) : (
            activeCalls.map((c, i) => {
              const ended = ENDED_STATUSES.includes(c.status);
              const isLive = c.status === 'in-progress';
              const isRinging = c.status === 'ringing';
              const showTransfer = transferTarget === c.callSid;
              const isExpanded = expandedCall === c.callSid;
              const crmLead = dialingSession?.queue?.find((entry) =>
                c.leadId ? entry.leadId === c.leadId : entry.phone === c.phone,
              );
              const leadId = c.leadId ?? crmLead?.leadId;
              const leadStatus = crmLead?.leadStatus ?? c.leadStatus ?? 'new';
              return (
                <div key={c.callSid || i} style={{
                  borderBottom: `1px solid ${slate(0.06)}`,
                  opacity: ended ? 0.4 : 1,
                  background: isLive ? slate(0.02) : isRinging ? warning(0.02) : 'transparent',
                  transition: 'all 0.3s ease' }}>
                  <div style={{ padding: '16px 20px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: isLive ? 12 : 0 }}>
                      <div style={{
                        width: 44, height: 44, borderRadius: 10, flexShrink: 0,
                        background: slate(0.02),
                        border: `1px solid ${isLive ? slate(0.25) : isRinging ? warning(0.25) : slate(0.08)}`,
                        display: 'flex', alignItems: 'center', justifyContent: 'center',

                        position: 'relative' }}>
                        {isRinging ? (
                          <Phone size={18} style={{ color: warning(0.8), animation: 'pulse 0.5s infinite' }} />
                        ) : (
                          <span style={{ fontSize: '1rem', color: isLive ? slate(0.7) : slate(0.3) }}>
                            {c.name?.[0]?.toUpperCase() || '#'}
                          </span>
                        )}
                        <div style={{
                          position: 'absolute', bottom: -2, right: -2,
                          width: 10, height: 10, borderRadius: '50%',
                          background: statusColor(c.status),
                          border: `2px solid ${slate(0.1)}` }} />
                      </div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: '0.9rem', color: slate(isLive ? 0.95 : 0.7), whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {c.name || formatPhone(c.phone)}
                        </div>
                        <div style={{ fontSize: '0.5rem', color: slate(0.55), marginTop: 3, display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                          <span>{formatPhone(c.phone)}</span>
                          <span style={{ color: slate(0.55) }}>·</span>
                          <span style={{
                            color: isLive ? slate(0.6) : isRinging ? warning(0.7) : slate(0.3),
                            padding: '1px 6px', borderRadius: 3,
                            background: isLive ? slate(0.06) : isRinging ? warning(0.06) : 'transparent',
                            border: `1px solid ${isLive ? slate(0.15) : isRinging ? warning(0.15) : 'transparent'}` }}>
                            {statusLabel(c.status)}
                          </span>
                          <span style={{ color: slate(0.55) }}>·</span>
                          <span style={{ fontVariantNumeric: 'tabular-nums' }}>{formatDuration(c.elapsed)}</span>
                          {!ended && (
                            <SignalMeter
                              level={c.signalLevel ?? callStatusToSignalLevel(c.status)}
                              color={isLive ? slate : isRinging ? warning : undefined}
                            />
                          )}
                          {c.direction === 'inbound' && <span style={{ color: primary(0.7) }}>↙ IN</span>}
                          {c.muted && <span style={{ color: warning(0.7) }}><VolumeX size={10} style={{ marginRight: 4 }} /> MUTED</span>}
                          {c.onHold && <span style={{ color: warning(0.7) }}>⏸ HOLD</span>}
                          {c.recordingActive && <span style={{ color: destructive(0.7), display: 'flex', alignItems: 'center', gap: 2 }}><div style={{ width: 5, height: 5, borderRadius: '50%', background: destructive(0.9), animation: 'pulse 1s infinite' }} /> REC</span>}
                        </div>
                      </div>
                      <div style={{
                        display: 'flex',
                        gap: 6,
                        flexShrink: 0,
                        flexWrap: 'wrap',
                        alignItems: 'center',
                        width: isMobile ? '100%' : 'auto',
                        paddingLeft: isMobile ? 56 : 0,
                      }}>
                        {!ended && (
                          <PhoneBtn onClick={() => setExpandedCall(isExpanded ? null : c.callSid)} color={isExpanded ? slate : undefined} size="sm" title="Call details">
                            <FileText size={13} />
                          </PhoneBtn>
                        )}
                        {!ended && (
                          <>
                            <PhoneBtn onClick={() => handleMute(c.callSid, !!c.muted)} color={c.muted ? warning : slate} size="sm" title={c.muted ? 'Unmute' : 'Mute'}>
                              {c.muted ? <MicOff size={13} /> : <Mic size={13} />}
                            </PhoneBtn>
                            <PhoneBtn onClick={() => handleHold(c.callSid, !!c.onHold)} color={c.onHold ? warning : slate} size="sm" title={c.onHold ? 'Resume' : 'Hold'}>
                              {c.onHold ? <PlayCircle size={13} /> : <PauseCircle size={13} />}
                            </PhoneBtn>
                            <PhoneBtn onClick={() => setTransferTarget(showTransfer ? null : c.callSid)} color={primary} size="sm" title="Transfer">
                              <ArrowRightLeft size={13} />
                            </PhoneBtn>
                            <PhoneBtn onClick={() => handleHangup(c.callSid)} color={destructive} size="sm">
                              <PhoneOff size={13} />
                            </PhoneBtn>
                          </>
                        )}
                      </div>
                    </div>
                    {leadId && (
                      <div style={{
                        marginLeft: isMobile ? 0 : 58,
                        marginTop: 8,
                        padding: '8px 10px',
                        display: 'flex',
                        alignItems: 'center',
                        flexWrap: 'wrap',
                        gap: 8,
                        border: `1px solid ${primary(0.16)}`,
                        borderRadius: 6,
                        background: primary(0.025),
                      }}>
                        <span style={{ fontSize: '0.38rem', letterSpacing: '0.12em', color: primary(0.7) }}>CRM LEAD</span>
                        {c.company && <span style={{ fontSize: '0.45rem', color: slate(0.55) }}>{c.company}</span>}
                        <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: '0.4rem', color: slate(0.55) }}>
                          STAGE
                          <select
                            aria-label={`CRM lead stage for ${c.name || c.phone}`}
                            value={leadStatus}
                            disabled={!dialingSession?.canEditLeadStatus}
                            onChange={(event) => void updateLeadStatus(leadId, event.target.value)}
                            style={{
                              maxWidth: isMobile ? 150 : 180,
                              padding: '5px 7px',
                              border: `1px solid ${slate(0.18)}`,
                              borderRadius: 4,
                              background: 'white',
                              color: slate(0.85),
                              fontSize: '0.43rem',
                            }}
                          >
                            {LEAD_STAGE_OPTIONS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                          </select>
                        </label>
                      </div>
                    )}
                    {isLive && <CallWaveformVisualizer active={!c.muted && !c.onHold} color={c.onHold ? warning : slate} />}

                    {isExpanded && (
                      <div style={{ marginTop: 12, borderTop: `1px solid ${slate(0.06)}`, paddingTop: 12 }}>
                        <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: 8, marginBottom: 12 }}>
                          {[
                            { icon: Hash, label: 'CALL SID', value: c.callSid?.slice(-8) || '—', full: c.callSid },
                            { icon: User, label: 'CONTACT', value: c.name || 'UNKNOWN' },
                            { icon: Phone, label: 'NUMBER', value: formatPhone(c.phone) },
                            { icon: Clock, label: 'STARTED', value: new Date(c.startTime).toLocaleTimeString() },
                            { icon: Activity, label: 'DURATION', value: formatDuration(c.elapsed) },
                            { icon: Volume2, label: 'DIRECTION', value: (c.direction || 'outbound').toUpperCase() },
                            { icon: Shield, label: 'ENCRYPTION', value: 'TLS 1.3 / SRTP' },
                            { icon: Radio, label: 'CONFERENCE', value: c.conferenceName ? c.conferenceName.slice(-10) : 'DIRECT' },
                          ].map(({ icon: Icon, label, value, full }) => (
                            <div key={label} style={{ padding: '6px 8px', background: slate(0.02), borderRadius: 4, border: `1px solid ${slate(0.06)}` }} title={full || value}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 4, marginBottom: 2 }}>
                                <Icon size={9} style={{ color: slate(0.55) }} />
                                <span style={{ fontSize: '0.35rem', color: slate(0.55), letterSpacing: '0.15em' }}>{label}</span>
                              </div>
                              <div style={{ fontSize: '0.5rem', color: slate(0.6), fontVariantNumeric: 'tabular-nums', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{value}</div>
                            </div>
                          ))}
                        </div>

                        <div style={{ background: slate(0.02), borderRadius: 6, border: `1px solid ${slate(0.06)}`, overflow: 'hidden' }}>
                          <div style={{ padding: '8px 10px', borderBottom: `1px solid ${slate(0.06)}`, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                              <MessageSquare size={10} style={{ color: slate(0.55) }} />
                              <span style={{ fontSize: '0.4rem', color: slate(0.55), letterSpacing: '0.15em' }}>LIVE TRANSCRIPT</span>
                              {isLive && <div style={{ width: 5, height: 5, borderRadius: '50%', background: slate(0.6), animation: 'pulse 1.5s infinite' }} />}
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                              <button
                                type="button"
                                onClick={() => setPhoneTranslationEnabled(enabled => !enabled)}
                                title="Translate the live transcript without changing the call audio"
                                style={{ padding: '2px 5px', background: phoneTranslationEnabled ? 'rgba(34,197,94,.12)' : 'transparent', border: `1px solid ${phoneTranslationEnabled ? 'rgba(34,197,94,.45)' : slate(0.18)}`, color: phoneTranslationEnabled ? '#86efac' : slate(0.45), cursor: 'pointer', fontSize: '0.33rem', letterSpacing: '0.08em' }}
                              >
                                {phoneTranslationEnabled ? 'LANG ON' : 'LANG OFF'}
                              </button>
                              <span style={{ fontSize: '0.35rem', color: slate(0.55) }}>AUTO-CAPTURE</span>
                            </div>
                          </div>
                          <div style={{
                            padding: '10px 12px', minHeight: 60, maxHeight: 150, overflowY: 'auto',
                            fontSize: '0.5rem', color: slate(0.5), lineHeight: 1.6, whiteSpace: 'pre-wrap',
                            ...(boomerMode ? {} : { fontFamily: "var(--font-sans)" }) }}>
                            {c.liveTranscript
                              ? c.liveTranscript
                              : isLive
                                ? <><Loader2 size={10} style={{ marginRight: 4, display: 'inline' }} className="animate-spin" /> Waiting for speech...</>
                                : isRinging
                                  ? <><PhoneIncoming size={10} style={{ marginRight: 4 }} /> Connecting...</>
                                  : 'No transcript available'
                            }
                            {phoneTranslationEnabled && c.liveTranscript && translatedTranscripts[c.callSid] && (
                              <div style={{ marginTop: 8, paddingTop: 7, borderTop: `1px solid ${slate(0.1)}`, color: '#86efac' }}>
                                <div style={{ fontSize: '0.35rem', color: '#86efac', letterSpacing: '0.12em', marginBottom: 3 }}>
                                  TRANSLATED · {getTranslationLanguage(getTranslationPreferences().target).nativeName.toUpperCase()}
                                </div>
                                {translatedTranscripts[c.callSid]}
                              </div>
                            )}
                          </div>
                        </div>

                        {c.aiCoachTip && (
                          <div style={{ marginTop: 8, padding: '8px 10px', background: primary(0.03), borderRadius: 6, border: `1px solid ${primary(0.1)}` }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 4, marginBottom: 4 }}>
                              <Zap size={9} style={{ color: primary(0.6) }} />
                              <span style={{ fontSize: '0.35rem', color: primary(0.5), letterSpacing: '0.15em' }}>AI COACH</span>
                            </div>
                            <div style={{ fontSize: '0.45rem', color: primary(0.7), lineHeight: 1.5 }}>{c.aiCoachTip}</div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                  {showTransfer && (
                    <div style={{ padding: '12px 20px', display: 'flex', gap: 8, background: primary(0.03), borderTop: `1px solid ${primary(0.1)}` }}>
                      <input value={transferNumber} onChange={e => setTransferNumber(e.target.value)} placeholder="Transfer to number..." style={{ ...INPUT_STYLE, flex: 1 }} onKeyDown={e => { if (e.key === 'Enter') handleTransfer(c.callSid); }} />
                      <PhoneBtn onClick={() => handleTransfer(c.callSid)} color={primary} disabled={!transferNumber.trim()}>TRANSFER</PhoneBtn>
                      <PhoneBtn onClick={() => { setTransferTarget(null); setTransferNumber(''); }} color={destructive} size="sm"><X size={12} /></PhoneBtn>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </PhoneCard>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {liveCount > 0 && activeCalls.filter(c => c.status === 'in-progress').length > 0 && (
            <PhoneCard>
              <PhoneCardHeader accent={slate(0.5)}>PRIMARY CALL</PhoneCardHeader>
              <div style={{ padding: '20px 16px', textAlign: 'center' }}>
                <ElapsedTimer boomer={boomerMode} seconds={activeCalls.find(c => c.status === 'in-progress')?.elapsed ?? 0} />
                <div style={{ fontSize: '0.55rem', color: slate(0.55), marginTop: 8, letterSpacing: '0.15em' }}>
                  {activeCalls.find(c => c.status === 'in-progress')?.name || 'UNKNOWN'}
                </div>
                <div style={{ margin: '16px 0 8px' }}>
                  <CallWaveformVisualizer active color={slate} />
                </div>
                {(() => {
                  const primaryCall = activeCalls.find(c => c.status === 'in-progress');
                  const sig = primaryCall ? (primaryCall.signalLevel ?? callStatusToSignalLevel(primaryCall.status)) : 0;
                  const sigLabel = sig >= 4 ? 'STRONG' : sig >= 2 ? 'FAIR' : sig >= 1 ? 'WEAK' : 'NO SIGNAL';
                  return (
                    <div style={{ display: 'flex', gap: 4, justifyContent: 'center', marginTop: 8 }}>
                      <SignalMeter level={sig} />
                      <span style={{ fontSize: '0.42rem', color: slate(0.55), marginLeft: 6 }}>SIGNAL {sigLabel}</span>
                    </div>
                  );
                })()}
              </div>
            </PhoneCard>
          )}

          <PhoneCard>
            <PhoneCardHeader>CALL STATISTICS</PhoneCardHeader>
            <div style={{ padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: 10 }}>
              {[
                ['TOTAL CALLS', activeCalls.length, slate],
                ['LIVE NOW', liveCount, slate],
                ['RINGING', ringingCount, warning],
                ['ON HOLD', onHoldCount, warning],
                ['MUTED', mutedCount, warning],
                ['COMPLETED', completedCount, primary],
                ['FAILED', activeCalls.filter(c => c.status === 'failed').length, destructive],
              ].map(([label, val, col]) => (
                <div key={label as string} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: '0.5rem', color: slate(0.55), letterSpacing: '0.1em' }}>{label as string}</span>
                  <span style={{ fontSize: '0.85rem', color: (col as (o: number) => string)(val ? 0.8 : 0.2), fontVariantNumeric: 'tabular-nums' }}>{val as number}</span>
                </div>
              ))}
            </div>
          </PhoneCard>

          <PhoneCard>
            <PhoneCardHeader>CONTROLS</PhoneCardHeader>
            <div style={{ padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: 8 }}>
              <PhoneBtn onClick={() => setActiveCalls(prev => prev.filter(c => !ENDED_STATUSES.includes(c.status)))} style={{ justifyContent: 'center' }}>
                CLEAR ENDED CALLS
              </PhoneBtn>
              <PhoneBtn onClick={() => { setActiveCalls([]); saveActiveCalls([]); }} color={destructive} style={{ justifyContent: 'center' }}>
                CLEAR ALL
              </PhoneBtn>
            </div>
          </PhoneCard>

          <PhoneCard>
            <PhoneCardHeader accent={slate(0.25)}>SYSTEM INFO</PhoneCardHeader>
            <div style={{ padding: '12px 16px' }}>
              {[
                ['PROTOCOL', 'TLS 1.3 / SRTP'],
                ['CODEC', 'OPUS 48kHz'],
                ['LATENCY', '< 120ms'],
                ['PROVIDER', 'TWILIO'],
              ].map(([k, v]) => (
                <div key={k} style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                  <span style={{ fontSize: '0.42rem', color: slate(0.55), letterSpacing: '0.1em' }}>{k}</span>
                  <span style={{ fontSize: '0.42rem', color: slate(0.55), fontVariantNumeric: 'tabular-nums' }}>{v}</span>
                </div>
              ))}
            </div>
          </PhoneCard>
        </div>
      </div>
    </PhonePageLayout>
  );
}

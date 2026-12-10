import { apiFetch } from '@/lib/api-client';
import { useIsMobile } from '@/hooks/use-mobile';
import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { Radio, Users, Zap, Square, CheckSquare, Loader2, X, Search, RefreshCw, Rocket } from 'lucide-react';
import { usePlan } from '@/hooks/use-plan';
import { useLocation } from 'wouter';
import { PhonePageLayout, PhoneCard, PhoneCardHeader, PhoneBtn, EmptyState, StatBlock, MiniWaveform, INPUT_STYLE } from './PhoneLayout';
import {
  slate, destructive, warning, primary, accent, formatPhone,
  addActiveCallsBatch,
  type BatchResult, type ActiveCall } from '@/lib/phone-utils';
import { useCalllHomeNavigate } from './CalllHomeContext';
import { useReliableOutboundBridge } from '@/hooks/useReliableOutboundBridge';
import type { CountryCode } from 'libphonenumber-js/max';
import { PhoneCountrySelect } from './PhoneCountrySelect';

type DialMode = 'power' | 'auto' | 'predictive';

interface DialingSession {
  id: number;
  mode: string;
  total: number;
  dialed: number;
  queue: Array<{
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
  paused?: boolean;
  error?: string;
}

interface DialQueueLead {
  id: number;
  leadId: number;
  contactId: number | null;
  name: string;
  phone: string;
  company?: string;
  leadStatus: string;
  phoneCallPermission: boolean;
  dialable: boolean;
  unavailableReason: string | null;
}

export default function PhoneSessionsPage() {
  const isMobile = useIsMobile();

  const BASE = import.meta.env.BASE_URL;
  const { features: planFeatures } = usePlan();
  const hasAdvancedDialing = planFeatures.has('phone_advanced');
  const [, rawNavigate] = useLocation();
  const hubNav = useCalllHomeNavigate();
  const navigate = useCallback((path: string) => {
    if (!hubNav(path)) rawNavigate(path);
  }, [hubNav, rawNavigate]);
  const [queueLeads, setQueueLeads] = useState<DialQueueLead[]>([]);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [dialingMode, setDialingMode] = useState<DialMode>('power');
  const modeTouched = useRef(false);
  const [dialCountry, setDialCountry] = useState<CountryCode>('US');
  const [dialingSession, setDialingSession] = useState<DialingSession | null>(null);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [concurrency, setConcurrency] = useState(3);
  const [delayBetweenCalls, setDelayBetweenCalls] = useState(5);
  const [policy, setPolicy] = useState({ maxConcurrency: 5, minDelaySeconds: 1, maxQueueSize: 250 });
  const [canManagePolicy, setCanManagePolicy] = useState(false);

  const apiUrl = useCallback((path: string) => `${BASE}api/${path}`, [BASE]);
  const bridgeOutbound = useReliableOutboundBridge(apiUrl);

  useEffect(() => {
    if (!modeTouched.current) setDialingMode(hasAdvancedDialing ? 'auto' : 'power');
  }, [hasAdvancedDialing]);

  useEffect(() => {
    apiFetch(apiUrl(`twilio/dialing/queue?countryCode=${encodeURIComponent(dialCountry)}`), { credentials: 'include' })
      .then(async r => {
        const d = await r.json().catch(() => ({}));
        if (r.status === 403 && d?.upgrade) { navigate('/pricing'); return; }
        if (r.ok && Array.isArray(d?.queue)) {
          setQueueLeads(d.queue);
          setError('');
        } else {
          setQueueLeads([]);
          setError(d?.error || `Failed to load CRM leads (${r.status})`);
        }
      })
      .catch(() => setError('Network error loading CRM leads'));
  }, [apiUrl, dialCountry, navigate]);

  useEffect(() => {
    setSelected((previous) => new Set(
      [...previous].filter((id) => queueLeads.some((lead) => lead.id === id && lead.dialable)),
    ));
  }, [queueLeads]);

  useEffect(() => {
    apiFetch(apiUrl('twilio/dialing/policy'), { credentials: 'include' })
      .then(async r => {
        if (!r.ok) return;
        const d = await r.json();
        if (d.policy) {
          setPolicy(d.policy);
          setConcurrency((current) => Math.min(current, d.policy.maxConcurrency));
          setDelayBetweenCalls((current) => Math.max(current, d.policy.minDelaySeconds));
        }
        setCanManagePolicy(Boolean(d.canManage));
      })
      .catch(() => {});
  }, [apiUrl]);

  const filtered = useMemo(() => {
    if (!search.trim()) return queueLeads;
    const q = search.toLowerCase();
    return queueLeads.filter(c => c.name.toLowerCase().includes(q) || c.phone.includes(q) || (c.company ?? '').toLowerCase().includes(q));
  }, [queueLeads, search]);

  const toggleSelect = (id: number) => {
    setSelected(prev => { const n = new Set(prev); n.has(id) ? n.delete(id) : n.add(id); return n; });
  };

  const selectAll = () => {
    const dialableIds = filtered.filter((lead) => lead.dialable).map((lead) => lead.id);
    if (selected.size === dialableIds.length && dialableIds.length > 0) setSelected(new Set());
    else setSelected(new Set(dialableIds));
  };

  const startDialingSession = async () => {
    const selectedLeads = queueLeads.filter(c => selected.has(c.id) && c.dialable);
    if (selectedLeads.length === 0) { setError('Select at least one CRM lead with recorded phone-call permission'); return; }
    setLoading(true);
    setError('');
    try {
      const d = await bridgeOutbound(async () => {
        const r = await apiFetch(apiUrl('twilio/dialing/start'), {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'include',
          body: JSON.stringify({
            mode: dialingMode,
            leadIds: selectedLeads.map(c => c.leadId),
            settings: { concurrency, delayBetweenCalls },
            countryCode: dialCountry,
          }) });
        const body = await r.json();
        if (r.status === 403 && body.upgrade) rawNavigate('/pricing');
        if (!r.ok) throw new Error(body.error || 'Failed to start dialing session');
        return body;
        }, created => (created.calls ?? []).filter((c: BatchResult) => c.ok && c.callSid).map((c: BatchResult & { conferenceName?: string }) => ({ callSid: c.callSid!, conferenceName: c.conferenceName })), {
          allowNoLegs: true,
          deferConferenceJoin: dialingMode === 'predictive',
        });
      {
        const batchCalls = d.calls as (BatchResult & {
          conferenceName?: string;
          contactId?: number;
          leadId?: number;
          leadStatus?: string;
          company?: string;
        })[];
        const newActiveCalls: ActiveCall[] = batchCalls
          .filter(c => c.ok && c.callSid)
          .map(c => ({
            callSid: c.callSid!,
            phone: c.phone,
            name: c.name ?? c.phone,
            status: c.status ?? 'queued',
            startTime: Date.now(),
            elapsed: 0,
            direction: 'outbound',
            conferenceName: c.conferenceName,
            contactId: c.contactId,
            leadId: c.leadId,
            leadStatus: c.leadStatus,
            company: c.company,
          }));
        addActiveCallsBatch(newActiveCalls);
        const session = {
          id: d.sessionId,
          mode: d.mode,
          total: d.queue?.length ?? selectedLeads.length,
          dialed: batchCalls.filter((c: BatchResult) => c.ok).length,
          queue: d.queue ?? selectedLeads.map(c => ({
            phone: c.phone,
            name: c.name,
            company: c.company,
            contactId: c.contactId ?? undefined,
            leadId: c.leadId,
            leadStatus: c.leadStatus,
            consentGiven: true,
          })),
          canEditLeadStatus: Boolean(d.settings?.crmCanEditLeadStatus),
          concurrency: d.settings?.concurrency,
          delayBetweenCalls: d.settings?.delayBetweenCalls,
          paused: Boolean(d.paused),
          error: d.error,
        };
        setDialingSession(session);
        try { sessionStorage.setItem('phone_dialing_session', JSON.stringify(session)); } catch {}
        setSelected(new Set());
        navigate('/phone/active');
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Dialing failed');
    }
    setLoading(false);
  };

  const stopDialingSession = async () => {
    if (!dialingSession) return;
    try {
      const r = await apiFetch(apiUrl(`twilio/dialing/${dialingSession.id}/stop`), { method: 'POST', credentials: 'include' });
      if (r.ok) {
        setDialingSession(null);
      } else {
        const d = await r.json().catch(() => ({}));
        setError(d.error || 'Failed to stop session');
      }
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Network error — could not stop session');
    }
  };

  const MODES: { key: DialMode; label: string; desc: string; details: string; color: (o: number) => string; icon: React.ReactNode }[] = [
    { key: 'power', label: 'POWER DIALING', desc: 'Manual queue advancement', details: 'Call one contact at a time. When a call ends, you manually advance to the next contact in the queue.', color: slate, icon: <Zap size={14} /> },
    { key: 'auto', label: 'AUTO DIALING', desc: 'Automatic queue progression', details: 'Automatically dials the next contact after the current call completes. Configurable delay between calls.', color: primary, icon: <RefreshCw size={14} /> },
    { key: 'predictive', label: 'PREDICTIVE DIALING', desc: 'One live target per available agent', details: 'Keeps one outbound target per agent so an answered call is not competing for the same agent.', color: accent, icon: <Rocket size={14} /> },
  ];

  const sessionProgress = dialingSession ? Math.round((dialingSession.dialed / dialingSession.total) * 100) : 0;

  return (
    <PhonePageLayout
      title="AUTODIALER"
      subtitle="Organization CRM leads, recorded call permission, and live status"
      icon={<Radio size={24} style={{ color: slate(0.8) }} />}
      statusLine={
        dialingSession ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <MiniWaveform active bars={5} color={MODES.find(m => m.key === dialingSession.mode)?.color || slate} />
            <span style={{ color: slate(0.5) }}>SESSION ACTIVE</span>
          </div>
        ) : (
          <span style={{ color: slate(0.55) }}>NO ACTIVE SESSION</span>
        )
      }
    >
      {error && (
        <div style={{ marginBottom: 16, padding: '12px 18px', background: destructive(0.05), border: `1px solid ${destructive(0.2)}`, borderRadius: 8, fontSize: '0.65rem', color: destructive(0.9), display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          {error} <button onClick={() => setError('')} style={{ background: 'none', border: 'none', color: destructive(0.55), cursor: 'pointer' }}><X size={14} /></button>
        </div>
      )}

      {dialingSession && (
        <PhoneCard style={{ marginBottom: 20 }}>
          <div style={{ padding: '18px 24px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
              <div style={{
                width: 50, height: 50, borderRadius: 10,
                background: slate(0.02),
                border: `1px solid ${slate(0.25)}`,
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                animation: 'none 2s infinite' }}>
                <Radio size={22} style={{ color: slate(0.8) }} />
              </div>
              <div>
                <div style={{ fontSize: '0.45rem', color: slate(0.55), letterSpacing: '0.2em', marginBottom: 4 }}>ACTIVE SESSION</div>
                <div style={{ fontSize: '1rem', color: slate(0.9) }}>
                  {dialingSession.mode.toUpperCase()} · {dialingSession.dialed} / {dialingSession.total} INITIATED
                </div>
                <div style={{ marginTop: 8, width: 200, height: 4, background: slate(0.06), borderRadius: 2, overflow: 'hidden' }}>
                  <div style={{ height: '100%', width: `${sessionProgress}%`, background: slate(0.02), borderRadius: 2, transition: 'width 0.5s ease' }} />
                </div>
              </div>
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <PhoneBtn onClick={() => navigate('/phone/active')} color={primary}>
                <Zap size={12} /> VIEW CALLS
              </PhoneBtn>
              <PhoneBtn onClick={stopDialingSession} color={destructive}>
                <X size={12} /> STOP SESSION
              </PhoneBtn>
            </div>
          </div>
        </PhoneCard>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : 'repeat(4, 1fr)', gap: 10, marginBottom: 16 }}>
        <StatBlock label="CRM LEADS" value={queueLeads.length} />
        <StatBlock label="DIALABLE" value={queueLeads.filter((lead) => lead.dialable).length} color={primary} />
        <StatBlock label="SELECTED" value={selected.size} color={selected.size > 0 ? warning : undefined} sub={selected.size > 0 ? 'in queue' : undefined} />
        <StatBlock label="MODE" value={dialingMode.toUpperCase()} color={MODES.find(m => m.key === dialingMode)?.color} />
      </div>

      <div data-testid="autodialer-main-grid" style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '360px 1fr', gap: 20, alignItems: 'start' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <PhoneCard>
            <PhoneCardHeader>DIALING MODE</PhoneCardHeader>
            <div style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 8 }}>
              {MODES.map(m => {
                const isSel = dialingMode === m.key;
                const locked = m.key !== 'power' && !hasAdvancedDialing;
                return (
                  <button
                    key={m.key}
                    onClick={() => { if (!locked) { modeTouched.current = true; setDialingMode(m.key); } }}
                    disabled={locked}
                    title={locked ? 'Requires an active CALLL HOME plan' : undefined}
                    style={{
                      padding: '14px 16px', textAlign: 'left', borderRadius: 8, cursor: locked ? 'not-allowed' : 'pointer',
                      opacity: locked ? 0.45 : 1,
                      background: isSel ? slate(0.06) : slate(0.04),
                      border: `1px solid ${isSel ? m.color(0.35) : slate(0.08)}`,
                      transition: 'all 0.15s' }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span style={{ fontSize: '1rem' }}>{m.icon}</span>
                      <div>
                        <div style={{ fontSize: '0.6rem', color: isSel ? m.color(0.9) : slate(0.5), letterSpacing: '0.1em', marginBottom: 3 }}>{m.label}</div>
                        <div style={{ fontSize: '0.45rem', color: isSel ? m.color(0.45) : slate(0.2) }}>{m.desc}</div>
                      </div>
                    </div>
                    {isSel && (
                      <div style={{ fontSize: '0.42rem', color: m.color(0.35), marginTop: 8, lineHeight: 1.6, paddingLeft: 28 }}>
                        {m.details}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          </PhoneCard>

          <PhoneCard>
            <PhoneCardHeader>SPEED & INTENSITY</PhoneCardHeader>
            <div style={{ padding: 16, display: 'grid', gap: 12 }}>
              <label style={{ display: 'grid', gap: 5, fontSize: '0.48rem', color: slate(0.65) }}>
                SIMULTANEOUS LINES · {dialingMode === 'predictive' ? 1 : concurrency}
                <input
                  type="range"
                  min={1}
                  max={dialingMode === 'predictive' ? 1 : policy.maxConcurrency}
                  value={dialingMode === 'predictive' ? 1 : concurrency}
                  disabled={dialingMode === 'predictive'}
                  onChange={e => setConcurrency(Number(e.target.value))}
                />
              </label>
              <label style={{ display: 'grid', gap: 5, fontSize: '0.48rem', color: slate(0.65) }}>
                DELAY BETWEEN CALLS · {delayBetweenCalls}s
                <input
                  type="range"
                  min={policy.minDelaySeconds}
                  max={30}
                  step={1}
                  value={delayBetweenCalls}
                  onChange={e => setDelayBetweenCalls(Number(e.target.value))}
                />
              </label>
              <div style={{ fontSize: '0.42rem', lineHeight: 1.6, color: slate(0.5) }}>
                {dialingMode === 'predictive'
                  ? 'One live target per available agent prevents multiple answered calls competing for the same agent. '
                  : ''}
                Organization limit: {policy.maxConcurrency} simultaneous lines, {policy.minDelaySeconds}s minimum delay, {policy.maxQueueSize} numbers per queue.
                {canManagePolicy ? ' Managers and directors can update these limits.' : ''}
              </div>
              {canManagePolicy && (
                <PhoneBtn
                  size="sm"
                  onClick={async () => {
                    const r = await apiFetch(apiUrl('twilio/dialing/policy'), {
                      method: 'PUT',
                      headers: { 'Content-Type': 'application/json' },
                      credentials: 'include',
                      body: JSON.stringify({
                        maxConcurrency: concurrency,
                        minDelaySeconds: delayBetweenCalls,
                        maxQueueSize: policy.maxQueueSize,
                      }),
                    });
                    const d = await r.json().catch(() => ({}));
                    if (!r.ok) setError(d.error || 'Could not update organization dialing limits');
                    else setPolicy(d.policy);
                  }}
                >
                  SAVE ORGANIZATION LIMITS
                </PhoneBtn>
              )}
            </div>
          </PhoneCard>

          <PhoneCard>
            <PhoneCardHeader accent={selected.size > 0 ? warning(0.5) : undefined}>SESSION CONTROLS</PhoneCardHeader>
            <div style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 10 }}>
              <label style={{ display: 'grid', gap: 5, fontSize: '0.48rem', color: slate(0.65) }}>
                LOCAL NUMBER COUNTRY
                <PhoneCountrySelect value={dialCountry} onChange={setDialCountry} />
              </label>
              <div style={{ fontSize: '0.52rem', color: slate(0.55), lineHeight: 1.7, marginBottom: 4 }}>
                {selected.size === 0 ? 'Select CRM leads with recorded call permission.' : `${selected.size} lead${selected.size !== 1 ? 's' : ''} ready in queue.`}
              </div>
              {selected.size > 0 && (
                <div style={{
                  display: 'flex', alignItems: 'center', gap: 8, padding: '8px 12px',
                  background: warning(0.04), border: `1px solid ${warning(0.15)}`, borderRadius: 6 }}>
                  <div style={{ width: 6, height: 6, borderRadius: '50%', background: warning(0.7) }} />
                  <span style={{ fontSize: '0.48rem', color: warning(0.6) }}>{selected.size} CRM leads × {dialingMode} mode</span>
                </div>
              )}
              <PhoneBtn
                onClick={startDialingSession}
                disabled={selected.size === 0 || loading || !!dialingSession}
                color={primary}

                style={{ justifyContent: 'center', height: 48 }}
                size="lg"
              >
                {loading ? <Loader2 size={14} className="animate-spin" /> : <Zap size={14} />}
                {loading ? 'STARTING...' : `START SESSION (${selected.size})`}
              </PhoneBtn>
            </div>
          </PhoneCard>
        </div>

        <PhoneCard>
          <PhoneCardHeader style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span>BUILD CALL QUEUE</span>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <span style={{ color: slate(0.55), fontVariantNumeric: 'tabular-nums' }}>{selected.size} / {filtered.length}</span>
              <PhoneBtn onClick={selectAll} size="sm">
                {selected.size === filtered.length && filtered.length > 0 ? 'NONE' : 'ALL'}
              </PhoneBtn>
            </div>
          </PhoneCardHeader>

          <div style={{ padding: '8px 12px', borderBottom: `1px solid ${slate(0.06)}` }}>
            <div style={{ position: 'relative' }}>
              <Search size={12} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: slate(0.55) }} />
              <input
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="Filter CRM leads..."
                style={{ ...INPUT_STYLE, paddingLeft: 30 }}
              />
            </div>
          </div>

          {filtered.length === 0 ? (
            <EmptyState message={queueLeads.length ? "NO MATCHING CRM LEADS" : "NO CRM LEADS IN THIS ORGANIZATION"} icon={<Users size={28} />} />
          ) : (
            <div style={{ maxHeight: 500, overflowY: 'auto' }}>
              {filtered.map((c) => {
                const isSel = selected.has(c.id);
                return (
                  <div
                    key={c.id}
                    data-testid={`queue-lead-${c.id}`}
                    onClick={() => c.dialable && toggleSelect(c.id)}
                    aria-disabled={!c.dialable}
                    role="checkbox"
                    aria-checked={isSel}
                    tabIndex={c.dialable ? 0 : -1}
                    onKeyDown={(event) => {
                      if (c.dialable && (event.key === 'Enter' || event.key === ' ')) {
                        event.preventDefault();
                        toggleSelect(c.id);
                      }
                    }}
                    style={{
                      padding: '10px 16px', display: 'flex', alignItems: 'center', gap: 12,
                      borderBottom: `1px solid ${slate(0.04)}`,
                      background: isSel ? slate(0.04) : 'transparent',
                      cursor: c.dialable ? 'pointer' : 'not-allowed',
                      opacity: c.dialable ? 1 : 0.58,
                      transition: 'background 0.1s' }}
                  >
                    <div style={{ color: isSel ? slate(0.8) : slate(0.15), flexShrink: 0 }} aria-hidden="true">
                      {isSel ? <CheckSquare size={14} /> : <Square size={14} />}
                    </div>
                    {isSel && (
                      <div style={{
                        width: 20, height: 20, borderRadius: 4, flexShrink: 0,
                        background: MODES.find(m => m.key === dialingMode)?.color(0.1) ?? slate(0.1),
                        border: `1px solid ${MODES.find(m => m.key === dialingMode)?.color(0.25) ?? slate(0.25)}`,
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        fontSize: '0.5rem', color: MODES.find(m => m.key === dialingMode)?.color(0.7) ?? slate(0.7) }}>
                        #{Array.from(selected).sort().indexOf(c.id) + 1}
                      </div>
                    )}
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: '0.65rem', color: slate(isSel ? 0.9 : 0.7) }}>{c.name}</div>
                      <div style={{ fontSize: '0.45rem', color: slate(0.55), marginTop: 1 }}>
                        {formatPhone(c.phone)}{c.company ? ` · ${c.company}` : ''}
                      </div>
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 5, fontSize: '0.4rem' }}>
                        <span style={{ color: primary(0.75), border: `1px solid ${primary(0.2)}`, borderRadius: 999, padding: '2px 6px' }}>
                          LEAD · {c.leadStatus.replace('_', ' ').toUpperCase()}
                        </span>
                        <span style={{ color: c.dialable ? primary(0.75) : warning(0.75) }}>
                          {c.dialable ? 'CALL PERMISSION RECORDED' : c.unavailableReason}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </PhoneCard>
      </div>
    </PhonePageLayout>
  );
}

/**
 * CLASSIFIEDS: find work, hire, get paid. Phone first, pictures before words.
 * Money rules live on the server (api-server/src/routes/classifieds.ts); this page only shows them.
 */
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useUpload } from "@workspace/object-storage-web";
import { useAuth } from "@/hooks/use-auth";
import { apiFetch } from "@/lib/api-client";
import { faceOf, fiat, KINDS, kindOf, pay, ROBOT, starText } from "./art";
import "./classifieds.css";

type Tab = "work" | "hire" | "mine";
type Ad = {
  id: number; title: string; description: string; category: string; kind: string; payFiat: number; pabloCorp: boolean;
  boss: string; bossStars: number | null; teamOnly: boolean; mine: boolean; applied: boolean;
};
type Job = {
  id: number; title: string; description: string; category: string; kind: string; payFiat: number; status: string; escrowFiat: number;
  posterName: string; posterOrgName: string | null; pabloCorp: boolean; claimerUserId: string | null; claimerName: string | null;
  deliveryNote: string; deliveryUrl: string | null; deliveryFile: string | null; deliveryFileName: string | null; deliveryHours: number;
  redoNote: string; paidFiat: number; posterRated: number; claimerRated: number; people?: number; owner?: boolean;
};
type Mine = {
  hiring: Job[]; working: Job[]; help: Job[]; admin: boolean; spendable: number; orgs: { id: number; name: string }[];
  asked: { id: number; title: string; category: string; kind: string; askFiat: number }[];
};
type Person = {
  userId: string; applicationId?: number; name: string; note?: string; askFiat?: number; onTeam?: boolean; stars: number | null; jobsDone: number;
};
type People = { applicants: Person[]; team: Person[]; pabloPrime: "ready" | "upgrade" | "no" };
type Act = (path: string, body?: object, done?: string) => Promise<boolean>;

const LIVE = ["open", "claimed", "delivered", "disputed"];
const TABS: [Tab, string][] = [["work", "FIND WORK"], ["hire", "HIRE"], ["mine", "MY JOBS"]];
const tabFromUrl = (): Tab => {
  const tab = new URLSearchParams(window.location.search).get("tab");
  return tab === "hire" || tab === "mine" ? tab : "work";
};

async function read<T>(path: string): Promise<T> {
  const res = await apiFetch(path, { credentials: "include" });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error || "That did not load. Try again.");
  return body as T;
}

const Art = ({ category, face }: { category?: string; face?: string }) => {
  const kind = kindOf(category ?? "");
  return face
    ? <pre aria-hidden style={{ color: face === ROBOT ? "#ff3ea5" : "#00f0d8" }}>{face}</pre>
    : <pre aria-hidden style={{ color: kind.color }}>{kind.art}</pre>;
};

function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    box.current?.focus();
    const key = (event: KeyboardEvent) => { if (event.key === "Escape") close.current(); };
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", key);
    return () => { window.removeEventListener("keydown", key); document.body.style.overflow = overflow; before?.focus?.(); };
  }, []);
  return createPortal(
    <div className="cl cl-over"><div className="cl-sheet" onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <div ref={box} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1}>
        <button type="button" className="cl-x" aria-label="Close" onClick={onClose}>X</button>
        {children}
      </div>
    </div></div>,
    document.body,
  );
}

function Empty({ art, line, children }: { art: string; line: string; children?: ReactNode }) {
  return <div className="cl-empty"><pre aria-hidden>{art}</pre><h3>{line}</h3>{children}</div>;
}

export default function Classifieds() {
  const { isAuthenticated, isLoading: authLoading, login } = useAuth();
  const [tab, setTab] = useState<Tab>(tabFromUrl);
  const [ads, setAds] = useState<Ad[] | null>(null);
  const [mine, setMine] = useState<Mine | null>(null);
  const [failed, setFailed] = useState("");
  const [filter, setFilter] = useState("");
  const [open, setOpen] = useState<Ad | null>(null);
  const [posting, setPosting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<{ text: string; bad?: boolean } | null>(null);

  const load = useCallback(async () => {
    try {
      const [board, my] = await Promise.all([
        read<{ ads: Ad[] }>("/api/classifieds"),
        isAuthenticated ? read<Mine>("/api/classifieds/mine") : Promise.resolve(null),
      ]);
      setAds(board.ads); setMine(my); setFailed("");
    } catch (error) {
      setFailed(error instanceof Error ? error.message : "That did not load. Try again.");
    }
  }, [isAuthenticated]);

  useEffect(() => { if (!authLoading) void load(); }, [authLoading, load]);
  // PABLO PRIME finishes in the background, so look again while it works.
  const pabloWorking = !!mine?.hiring.some((job) => job.status === "claimed" && job.claimerUserId === "pablo-prime");
  useEffect(() => {
    if (!pabloWorking) return;
    const timer = window.setInterval(() => void load(), 5000);
    return () => window.clearInterval(timer);
  }, [pabloWorking, load]);
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 4500);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const go = (next: Tab) => {
    setTab(next);
    const url = new URL(window.location.href);
    if (next === "work") url.searchParams.delete("tab"); else url.searchParams.set("tab", next);
    window.history.replaceState(window.history.state, "", url);
  };
  const signIn = (to: Tab = tab) => login(`/classifieds${to === "work" ? "" : `?tab=${to}`}`);

  const act: Act = async (path, body = {}, done) => {
    if (busy) return false;
    setBusy(true);
    try {
      const res = await apiFetch(path, {
        method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
      });
      const reply = await res.json().catch(() => ({}));
      if (!res.ok) { setToast({ text: reply.error || "That did not work. Try again.", bad: true }); await load(); return false; }
      if (done) setToast({ text: done.replace("{name}", String(reply.name ?? "").toUpperCase()) });
      await load();
      return true;
    } catch {
      setToast({ text: "No connection. Try again.", bad: true });
      return false;
    } finally { setBusy(false); }
  };

  const hireDots = mine ? mine.hiring.filter((job) => job.status === "delivered" || (job.status === "open" && job.people)).length : 0;
  const workDots = mine ? mine.working.filter((job) => job.status === "claimed").length : 0;
  const kindsHere = KINDS.filter((kind) => ads?.some((ad) => ad.category === kind.id));
  const shown = ads?.filter((ad) => !filter || ad.category === filter) ?? [];

  return (
    <main className="cl" data-testid="classifieds">
      <div className="cl-page">
        <h1>Classifieds</h1>
        <div className="cl-tabs" role="tablist">
          {TABS.map(([id, label]) => {
            const dots = id === "hire" ? hireDots : id === "mine" ? workDots : 0;
            return (
              <button key={id} type="button" role="tab" aria-selected={tab === id} data-testid={`tab-${id}`} onClick={() => go(id)}>
                {label}{dots > 0 && <span className="cl-dot">{dots}</span>}
              </button>
            );
          })}
        </div>

        {failed ? (
          <Empty art={"  .--.\n (x  x)\n  |__|"} line={failed}><button type="button" className="big" onClick={() => void load()}>TRY AGAIN</button></Empty>
        ) : !ads ? (
          <p className="cl-dim" role="status">OPENING THE PAPER...</p>
        ) : tab === "work" ? (
          <>
            {kindsHere.length > 1 && (
              <div className="cl-kinds">
                <button type="button" aria-pressed={!filter} onClick={() => setFilter("")}>ALL</button>
                {kindsHere.map((kind) => (
                  <button key={kind.id} type="button" aria-pressed={filter === kind.id} onClick={() => setFilter(filter === kind.id ? "" : kind.id)}>{kind.label}</button>
                ))}
              </div>
            )}
            {shown.length === 0 ? (
              <Empty art={" _________\n|  EMPTY  |\n|  PAGE   |\n|_________|"} line="No ads yet. Be the first.">
                <button type="button" className="big" onClick={() => { if (isAuthenticated) { go("hire"); setPosting(true); } else signIn("hire"); }}>POST A JOB</button>
              </Empty>
            ) : (
              <div className="cl-ads">
                {shown.map((ad) => (
                  <button key={ad.id} type="button" className={`cl-ad${ad.pabloCorp ? " corp" : ""}`} data-testid={`ad-${ad.id}`} onClick={() => setOpen(ad)}>
                    <Art category={ad.category} />
                    <div>
                      <h3>{ad.title}</h3>
                      <p className="cl-pay">{pay(ad)}</p>
                      <p className="cl-dim">{ad.boss} {!ad.pabloCorp && starText(ad.bossStars)}</p>
                      {(ad.applied || ad.mine || ad.teamOnly) && <p className="cl-tag">{ad.applied ? "YOU ASKED" : ad.mine ? "YOUR AD" : "YOUR TEAM FIRST"}</p>}
                    </div>
                  </button>
                ))}
              </div>
            )}
          </>
        ) : !isAuthenticated || !mine ? (
          <Empty art={"  .--.\n  |  |\n .----.\n | () |\n '----'"} line={tab === "hire" ? "Log in to hire" : "Log in to see your jobs"}>
            <button type="button" className="big" onClick={() => signIn()}>LOG IN</button>
          </Empty>
        ) : tab === "hire" ? (
          <HireTab mine={mine} act={act} busy={busy} onPost={() => setPosting(true)} />
        ) : (
          <MineTab mine={mine} act={act} busy={busy} onFind={() => go("work")} onError={(text) => setToast({ text, bad: true })} />
        )}
      </div>

      {open && <AdSheet ad={open} busy={busy} signedIn={isAuthenticated} onLogin={() => signIn("work")} onClose={() => setOpen(null)} act={act} onHire={() => { setOpen(null); go("hire"); }} />}
      {posting && mine && <PostSheet mine={mine} busy={busy} act={act} onClose={() => setPosting(false)} />}
      {toast && createPortal(<div className="cl cl-over"><div className={`cl-toast${toast.bad ? " bad" : ""}`} role={toast.bad ? "alert" : "status"}>{toast.text}</div></div>, document.body)}
    </main>
  );
}

function AdSheet({ ad, act, busy, signedIn, onLogin, onClose, onHire }: {
  ad: Ad; act: Act; busy: boolean; signedIn: boolean; onLogin: () => void; onClose: () => void; onHire: () => void;
}) {
  const [note, setNote] = useState("");
  const [ask, setAsk] = useState(String(ad.payFiat));
  const [agree, setAgree] = useState(false);
  return (
    <Sheet title={ad.title} onClose={onClose}>
      <Art category={ad.category} />
      <h2 style={{ marginTop: 12 }}>{ad.title}</h2>
      <p className="cl-pay">{pay(ad)}</p>
      <p className="cl-dim">{ad.boss} {!ad.pabloCorp && starText(ad.bossStars)}</p>
      {ad.description && <div className="cl-work">{ad.description}</div>}
      {ad.mine ? <button type="button" className="big" onClick={onHire}>SEE WHO WANTS IT</button>
        : !signedIn ? <button type="button" className="big" onClick={onLogin}>LOG IN TO GET THIS JOB</button>
          : ad.applied ? (
            <>
              <p className="cl-note">You asked for this job. The boss is picking.</p>
              <button type="button" className="big alt" disabled={busy} onClick={async () => { if (await act(`/api/classifieds/${ad.id}/withdraw`, {}, "Done. Your name is off the list.")) onClose(); }}>TAKE MY NAME OFF</button>
            </>
          ) : (
            <>
              <label><p className="cl-label">YOUR PRICE{ad.kind === "steady" ? " AN HOUR" : ""}</p>
                <input inputMode="numeric" value={ask} onChange={(e) => setAsk(e.target.value.replace(/\D/g, "").slice(0, 9))} /></label>
              <label><p className="cl-label">WHY YOU? (YOU CAN SKIP THIS)</p>
                <textarea value={note} maxLength={1000} onChange={(e) => setNote(e.target.value)} /></label>
              {ad.pabloCorp && (
                <label className="cl-check"><input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
                  <span>If I get paid, Picasso can use and sell my work in salaryman and its games.</span></label>
              )}
              <button type="button" className="big" data-testid="button-apply" disabled={busy || !Number(ask) || (ad.pabloCorp && !agree)}
                onClick={async () => { if (await act(`/api/classifieds/${ad.id}/apply`, { note, askFiat: Number(ask), agree }, "You're on the list. The boss will pick.")) onClose(); }}>
                I WANT THIS JOB
              </button>
            </>
          )}
    </Sheet>
  );
}

const FLOOR_JOB = {
  title: "Build a floor for the tower", category: "Construction", pay: "100000",
  description: "Design one whole floor of Shadow Tower with 10 objects nobody has seen before. Hand in your files or a link.",
};

function PostSheet({ mine, act, busy, onClose }: { mine: Mine; act: Act; busy: boolean; onClose: () => void }) {
  const [category, setCategory] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [steady, setSteady] = useState(false);
  const [amount, setAmount] = useState("");
  const [hours, setHours] = useState(10);
  const [orgId, setOrgId] = useState(mine.orgs[0]?.id ?? 0);
  const [teamFirst, setTeamFirst] = useState(true);
  const [corp, setCorp] = useState(false);
  const locked = (Number(amount) || 0) * (steady ? hours : 1);
  const short = locked > mine.spendable;
  return (
    <Sheet title="Post a job" onClose={onClose}>
      <h2>Post a job</h2>
      {mine.admin && (
        <label className="cl-check"><input type="checkbox" checked={corp} onChange={(e) => {
          setCorp(e.target.checked);
          if (e.target.checked && !title) { setTitle(FLOOR_JOB.title); setCategory(FLOOR_JOB.category); setAmount(FLOOR_JOB.pay); setDescription(FLOOR_JOB.description); setSteady(false); }
        }} /><span>POST AS PABLO CORP</span></label>
      )}
      <p className="cl-label">WHAT KIND?</p>
      <div className="cl-pick">
        {KINDS.map((kind) => (
          <button key={kind.id} type="button" aria-pressed={category === kind.id} data-testid={`kind-${kind.id}`} onClick={() => setCategory(kind.id)}><Art category={kind.id} />{kind.label}</button>
        ))}
      </div>
      <label><p className="cl-label">WHAT IS THE JOB?</p>
        <input value={title} maxLength={120} placeholder="Call 50 shop owners" onChange={(e) => setTitle(e.target.value)} data-testid="input-title" /></label>
      <label><p className="cl-label">ANYTHING ELSE THEY SHOULD KNOW?</p>
        <textarea value={description} maxLength={4000} onChange={(e) => setDescription(e.target.value)} /></label>
      <p className="cl-label">HOW LONG?</p>
      <div className="cl-two">
        <button type="button" aria-pressed={!steady} onClick={() => setSteady(false)}>ONE TIME</button>
        <button type="button" aria-pressed={steady} onClick={() => setSteady(true)}>STEADY JOB</button>
      </div>
      <label><p className="cl-label">{steady ? "PAY FOR ONE HOUR" : "PAY"}</p>
        <input inputMode="numeric" value={amount} placeholder="0" onChange={(e) => setAmount(e.target.value.replace(/\D/g, "").slice(0, 9))} data-testid="input-pay" /></label>
      <div className="cl-chips">
        {(steady ? [100, 200, 500] : [1000, 5000, 20000]).map((n) => <button key={n} type="button" onClick={() => setAmount(String(n))}>{fiat(n)}</button>)}
      </div>
      {steady && (
        <>
          <p className="cl-label">HOURS TO LOCK FIRST</p>
          <div className="cl-chips">{[5, 10, 20, 40].map((n) => <button key={n} type="button" aria-pressed={hours === n} onClick={() => setHours(n)}>{n}</button>)}</div>
        </>
      )}
      {!corp && mine.orgs.length > 0 && (
        <>
          <p className="cl-label">WHO IS HIRING?</p>
          <select aria-label="Who is hiring" value={orgId} onChange={(e) => setOrgId(Number(e.target.value))}>
            {mine.orgs.map((org) => <option key={org.id} value={org.id}>{org.name}</option>)}
            <option value={0}>Just me</option>
          </select>
          {orgId > 0 && (
            <label className="cl-check"><input type="checkbox" checked={teamFirst} onChange={(e) => setTeamFirst(e.target.checked)} />
              <span>My team sees it first. Everyone else tomorrow.</span></label>
          )}
        </>
      )}
      <p className="cl-note">{locked > 0
        ? short ? `You need ${fiat(locked)}. You have ${fiat(mine.spendable)}.` : `${fiat(locked)} gets locked safe until you say the work is good.`
        : `You have ${fiat(mine.spendable)}.`}</p>
      <button type="button" className="big" data-testid="button-post" disabled={busy || title.trim().length < 3 || !category || locked <= 0 || short}
        onClick={async () => {
          if (await act("/api/classifieds", {
            title, category, description, kind: steady ? "steady" : "gig", payFiat: Number(amount), hours,
            orgId: corp ? null : orgId || null, teamFirst, pabloCorp: corp,
          }, "Your ad is up. The pay is locked safe.")) onClose();
        }}>POST IT</button>
    </Sheet>
  );
}

const hireLine = (job: Job) => {
  const who = (job.claimerName ?? "").toUpperCase();
  if (job.status === "open") return job.people ? `${job.people} WANT IT. PICK ONE.` : "WAITING FOR PEOPLE";
  if (job.status === "claimed") return job.redoNote ? `${who} IS FIXING IT` : `${who} IS WORKING`;
  if (job.status === "delivered") return `${who} IS DONE. TAKE A LOOK.`;
  if (job.status === "disputed") return job.escrowFiat > 0 ? "PAY ON HOLD. WE ARE LOOKING." : "CLOSED";
  return job.posterRated || job.claimerUserId === "pablo-prime" ? "FINISHED" : "FINISHED. GIVE STARS.";
};

function HireTab({ mine, act, busy, onPost }: { mine: Mine; act: Act; busy: boolean; onPost: () => void }) {
  const [openId, setOpenId] = useState<number | null>(null);
  const job = mine.hiring.find((row) => row.id === openId);
  const live = mine.hiring.filter((row) => LIVE.includes(row.status));
  const done = mine.hiring.filter((row) => row.status === "complete");
  const list = (rows: Job[]) => rows.map((row) => (
    <button key={row.id} type="button" className={`cl-row${row.status === "delivered" || (row.status === "open" && row.people) ? " best" : ""}`} data-testid={`hire-${row.id}`} onClick={() => setOpenId(row.id)}>
      <Art category={row.category} /><div><h3 style={{ margin: 0 }}>{row.title}</h3><p className="cl-pay">{pay(row)}</p><p className="cl-tag">{hireLine(row)}</p></div>
    </button>
  ));
  return (
    <>
      <button type="button" className="big" style={{ marginTop: 0 }} data-testid="button-new-ad" onClick={onPost}>POST A JOB</button>
      {mine.help.length > 0 && (
        <>
          <p className="cl-label">NEEDS YOU TO SETTLE</p>
          {mine.help.map((row) => (
            <div key={row.id} className="cl-row" style={{ flexWrap: "wrap", borderColor: "#ff3ea5" }}>
              <div style={{ flexBasis: "100%" }}><h3 style={{ margin: 0 }}>{row.title}</h3><p className="cl-dim">{row.posterName} hired {row.claimerName}. {fiat(row.escrowFiat)} on hold.</p>
                <Delivery job={row} />{row.redoNote && <p className="cl-note">Boss asked: {row.redoNote}</p>}</div>
              <button type="button" className="go" disabled={busy} onClick={() => void act(`/api/classifieds/${row.id}/settle`, { to: "worker" }, "Settled. The worker was paid.")}>PAY WORKER</button>
              <button type="button" disabled={busy} style={{ padding: "0 14px" }} onClick={() => void act(`/api/classifieds/${row.id}/settle`, { to: "boss" }, "Settled. The pay went back.")}>GIVE IT BACK</button>
            </div>
          ))}
        </>
      )}
      {live.length > 0 && <><p className="cl-label">YOUR ADS</p>{list(live)}</>}
      {done.length > 0 && <><p className="cl-label">FINISHED</p>{list(done)}</>}
      {job && (
        <Sheet title={job.title} onClose={() => setOpenId(null)}>
          <h2>{job.title}</h2>
          <p className="cl-pay">{pay(job)} {job.escrowFiat > 0 && <span className="cl-tag">{fiat(job.escrowFiat)} LOCKED SAFE</span>}</p>
          {job.status === "open" ? <PeopleList job={job} act={act} busy={busy} /> : <BossView job={job} act={act} busy={busy} onClose={() => setOpenId(null)} />}
        </Sheet>
      )}
    </>
  );
}

function PeopleList({ job, act, busy }: { job: Job; act: Act; busy: boolean }) {
  const [people, setPeople] = useState<People | null>(null);
  const [error, setError] = useState("");
  const load = useCallback(() => {
    setError("");
    read<People>(`/api/classifieds/${job.id}/people`).then(setPeople).catch((e: Error) => setError(e.message));
  }, [job.id]);
  useEffect(load, [load, job.people]);
  if (error) return <><p className="cl-note">{error}</p><button type="button" className="big" onClick={load}>TRY AGAIN</button></>;
  if (!people) return <p className="cl-dim" role="status">LOOKING...</p>;
  const give = (body: object) => void act(`/api/classifieds/${job.id}/give`, body, "{name} got the job.");
  const row = (person: Person, best = false) => (
    <div key={person.userId} className={`cl-row${best ? " best" : ""}`}>
      <Art face={faceOf(person.userId)} />
      <div>
        <strong>{person.name.toUpperCase()}</strong>
        <p className="cl-dim">{starText(person.stars)} {person.jobsDone > 0 && `${person.jobsDone} ${person.jobsDone === 1 ? "JOB" : "JOBS"}`} {person.onTeam && "YOUR TEAM"}</p>
        {person.askFiat != null && person.askFiat !== job.payFiat && <p className="cl-tag">WANTS {fiat(person.askFiat)}</p>}
        {person.note && <p className="cl-dim">{person.note}</p>}
      </div>
      <button type="button" className={best ? "go" : ""} style={{ padding: "0 12px" }} disabled={busy} onClick={() => give(person.applicationId ? { applicationId: person.applicationId } : { userId: person.userId })}>GIVE JOB</button>
    </div>
  );
  const [best, ...rest] = people.applicants;
  return (
    <>
      {best ? <><p className="cl-label">PABLO'S BEST MATCH</p>{row(best, true)}</> : <p className="cl-note">Nobody asked yet. We will tell you when they do.</p>}
      {rest.length > 0 && <><p className="cl-label">ALSO WANT IT</p>{rest.map((person) => row(person))}</>}
      {people.team.length > 0 && <><p className="cl-label">YOUR TEAM</p>{people.team.map((person) => row(person))}</>}
      {people.pabloPrime !== "no" && (
        <div className="cl-row" style={{ borderColor: "#ff3ea5", marginTop: 22 }}>
          <Art face={ROBOT} /><div><strong>PABLO PRIME</strong><p className="cl-dim">Does it now. Your pay comes back.</p></div>
          {people.pabloPrime === "ready"
            ? <button type="button" style={{ padding: "0 12px" }} disabled={busy} data-testid="give-pablo" onClick={() => give({ pabloPrime: true })}>GIVE JOB</button>
            : <button type="button" style={{ padding: "0 12px" }} onClick={() => window.location.assign("/upgrade")}>GET IT</button>}
        </div>
      )}
      {best && <button type="button" className="big" data-testid="button-pablo-pick" disabled={busy} onClick={() => give({ best: true })}>LET PABLO PICK</button>}
      <button type="button" className="big alt" disabled={busy} onClick={() => void act(`/api/classifieds/${job.id}/cancel`, {}, "Ad down. Your pay is back.")}>TAKE THE AD DOWN</button>
    </>
  );
}

function Delivery({ job }: { job: Job }) {
  if (!job.deliveryNote && !job.deliveryUrl && !job.deliveryFile) return null;
  return (
    <div className="cl-work">
      {job.deliveryHours > 0 && <p className="cl-tag">{job.deliveryHours} HOURS: {fiat(job.deliveryHours * job.payFiat)}</p>}
      {job.deliveryNote}
      {job.deliveryUrl && <p><a href={job.deliveryUrl} target="_blank" rel="noopener noreferrer nofollow">{job.deliveryUrl}</a></p>}
      {job.deliveryFile && <p><a href={`/api/storage${job.deliveryFile}`} target="_blank" rel="noopener noreferrer">OPEN {job.deliveryFileName}</a></p>}
    </div>
  );
}

function Stars({ job, act, busy }: { job: Job; act: Act; busy: boolean }) {
  return (
    <div className="cl-stars" aria-label="Give stars">
      {[1, 2, 3, 4, 5].map((stars) => (
        <button key={stars} type="button" disabled={busy} aria-label={`${stars} ${stars === 1 ? "star" : "stars"}`} onClick={() => void act(`/api/services/${job.id}/rate`, { stars }, "Thanks. Stars given.")}>★</button>
      ))}
    </div>
  );
}

function BossView({ job, act, busy, onClose }: { job: Job; act: Act; busy: boolean; onClose: () => void }) {
  const [redo, setRedo] = useState<string | null>(null);
  const pablo = job.claimerUserId === "pablo-prime";
  const path = `/api/classifieds/${job.id}`;
  const due = job.kind === "steady" ? job.deliveryHours * job.payFiat : job.escrowFiat;
  return (
    <>
      <div className="cl-row"><Art face={pablo ? ROBOT : faceOf(job.claimerUserId ?? "")} /><div><strong>{job.claimerName?.toUpperCase()}</strong><p className="cl-tag">{hireLine(job)}</p></div></div>
      {job.status !== "claimed" && <Delivery job={job} />}
      {job.status === "delivered" && (redo === null ? (
        <>
          <button type="button" className="big" data-testid="button-pay" disabled={busy} onClick={() => void act(`${path}/pay`, {}, pablo ? "Done. Your pay is back." : `Paid ${fiat(due)}.`)}>{pablo ? "LOOKS GOOD" : `LOOKS GOOD. PAY ${fiat(due)}`}</button>
          <div className="cl-more">
            <button type="button" onClick={() => setRedo("")}>FIX SOMETHING</button>
            {!pablo && <button type="button" disabled={busy} onClick={() => void act(`${path}/help`, {}, "Pay is on hold. Someone will look.")}>GET HELP</button>}
          </div>
          {!pablo && <p className="cl-dim" style={{ marginTop: 10 }}>If you do nothing for 3 days, it pays by itself.</p>}
        </>
      ) : (
        <>
          <label><p className="cl-label">WHAT SHOULD THEY FIX?</p><textarea value={redo} maxLength={1000} onChange={(e) => setRedo(e.target.value)} /></label>
          <button type="button" className="big" disabled={busy || redo.trim().length < 3} onClick={async () => { if (await act(`${path}/redo`, { note: redo }, "Sent back.")) setRedo(null); }}>SEND IT BACK</button>
          <button type="button" className="big alt" onClick={() => setRedo(null)}>NEVER MIND</button>
        </>
      ))}
      {job.status === "claimed" && (
        <div className="cl-more">
          {job.kind === "steady" && job.owner && <button type="button" disabled={busy} onClick={() => void act(`${path}/add-hours`, { hours: 10 }, "10 more hours locked.")}>LOCK 10 MORE HOURS</button>}
          <button type="button" disabled={busy} onClick={async () => { if (await act(`${path}/cancel`, {}, "Job ended. Your locked pay is back.")) onClose(); }}>{job.kind === "steady" ? "END THE JOB" : "TAKE IT BACK"}</button>
          {!pablo && <button type="button" disabled={busy} onClick={() => void act(`${path}/help`, {}, "Pay is on hold. Someone will look.")}>GET HELP</button>}
        </div>
      )}
      {job.status === "complete" && !pablo && !job.posterRated && job.owner && <><p className="cl-label">HOW DID THEY DO?</p><Stars job={job} act={act} busy={busy} /></>}
    </>
  );
}

function MineTab({ mine, act, busy, onFind, onError }: { mine: Mine; act: Act; busy: boolean; onFind: () => void; onError: (text: string) => void }) {
  const live = mine.working.filter((job) => LIVE.includes(job.status));
  const done = mine.working.filter((job) => job.status === "complete");
  if (!live.length && !done.length && !mine.asked.length) {
    return <Empty art={"  _____\n |     |\n_|_____|_\n  ( o )"} line="No jobs yet"><button type="button" className="big" onClick={onFind}>FIND WORK</button></Empty>;
  }
  return (
    <>
      {live.map((job) => <WorkCard key={job.id} job={job} act={act} busy={busy} onError={onError} />)}
      {mine.asked.length > 0 && <p className="cl-label">YOU ASKED FOR</p>}
      {mine.asked.map((job) => (
        <div key={job.id} className="cl-row"><Art category={job.category} /><div><h3 style={{ margin: 0 }}>{job.title}</h3><p className="cl-dim">{pay({ ...job, payFiat: job.askFiat })}. THE BOSS IS PICKING.</p></div></div>
      ))}
      {done.length > 0 && <p className="cl-label">FINISHED</p>}
      {done.map((job) => (
        <div key={job.id} className="cl-row" style={{ flexWrap: "wrap" }}><Art category={job.category} /><div><h3 style={{ margin: 0 }}>{job.title}</h3><p className="cl-pay">+{fiat(job.paidFiat)}</p></div>
          {!job.claimerRated && <div style={{ flexBasis: "100%" }}><p className="cl-dim">HOW WAS THE BOSS?</p><Stars job={job} act={act} busy={busy} /></div>}
        </div>
      ))}
    </>
  );
}

function WorkCard({ job, act, busy, onError }: { job: Job; act: Act; busy: boolean; onError: (text: string) => void }) {
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const [url, setUrl] = useState("");
  const most = Math.floor(job.escrowFiat / Math.max(1, job.payFiat));
  const [hours, setHours] = useState(1);
  const [file, setFile] = useState<{ path: string; name: string } | null>(null);
  const { uploadFile, isUploading } = useUpload({ basePath: "/api/storage", onError: () => onError("The file did not go up. Try again, or use a link.") });
  const path = `/api/classifieds/${job.id}`;
  const step = job.status === "claimed" ? 2 : 3;
  return (
    <section className="cl-row" style={{ display: "block" }} data-testid={`work-${job.id}`}>
      <div style={{ display: "flex", gap: 14, alignItems: "center" }}><Art category={job.category} /><div><h2>{job.title}</h2><p className="cl-pay">{pay(job)}</p><p className="cl-dim">{job.pabloCorp ? "PABLO CORP" : job.posterOrgName || job.posterName}</p></div></div>
      <div className="cl-steps" aria-hidden>{["GOT IT", "WORKING", "HANDED IN", "PAID"].map((label, i) => <span key={label} className={i < step ? "on" : ""}>{label}</span>)}</div>
      {job.description && <p className="cl-dim">{job.description}</p>}
      {job.redoNote && <p className="cl-note">FIX THIS: {job.redoNote}</p>}
      {job.status === "delivered" && <p className="cl-note">The boss is looking. If they do nothing for 3 days, you get paid by itself.</p>}
      {job.status === "disputed" && <p className="cl-note">{job.escrowFiat > 0 ? "The pay is on hold. Someone at salaryman is looking." : "This job is closed."}</p>}
      {job.kind === "steady" && job.status === "claimed" && <p className="cl-tag" style={{ marginTop: 8 }}>{most > 0 ? `${most} HOURS OF PAY LOCKED FOR YOU` : "ASK THE BOSS TO LOCK MORE PAY"}</p>}
      {job.status === "claimed" && !open && <button type="button" className="big" data-testid="button-hand-in" disabled={job.kind === "steady" && most < 1} onClick={() => setOpen(true)}>HAND IT IN</button>}
      {job.status === "claimed" && open && (
        <>
          {job.kind === "steady" && <label><p className="cl-label">HOW MANY HOURS?</p>
            <input type="number" min={1} max={most} value={hours} onChange={(e) => setHours(Math.max(1, Math.min(most, Math.floor(Number(e.target.value)) || 1)))} /></label>}
          <p className="cl-label">ADD A FILE</p>
          <input type="file" aria-label="Add a file" disabled={isUploading} onChange={async (e) => {
            const picked = e.target.files?.[0];
            if (!picked) return;
            const up = await uploadFile(picked);
            setFile(up ? { path: up.objectPath, name: picked.name } : null);
          }} />
          {isUploading && <p className="cl-dim" role="status">SENDING THE FILE...</p>}
          <label><p className="cl-label">OR A LINK</p><input inputMode="url" value={url} onChange={(e) => setUrl(e.target.value)} /></label>
          <label><p className="cl-label">SAY SOMETHING</p><textarea value={note} maxLength={4000} onChange={(e) => setNote(e.target.value)} data-testid="input-work" /></label>
          <button type="button" className="big" data-testid="button-send-work" disabled={busy || isUploading || !(note.trim() || url.trim() || file)}
            onClick={async () => { if (await act(`${path}/hand-in`, { note, url, file: file?.path, fileName: file?.name, hours }, "Handed in. The boss will look.")) setOpen(false); }}>SEND IT</button>
        </>
      )}
      {(job.status === "claimed" || job.status === "delivered") && (
        <div className="cl-more">
          {job.status === "claimed" && <button type="button" disabled={busy} onClick={() => void act(`${path}/give-back`, {}, "Job given back.")}>GIVE IT BACK</button>}
          <button type="button" disabled={busy} onClick={() => void act(`${path}/help`, {}, "Pay is on hold. Someone will look.")}>GET HELP</button>
        </div>
      )}
    </section>
  );
}

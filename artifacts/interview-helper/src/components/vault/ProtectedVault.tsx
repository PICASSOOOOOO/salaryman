import { useCallback, useEffect, useState } from "react";
import { apiFetch } from "@/lib/api-client";

type RecordType = "credential" | "browser_session" | "scraped_data";

interface ProtectedRecord {
  id: string;
  recordType: RecordType;
  label: string;
  siteOrigin?: string;
  title?: string;
  sourceUrl?: string;
  capturedAt?: string;
  author?: string;
  sharedOrgId: number | null;
  createdAt: string;
  updatedAt: string;
}

interface ProtectedRecordDetail extends ProtectedRecord {
  username?: string;
  password?: string;
  content?: string;
  description?: string;
  sessionState?: unknown;
}

interface Organization {
  id: number;
  name: string;
}

interface AccessEvent {
  id: number;
  actorUserId: string;
  recordId: string | null;
  recordType: string;
  action: string;
  orgId: number | null;
  createdAt: string;
}

const buttonStyle: React.CSSProperties = {
  minHeight: 38,
  border: "1px solid #aaa49a",
  background: "#fffdf8",
  color: "#171615",
  padding: "8px 12px",
  font: "inherit",
  fontSize: 11,
  letterSpacing: ".07em",
  cursor: "pointer",
};

const inputStyle: React.CSSProperties = {
  boxSizing: "border-box",
  width: "100%",
  minHeight: 40,
  border: "1px solid #c9c2b6",
  background: "#fffdf8",
  color: "#171615",
  padding: "9px 10px",
  font: "inherit",
  fontSize: 13,
};

const cardStyle: React.CSSProperties = {
  border: "1px solid #d6d0c5",
  background: "#fffdf8",
  padding: 14,
  minWidth: 0,
};

async function readJson<T>(path: string): Promise<T> {
  const response = await apiFetch(path, { cache: "no-store" });
  if (!response.ok) throw new Error("request_failed");
  return response.json() as Promise<T>;
}

export default function ProtectedVault() {
  const [records, setRecords] = useState<ProtectedRecord[]>([]);
  const [sharedRecords, setSharedRecords] = useState<ProtectedRecord[]>([]);
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [events, setEvents] = useState<AccessEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [view, setView] = useState<"mine" | "shared" | "history">("mine");
  const [recordType, setRecordType] = useState<RecordType>("credential");
  const [label, setLabel] = useState("");
  const [siteOrigin, setSiteOrigin] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [copiedId, setCopiedId] = useState("");
  const [detail, setDetail] = useState<ProtectedRecordDetail | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [mine, shared, orgs, audit] = await Promise.all([
        readJson<{ records: ProtectedRecord[] }>("/api/vault/protected-records"),
        readJson<{ records: ProtectedRecord[] }>("/api/vault/protected-records/shared"),
        readJson<{ organizations: Organization[] }>("/api/vault/protected-records/organizations"),
        readJson<{ events: AccessEvent[] }>("/api/vault/protected-records/audit"),
      ]);
      setRecords(mine.records);
      setSharedRecords(shared.records);
      setOrganizations(orgs.organizations);
      setEvents(audit.events);
    } catch {
      setError("Protected Data Vault is unavailable. Your records were not loaded.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const createRecord = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const response = await apiFetch("/api/vault/protected-records", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          recordType,
          label,
          siteOrigin,
          username: recordType === "credential" ? username : undefined,
          password: recordType === "credential" ? password : undefined,
        }),
      });
      if (!response.ok) throw new Error("save_failed");
      setLabel("");
      setSiteOrigin("");
      setUsername("");
      setPassword("");
      await load();
    } catch {
      setError("Could not save. Check the required fields and use an HTTPS site.");
    } finally {
      setBusy(false);
    }
  };

  const openDetail = async (id: string) => {
    setError("");
    try {
      const result = await readJson<{ record: ProtectedRecordDetail }>(`/api/vault/protected-records/${encodeURIComponent(id)}`);
      setDetail(result.record);
    } catch {
      setError("Could not open this record.");
    }
  };

  const copyPassword = async (id: string) => {
    setError("");
    try {
      const result = await readJson<{ record: ProtectedRecordDetail }>(`/api/vault/protected-records/${encodeURIComponent(id)}`);
      if (result.record.recordType !== "credential" || !result.record.password) throw new Error("not_credential");
      await navigator.clipboard.writeText(result.record.password);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((current) => current === id ? "" : current), 1800);
    } catch {
      setError("Could not copy this password. Reopen the record while signed in and try again.");
    }
  };

  const deleteRecord = async (id: string) => {
    if (!window.confirm("Permanently delete this encrypted record?")) return;
    setError("");
    try {
      const response = await apiFetch(`/api/vault/protected-records/${encodeURIComponent(id)}`, { method: "DELETE" });
      if (!response.ok) throw new Error("delete_failed");
      if (detail?.id === id) setDetail(null);
      await load();
    } catch {
      setError("Could not delete this record.");
    }
  };

  const setShare = async (id: string, value: string) => {
    setError("");
    try {
      const response = await apiFetch(`/api/vault/protected-records/${encodeURIComponent(id)}/share`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orgId: value ? Number(value) : null }),
      });
      if (!response.ok) throw new Error("share_failed");
      await load();
    } catch {
      setError("Could not update organization sharing.");
    }
  };

  const visibleRecords = view === "shared" ? sharedRecords : records;

  return (
    <section style={{ maxWidth: 1240, margin: "0 auto", padding: "12px 0 32px", color: "#171615" }}>
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 12, marginBottom: 14 }}>
        <div>
          <h2 style={{ margin: 0, fontSize: 14, letterSpacing: ".1em" }}>PROTECTED RECORDS</h2>
          <p style={{ margin: "6px 0 0", color: "#615b52", fontSize: 12 }}>
            Encrypted before storage. Passwords and browser sessions stay out of Pablo prompts.
          </p>
        </div>
        <nav aria-label="Protected record views" style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
          {([
            ["mine", "MY RECORDS"],
            ["shared", "SHARED"],
            ["history", "ACCESS HISTORY"],
          ] as const).map(([key, title]) => (
            <button key={key} type="button" style={{ ...buttonStyle, background: view === key ? "#171615" : "#fffdf8", color: view === key ? "#fffdf8" : "#171615" }} onClick={() => setView(key)}>
              {title}
            </button>
          ))}
        </nav>
      </div>

      {error && <p role="alert" style={{ margin: "8px 0 14px", color: "#9b3024", fontSize: 12 }}>{error}</p>}
      {loading && <p role="status" style={{ color: "#615b52", fontSize: 12 }}>Loading protected records…</p>}

      {view === "mine" && (
        <form onSubmit={createRecord} style={{ ...cardStyle, marginBottom: 16 }}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 220px), 1fr))", gap: 10, alignItems: "end" }}>
            <label style={{ display: "grid", gap: 5, fontSize: 10, letterSpacing: ".08em" }}>
              RECORD TYPE
              <select value={recordType} onChange={() => setRecordType("credential")} style={inputStyle}>
                <option value="credential">LOGIN CREDENTIAL</option>
              </select>
            </label>
            <label style={{ display: "grid", gap: 5, fontSize: 10, letterSpacing: ".08em" }}>
              LABEL
              <input required maxLength={160} autoComplete="off" value={label} onChange={(event) => setLabel(event.target.value)} style={inputStyle} />
            </label>
            <label style={{ display: "grid", gap: 5, fontSize: 10, letterSpacing: ".08em" }}>
              HTTPS SITE
              <input required type="url" autoComplete="url" placeholder="https://example.com" value={siteOrigin} onChange={(event) => setSiteOrigin(event.target.value)} style={inputStyle} />
            </label>
            <>
              <label style={{ display: "grid", gap: 5, fontSize: 10, letterSpacing: ".08em" }}>
                USERNAME
                <input autoComplete="off" value={username} onChange={(event) => setUsername(event.target.value)} style={inputStyle} />
              </label>
              <label style={{ display: "grid", gap: 5, fontSize: 10, letterSpacing: ".08em" }}>
                PASSWORD
                <input required type="password" autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} style={inputStyle} />
              </label>
            </>
          </div>
          <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 10 }}>
            <button type="submit" disabled={busy} style={{ ...buttonStyle, background: "#171615", color: "#fffdf8", opacity: busy ? .6 : 1 }}>
              {busy ? "SAVING…" : "SAVE ENCRYPTED"}
            </button>
          </div>
        </form>
      )}

      {view === "history" ? (
        <div style={{ ...cardStyle, overflowX: "auto" }}>
          <h3 style={{ margin: "0 0 10px", fontSize: 11, letterSpacing: ".1em" }}>RECENT ACCESS EVENTS</h3>
          {events.length === 0 ? <p style={{ color: "#615b52", fontSize: 12 }}>No access events recorded yet.</p> : (
            <div style={{ display: "grid", gap: 7 }}>
              {events.map((event) => (
                <div key={event.id} style={{ display: "grid", gridTemplateColumns: "minmax(110px, 1fr) minmax(100px, 1fr) minmax(135px, 1.3fr)", gap: 8, borderTop: "1px solid #e6e0d6", paddingTop: 7, fontSize: 11 }}>
                  <span>{event.action.replaceAll("_", " ").toUpperCase()}</span>
                  <span style={{ color: "#615b52" }}>{event.recordType.replaceAll("_", " ").toUpperCase()}</span>
                  <time dateTime={event.createdAt} style={{ color: "#615b52" }}>{new Date(event.createdAt).toLocaleString()}</time>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 280px), 1fr))", gap: 10 }}>
          {!loading && visibleRecords.length === 0 && (
            <p style={{ gridColumn: "1 / -1", color: "#615b52", fontSize: 12 }}>
              {view === "shared" ? "No records have been shared with your organizations." : "No protected records saved."}
            </p>
          )}
          {visibleRecords.map((record) => (
            <article key={record.id} style={cardStyle}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "start" }}>
                <div style={{ minWidth: 0 }}>
                  <h3 style={{ margin: 0, fontSize: 12, overflowWrap: "anywhere" }}>{record.label}</h3>
                  <p style={{ margin: "5px 0 0", fontSize: 10, color: "#615b52", letterSpacing: ".05em" }}>
                    {record.recordType.replaceAll("_", " ").toUpperCase()}
                  </p>
                </div>
                <time dateTime={record.updatedAt} style={{ color: "#615b52", fontSize: 10, whiteSpace: "nowrap" }}>
                  {new Date(record.updatedAt).toLocaleDateString()}
                </time>
              </div>
              <p style={{ margin: "10px 0", color: "#615b52", fontSize: 11, overflowWrap: "anywhere" }}>
                {record.siteOrigin || record.sourceUrl || record.title || "Encrypted record"}
              </p>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                <button type="button" onClick={() => void openDetail(record.id)} style={buttonStyle}>
                  {record.recordType === "credential" ? "DETAILS" : "OPEN"}
                </button>
                {view === "mine" && record.recordType === "credential" && (
                  <button type="button" onClick={() => void copyPassword(record.id)} style={buttonStyle}>
                    {copiedId === record.id ? "COPIED" : "COPY PASSWORD"}
                  </button>
                )}
                {view === "mine" && record.recordType === "scraped_data" && (
                  <label style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 10, color: "#615b52" }}>
                    SHARE
                    <select aria-label={`Share ${record.label} with an organization`} value={record.sharedOrgId ?? ""} onChange={(event) => void setShare(record.id, event.target.value)} style={{ ...inputStyle, width: "auto", minHeight: 36, maxWidth: 180 }}>
                      <option value="">PRIVATE</option>
                      {organizations.map((org) => <option key={org.id} value={org.id}>{org.name}</option>)}
                    </select>
                  </label>
                )}
                {view === "mine" && (
                  <button type="button" onClick={() => void deleteRecord(record.id)} style={{ ...buttonStyle, color: "#8c2d22" }}>
                    DELETE
                  </button>
                )}
              </div>
            </article>
          ))}
        </div>
      )}

      {detail && (
        <div role="dialog" aria-modal="true" aria-label="Protected record details" style={{ position: "fixed", inset: 0, zIndex: 1000, background: "rgba(0,0,0,.48)", display: "grid", placeItems: "center", padding: 12 }}>
          <section style={{ ...cardStyle, width: "min(680px, 100%)", maxHeight: "85vh", overflow: "auto" }}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 10, alignItems: "center" }}>
              <h2 style={{ margin: 0, fontSize: 14 }}>{detail.label}</h2>
              <button type="button" onClick={() => setDetail(null)} style={buttonStyle}>CLOSE</button>
            </div>
            {detail.recordType === "scraped_data" ? (
              <div style={{ marginTop: 12 }}>
                <p style={{ fontSize: 11, overflowWrap: "anywhere" }}>{detail.sourceUrl}</p>
                <pre style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere", font: "inherit", fontSize: 12, lineHeight: 1.55 }}>{detail.content}</pre>
              </div>
            ) : (
              <dl style={{ display: "grid", gridTemplateColumns: "100px 1fr", gap: "8px 10px", marginTop: 14, fontSize: 12 }}>
                <dt>Site</dt><dd style={{ margin: 0, overflowWrap: "anywhere" }}>{detail.siteOrigin}</dd>
                {detail.recordType === "credential" && <><dt>Username</dt><dd style={{ margin: 0, overflowWrap: "anywhere" }}>{detail.username || "—"}</dd><dt>Password</dt><dd style={{ margin: 0 }}>Hidden; use COPY PASSWORD.</dd></>}
                {detail.recordType === "browser_session" && <><dt>Session</dt><dd style={{ margin: 0 }}>Encrypted; never shown in this view.</dd></>}
              </dl>
            )}
          </section>
        </div>
      )}
    </section>
  );
}

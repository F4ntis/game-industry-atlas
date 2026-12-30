"use client";

import { useState, type FormEvent } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Database,
  History,
  LoaderCircle,
  LockKeyhole,
  PlusCircle,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";

type Source = {
  id: string;
  sourceKey: string;
  displayName: string;
  sourceCategory: string;
  baseUrl: string | null;
  termsUrl: string | null;
  licenseName: string | null;
  licenseUrl: string | null;
  accessModel: string;
  redistributionStatus: "allowed" | "conditional" | "prohibited" | "unknown";
  rawRetentionMode: "none" | "hash_only" | "metadata_only" | "contractual";
  attributionRequired: boolean;
  attributionText: string | null;
  rateLimitPerMinute: number | null;
  policyReviewedAt: string | null;
  enabled: boolean;
  createdAt: string;
  updatedAt: string;
  lastObservedAt: string | null;
  latestRunStatus: string | null;
  latestRunAt: string | null;
};

type PolicyEvent = {
  id: string;
  sourceId: string;
  action: "registered" | "legacy_backfill" | "policy_reviewed" | "enabled" | "disabled";
  actorLabel: string;
  rationale: string;
  previousState: Record<string, unknown> | null;
  nextState: Record<string, unknown>;
  createdAt: string;
};

type ApiResult<T> = { data?: T; message?: string };

const inputClass = "mt-1.5 w-full rounded-lg border border-white/[0.09] bg-[#0b0b0e] px-3 py-2.5 text-[11px] text-zinc-200 outline-none transition placeholder:text-zinc-700 focus:border-sky-400/40";
const labelClass = "block text-[9px] font-semibold uppercase tracking-[0.12em] text-zinc-500";
const buttonClass = "inline-flex items-center justify-center gap-2 rounded-lg border border-white/[0.1] bg-white/[0.045] px-3 py-2.5 text-[10px] font-semibold text-zinc-300 transition hover:border-white/20 hover:bg-white/[0.075] disabled:cursor-not-allowed disabled:opacity-40";

function formatDate(value: string | null) {
  if (!value) return "Not recorded";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Not recorded"
    : new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" }).format(date);
}

function statusClass(status: Source["redistributionStatus"]) {
  if (status === "allowed") return "border-emerald-500/20 bg-emerald-500/[0.06] text-emerald-300";
  if (status === "conditional") return "border-amber-500/20 bg-amber-500/[0.06] text-amber-300";
  if (status === "prohibited") return "border-red-500/20 bg-red-500/[0.06] text-red-300";
  return "border-white/[0.1] bg-white/[0.04] text-zinc-400";
}

function readable(value: string) {
  return value.replaceAll("_", " ");
}

export function SourceGovernance() {
  const [token, setToken] = useState("");
  const [connected, setConnected] = useState(false);
  const [busy, setBusy] = useState(false);
  const [sources, setSources] = useState<Source[]>([]);
  const [selectedSourceId, setSelectedSourceId] = useState("");
  const [events, setEvents] = useState<PolicyEvent[]>([]);
  const [actorLabel, setActorLabel] = useState("");
  const [rationale, setRationale] = useState("");
  const [notice, setNotice] = useState<{ kind: "success" | "error"; text: string } | null>(null);
  const [registrationActor, setRegistrationActor] = useState("");
  const [registrationReason, setRegistrationReason] = useState("");
  const [registration, setRegistration] = useState({
    sourceKey: "",
    displayName: "",
    sourceCategory: "official_website",
    baseUrl: "",
    termsUrl: "",
    licenseName: "",
    licenseUrl: "",
    accessModel: "public_page",
    rawRetentionMode: "metadata_only",
    attributionRequired: false,
    attributionText: "",
    rateLimitPerMinute: "",
  });
  const [policy, setPolicy] = useState({
    redistributionStatus: "unknown",
    termsUrl: "",
    licenseName: "",
    licenseUrl: "",
    rawRetentionMode: "metadata_only",
    attributionRequired: false,
    attributionText: "",
  });

  const selectedSource = sources.find((source) => source.id === selectedSourceId) ?? null;

  async function request<T>(path: string, method = "GET", body?: Record<string, unknown>, credential = token): Promise<T> {
    const response = await fetch(path, {
      method,
      cache: "no-store",
      headers: {
        Authorization: "Bearer " + credential,
        ...(body ? { "Content-Type": "application/json" } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    const payload = await response.json() as ApiResult<T>;
    if (!response.ok) throw new Error(payload.message ?? "The source governance request failed.");
    return payload.data as T;
  }

  async function loadEvents(sourceId: string, credential = token) {
    const result = await request<PolicyEvent[]>(
      "/api/source-governance?lookup=events&sourceId=" + encodeURIComponent(sourceId),
      "GET",
      undefined,
      credential,
    );
    setEvents(result ?? []);
  }

  async function refreshSources(credential = token, preferredId?: string) {
    const result = await request<Source[]>("/api/source-governance", "GET", undefined, credential);
    const rows = result ?? [];
    setSources(rows);
    const nextId = preferredId && rows.some((source) => source.id === preferredId)
      ? preferredId
      : rows.some((source) => source.id === selectedSourceId)
        ? selectedSourceId
        : rows[0]?.id ?? "";
    setSelectedSourceId(nextId);
    if (nextId) {
      const current = rows.find((source) => source.id === nextId);
      if (current) {
        setPolicy({
          redistributionStatus: current.redistributionStatus,
          termsUrl: current.termsUrl ?? "",
          licenseName: current.licenseName ?? "",
          licenseUrl: current.licenseUrl ?? "",
          rawRetentionMode: current.rawRetentionMode,
          attributionRequired: current.attributionRequired,
          attributionText: current.attributionText ?? "",
        });
      }
      await loadEvents(nextId, credential);
    } else {
      setEvents([]);
    }
    setConnected(true);
  }

  async function connect() {
    setBusy(true);
    setNotice(null);
    try {
      await refreshSources(token);
      setNotice({ kind: "success", text: "Source registry loaded. The access token remains in this page's memory only." });
    } catch (error) {
      setConnected(false);
      setNotice({ kind: "error", text: error instanceof Error ? error.message : "Connection failed." });
    } finally {
      setBusy(false);
    }
  }

  async function selectSource(source: Source) {
    setSelectedSourceId(source.id);
    setPolicy({
      redistributionStatus: source.redistributionStatus,
      termsUrl: source.termsUrl ?? "",
      licenseName: source.licenseName ?? "",
      licenseUrl: source.licenseUrl ?? "",
      rawRetentionMode: source.rawRetentionMode,
      attributionRequired: source.attributionRequired,
      attributionText: source.attributionText ?? "",
    });
    setRationale("");
    setNotice(null);
    try {
      await loadEvents(source.id);
    } catch (error) {
      setNotice({ kind: "error", text: error instanceof Error ? error.message : "Could not load audit history." });
    }
  }

  async function submitRegistration(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setNotice(null);
    try {
      const result = await request<{ id: string }>("/api/source-governance", "POST", {
        source: {
          ...registration,
          rateLimitPerMinute: registration.rateLimitPerMinute.trim()
            ? Number(registration.rateLimitPerMinute)
            : null,
        },
        actorLabel: registrationActor,
        rationale: registrationReason,
      });
      await refreshSources(token, result.id);
      setRegistration({
        sourceKey: "",
        displayName: "",
        sourceCategory: "official_website",
        baseUrl: "",
        termsUrl: "",
        licenseName: "",
        licenseUrl: "",
        accessModel: "public_page",
        rawRetentionMode: "metadata_only",
        attributionRequired: false,
        attributionText: "",
        rateLimitPerMinute: "",
      });
      setRegistrationReason("");
      setNotice({ kind: "success", text: "Source registered as disabled with unknown redistribution rights. A policy review and separate activation are still required." });
    } catch (error) {
      setNotice({ kind: "error", text: error instanceof Error ? error.message : "Source registration failed." });
    } finally {
      setBusy(false);
    }
  }

  async function submitPolicyReview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedSource) return;
    setBusy(true);
    setNotice(null);
    try {
      await request("/api/source-governance", "PATCH", {
        action: "review_policy",
        sourceId: selectedSource.id,
        actorLabel,
        rationale,
        policy,
      });
      await refreshSources(token, selectedSource.id);
      setNotice({ kind: "success", text: "Policy review recorded. The source has been disabled and requires a separate activation decision." });
    } catch (error) {
      setNotice({ kind: "error", text: error instanceof Error ? error.message : "Policy review failed." });
    } finally {
      setBusy(false);
    }
  }

  async function changeEnabled(enabled: boolean) {
    if (!selectedSource) return;
    setBusy(true);
    setNotice(null);
    try {
      await request("/api/source-governance", "PATCH", {
        action: "set_enabled",
        sourceId: selectedSource.id,
        enabled,
        actorLabel,
        rationale,
      });
      await refreshSources(token, selectedSource.id);
      setNotice({
        kind: "success",
        text: enabled
          ? "Source activation recorded. Connector use is allowed only within the reviewed policy."
          : "Source disabled. The audit event was recorded.",
      });
    } catch (error) {
      setNotice({ kind: "error", text: error instanceof Error ? error.message : "Source state change failed." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <section className="rounded-xl border border-white/[0.07] bg-[#101013] p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-[9px] font-semibold tracking-[0.16em] text-sky-300/70">
              <ShieldCheck className="size-3.5" /> SOURCE POLICY CONTROL
            </div>
            <h1 className="mt-2 text-xl font-semibold tracking-tight text-zinc-100">Source governance</h1>
            <p className="mt-1 max-w-3xl text-[11px] leading-relaxed text-zinc-500">
              Register providers, record the terms and redistribution decision, then activate connectors separately. Every decision is appended to the audit history.
            </p>
          </div>
          <div className="rounded-lg border border-white/[0.07] bg-white/[0.025] px-3 py-2 text-[9px] text-zinc-500">
            Shared review-token access · self-declared actor labels
          </div>
        </div>

        <div className="mt-4 grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto]">
          <label className={labelClass}>
            Server review token
            <input
              type="password"
              autoComplete="off"
              value={token}
              onChange={(event) => setToken(event.target.value)}
              placeholder="GIA_REVIEW_TOKEN"
              className={inputClass}
            />
          </label>
          <div className="flex items-end">
            <button type="button" onClick={connect} disabled={busy || token.length === 0} className={buttonClass}>
              {busy ? <LoaderCircle className="size-3.5 animate-spin" /> : <LockKeyhole className="size-3.5" />}
              Connect
            </button>
          </div>
        </div>
        {notice && (
          <div className={`mt-3 flex items-start gap-2 rounded-lg border px-3 py-2.5 text-[10px] ${notice.kind === "error" ? "border-red-500/20 bg-red-500/[0.05] text-red-200/80" : "border-emerald-500/20 bg-emerald-500/[0.05] text-emerald-200/80"}`}>
            {notice.kind === "error" ? <AlertCircle className="mt-0.5 size-3.5 shrink-0" /> : <CheckCircle2 className="mt-0.5 size-3.5 shrink-0" />}
            {notice.text}
          </div>
        )}
      </section>

      {connected && (
        <>
          <section className="grid gap-4 xl:grid-cols-[minmax(260px,0.8fr)_minmax(0,1.7fr)]">
            <article className="rounded-xl border border-white/[0.07] bg-[#101013] p-4">
              <div className="mb-3 flex items-center justify-between gap-2">
                <div>
                  <div className="text-[9px] font-semibold tracking-[0.12em] text-zinc-600">REGISTERED PROVIDERS</div>
                  <div className="mt-1 text-sm font-semibold text-zinc-200">{sources.length} sources</div>
                </div>
                <button type="button" className={buttonClass} onClick={() => refreshSources()} disabled={busy}>
                  <RefreshCw className="size-3" /> Refresh
                </button>
              </div>
              <div className="space-y-1">
                {sources.map((source) => (
                  <button
                    key={source.id}
                    type="button"
                    onClick={() => selectSource(source)}
                    className={`w-full rounded-lg border px-3 py-3 text-left transition ${source.id === selectedSourceId ? "border-sky-400/25 bg-sky-400/[0.055]" : "border-transparent hover:border-white/[0.07] hover:bg-white/[0.025]"}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-[11px] font-medium text-zinc-200">{source.displayName}</span>
                      <span className={`shrink-0 rounded border px-1.5 py-0.5 text-[8px] uppercase ${source.enabled ? "border-emerald-500/20 bg-emerald-500/[0.05] text-emerald-300" : "border-white/[0.08] text-zinc-500"}`}>
                        {source.enabled ? "enabled" : "disabled"}
                      </span>
                    </div>
                    <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[9px] text-zinc-600">
                      <span>{source.sourceKey}</span>
                      <span>·</span>
                      <span>{readable(source.sourceCategory)}</span>
                      <span className={`rounded border px-1.5 py-0.5 ${statusClass(source.redistributionStatus)}`}>
                        {source.redistributionStatus}
                      </span>
                    </div>
                  </button>
                ))}
                {!sources.length && (
                  <div className="rounded-lg border border-dashed border-white/[0.08] px-3 py-8 text-center text-[10px] text-zinc-600">
                    No source records are registered.
                  </div>
                )}
              </div>
            </article>

            <div className="space-y-4">
              {selectedSource ? (
                <>
                  <article className="rounded-xl border border-white/[0.07] bg-[#101013] p-4 sm:p-5">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="text-[9px] font-semibold tracking-[0.12em] text-zinc-600">SELECTED PROVIDER</div>
                        <h2 className="mt-1 text-base font-semibold text-zinc-100">{selectedSource.displayName}</h2>
                        <div className="mt-1 text-[9px] text-zinc-600">{selectedSource.sourceKey} · {readable(selectedSource.accessModel)}</div>
                      </div>
                      <span className={`rounded border px-2 py-1 text-[9px] ${statusClass(selectedSource.redistributionStatus)}`}>
                        redistribution: {selectedSource.redistributionStatus}
                      </span>
                    </div>
                    <div className="mt-3 grid gap-2 sm:grid-cols-3">
                      <div className="rounded-lg bg-white/[0.025] p-3">
                        <div className="text-[8px] uppercase tracking-wider text-zinc-600">Connector</div>
                        <div className="mt-1 text-[10px] font-medium text-zinc-300">{selectedSource.enabled ? "Enabled" : "Disabled"}</div>
                      </div>
                      <div className="rounded-lg bg-white/[0.025] p-3">
                        <div className="text-[8px] uppercase tracking-wider text-zinc-600">Policy reviewed</div>
                        <div className="mt-1 text-[10px] font-medium text-zinc-300">{formatDate(selectedSource.policyReviewedAt)}</div>
                      </div>
                      <div className="rounded-lg bg-white/[0.025] p-3">
                        <div className="text-[8px] uppercase tracking-wider text-zinc-600">Last observation</div>
                        <div className="mt-1 text-[10px] font-medium text-zinc-300">{formatDate(selectedSource.lastObservedAt)}</div>
                      </div>
                    </div>
                    <div className="mt-3 break-all text-[9px] text-zinc-600">
                      {selectedSource.baseUrl ?? "Base URL not recorded"}
                      {selectedSource.termsUrl ? <span> · Terms: {selectedSource.termsUrl}</span> : null}
                    </div>
                  </article>

                  <article className="rounded-xl border border-white/[0.07] bg-[#101013] p-4 sm:p-5">
                    <div className="mb-4">
                      <div className="text-[9px] font-semibold tracking-[0.12em] text-sky-300/65">STEP 1 · HUMAN POLICY REVIEW</div>
                      <h3 className="mt-1 text-sm font-semibold text-zinc-200">Review terms and data rights</h3>
                      <p className="mt-1 text-[10px] leading-relaxed text-zinc-600">
                        Record the source terms and retention decision. Saving a review always disables the connector; activation is a separate audited action.
                      </p>
                    </div>
                    <form onSubmit={submitPolicyReview} className="space-y-3">
                      <div className="grid gap-3 sm:grid-cols-2">
                        <label className={labelClass}>Redistribution status
                          <select className={inputClass} value={policy.redistributionStatus} onChange={(event) => setPolicy({ ...policy, redistributionStatus: event.target.value })}>
                            <option value="unknown">Unknown</option>
                            <option value="allowed">Allowed</option>
                            <option value="conditional">Conditional</option>
                            <option value="prohibited">Prohibited</option>
                          </select>
                        </label>
                        <label className={labelClass}>Raw-data retention
                          <select className={inputClass} value={policy.rawRetentionMode} onChange={(event) => setPolicy({ ...policy, rawRetentionMode: event.target.value })}>
                            <option value="none">None</option>
                            <option value="hash_only">Hash only</option>
                            <option value="metadata_only">Metadata only</option>
                            <option value="contractual">Contractual</option>
                          </select>
                        </label>
                      </div>
                      <label className={labelClass}>Terms / policy URL
                        <input required type="url" value={policy.termsUrl} onChange={(event) => setPolicy({ ...policy, termsUrl: event.target.value })} placeholder="https://…" className={inputClass} />
                      </label>
                      <div className="grid gap-3 sm:grid-cols-2">
                        <label className={labelClass}>License or terms label
                          <input value={policy.licenseName} onChange={(event) => setPolicy({ ...policy, licenseName: event.target.value })} placeholder="Name of license / terms" className={inputClass} />
                        </label>
                        <label className={labelClass}>License URL
                          <input type="url" value={policy.licenseUrl} onChange={(event) => setPolicy({ ...policy, licenseUrl: event.target.value })} placeholder="https://…" className={inputClass} />
                        </label>
                      </div>
                      <label className="flex items-center gap-2 text-[10px] text-zinc-400">
                        <input type="checkbox" checked={policy.attributionRequired} onChange={(event) => setPolicy({ ...policy, attributionRequired: event.target.checked })} className="size-3.5 accent-sky-400" />
                        Attribution is mandatory
                      </label>
                      <label className={labelClass}>Required attribution text
                        <textarea rows={2} value={policy.attributionText} onChange={(event) => setPolicy({ ...policy, attributionText: event.target.value })} placeholder="Exact attribution wording or source instruction" className={inputClass} />
                      </label>
                      <div className="grid gap-3 sm:grid-cols-2">
                        <label className={labelClass}>Reviewer label
                          <input required value={actorLabel} onChange={(event) => setActorLabel(event.target.value)} maxLength={120} className={inputClass} placeholder="Self-declared reviewer label" />
                        </label>
                        <label className={labelClass}>Review rationale
                          <input required minLength={8} maxLength={2000} value={rationale} onChange={(event) => setRationale(event.target.value)} className={inputClass} placeholder="What terms were checked and why?" />
                        </label>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="max-w-xl text-[9px] leading-relaxed text-zinc-600">An enabled source may still have conditional redistribution rights. Public publication checks remain independently rights-gated.</p>
                        <button type="submit" disabled={busy} className={buttonClass}>
                          {busy ? <LoaderCircle className="size-3.5 animate-spin" /> : <ShieldCheck className="size-3.5" />}
                          Save policy review
                        </button>
                      </div>
                    </form>
                    <div className="mt-4 border-t border-white/[0.06] pt-4">
                      <div className="text-[9px] font-semibold tracking-[0.12em] text-sky-300/65">STEP 2 · SEPARATE ACTIVATION DECISION</div>
                      <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
                        <div className="max-w-xl text-[10px] leading-relaxed text-zinc-600">
                          Current state: {selectedSource.enabled ? "enabled" : "disabled"}. Enabling requires a reviewed policy with allowed or conditional redistribution rights and complete attribution metadata.
                        </div>
                        <div className="flex gap-2">
                          <button type="button" className={buttonClass} disabled={busy || !selectedSource.enabled} onClick={() => changeEnabled(false)}>Disable source</button>
                          <button type="button" className={`${buttonClass} border-sky-400/25 bg-sky-400/[0.08] text-sky-200 hover:bg-sky-400/[0.13]`} disabled={busy || selectedSource.enabled || !selectedSource.policyReviewedAt || !["allowed", "conditional"].includes(selectedSource.redistributionStatus)} onClick={() => changeEnabled(true)}>Enable source</button>
                        </div>
                      </div>
                      <p className="mt-2 text-[9px] text-zinc-600">Activation and deactivation use the reviewer label and rationale above and are appended to the audit history.</p>
                    </div>
                  </article>
                </>
              ) : (
                <article className="rounded-xl border border-dashed border-white/[0.08] bg-[#101013] px-4 py-10 text-center text-[10px] text-zinc-600">
                  Select a registered source to review its policy.
                </article>
              )}
            </div>
          </section>

          <section className="grid gap-4 xl:grid-cols-2">
            <article className="rounded-xl border border-white/[0.07] bg-[#101013] p-4 sm:p-5">
              <div className="mb-4 flex items-center gap-2">
                <PlusCircle className="size-4 text-zinc-500" />
                <div>
                  <h2 className="text-sm font-semibold text-zinc-200">Register a source</h2>
                  <p className="mt-0.5 text-[9px] text-zinc-600">New sources start disabled, unreviewed and with unknown redistribution rights.</p>
                </div>
              </div>
              <form onSubmit={submitRegistration} className="space-y-3">
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className={labelClass}>Source key
                    <input required pattern="[a-z0-9][a-z0-9._-]{1,79}" value={registration.sourceKey} onChange={(event) => setRegistration({ ...registration, sourceKey: event.target.value })} className={inputClass} placeholder="studio-official-site" />
                  </label>
                  <label className={labelClass}>Display name
                    <input required maxLength={200} value={registration.displayName} onChange={(event) => setRegistration({ ...registration, displayName: event.target.value })} className={inputClass} placeholder="Official studio website" />
                  </label>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className={labelClass}>Source category
                    <select className={inputClass} value={registration.sourceCategory} onChange={(event) => setRegistration({ ...registration, sourceCategory: event.target.value })}>
                      <option value="official_api">Official API</option>
                      <option value="official_website">Official website</option>
                      <option value="public_register">Public register</option>
                      <option value="licensed_feed">Licensed feed</option>
                      <option value="community">Community</option>
                      <option value="manual">Manual review</option>
                      <option value="other">Other</option>
                    </select>
                  </label>
                  <label className={labelClass}>Access model
                    <select className={inputClass} value={registration.accessModel} onChange={(event) => setRegistration({ ...registration, accessModel: event.target.value })}>
                      <option value="open_api">Open API</option>
                      <option value="public_page">Public page</option>
                      <option value="manual_review">Manual review</option>
                      <option value="partner_api">Partner API</option>
                      <option value="licensed_feed">Licensed feed</option>
                      <option value="other">Other</option>
                    </select>
                  </label>
                </div>
                <label className={labelClass}>Base URL
                  <input type="url" value={registration.baseUrl} onChange={(event) => setRegistration({ ...registration, baseUrl: event.target.value })} className={inputClass} placeholder="https://…" />
                </label>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className={labelClass}>Terms URL (optional before review)
                    <input type="url" value={registration.termsUrl} onChange={(event) => setRegistration({ ...registration, termsUrl: event.target.value })} className={inputClass} placeholder="https://…" />
                  </label>
                  <label className={labelClass}>License / terms label
                    <input value={registration.licenseName} onChange={(event) => setRegistration({ ...registration, licenseName: event.target.value })} className={inputClass} placeholder="Not yet reviewed" />
                  </label>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className={labelClass}>License URL
                    <input type="url" value={registration.licenseUrl} onChange={(event) => setRegistration({ ...registration, licenseUrl: event.target.value })} className={inputClass} placeholder="https://…" />
                  </label>
                  <label className={labelClass}>Rate limit / minute
                    <input type="number" min={1} max={100000} value={registration.rateLimitPerMinute} onChange={(event) => setRegistration({ ...registration, rateLimitPerMinute: event.target.value })} className={inputClass} placeholder="Optional" />
                  </label>
                </div>
                <label className={labelClass}>Initial raw-data retention
                  <select className={inputClass} value={registration.rawRetentionMode} onChange={(event) => setRegistration({ ...registration, rawRetentionMode: event.target.value })}>
                    <option value="none">None</option>
                    <option value="hash_only">Hash only</option>
                    <option value="metadata_only">Metadata only</option>
                    <option value="contractual">Contractual</option>
                  </select>
                </label>
                <label className="flex items-center gap-2 text-[10px] text-zinc-400">
                  <input type="checkbox" checked={registration.attributionRequired} onChange={(event) => setRegistration({ ...registration, attributionRequired: event.target.checked })} className="size-3.5 accent-sky-400" />
                  Attribution is expected (to be confirmed during policy review)
                </label>
                {registration.attributionRequired && (
                  <label className={labelClass}>Initial attribution wording
                    <textarea rows={2} value={registration.attributionText} onChange={(event) => setRegistration({ ...registration, attributionText: event.target.value })} className={inputClass} placeholder="Attribution instructions" />
                  </label>
                )}
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className={labelClass}>Registered by
                    <input required maxLength={120} value={registrationActor} onChange={(event) => setRegistrationActor(event.target.value)} className={inputClass} placeholder="Self-declared operator label" />
                  </label>
                  <label className={labelClass}>Registration rationale
                    <input required minLength={8} maxLength={2000} value={registrationReason} onChange={(event) => setRegistrationReason(event.target.value)} className={inputClass} placeholder="Why is this source being catalogued?" />
                  </label>
                </div>
                <button type="submit" disabled={busy} className={buttonClass}>
                  {busy ? <LoaderCircle className="size-3.5 animate-spin" /> : <PlusCircle className="size-3.5" />}
                  Register disabled source
                </button>
              </form>
            </article>

            <article className="rounded-xl border border-white/[0.07] bg-[#101013] p-4 sm:p-5">
              <div className="mb-4 flex items-center gap-2">
                <History className="size-4 text-zinc-500" />
                <div>
                  <h2 className="text-sm font-semibold text-zinc-200">Decision history</h2>
                  <p className="mt-0.5 text-[9px] text-zinc-600">{selectedSource ? selectedSource.displayName : "Select a source to inspect its audit trail."}</p>
                </div>
              </div>
              {selectedSource ? (
                <div className="space-y-2">
                  {events.map((item) => (
                    <div key={item.id} className="rounded-lg border border-white/[0.06] bg-[#0c0c0f] p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[10px] font-semibold text-zinc-300">{readable(item.action)}</span>
                        <span className="text-[8px] text-zinc-600">{formatDate(item.createdAt)}</span>
                      </div>
                      <div className="mt-1 text-[9px] text-zinc-500">Actor: {item.actorLabel}</div>
                      <p className="mt-1.5 text-[10px] leading-relaxed text-zinc-400">{item.rationale}</p>
                      <details className="mt-2">
                        <summary className="cursor-pointer text-[9px] text-zinc-600 hover:text-zinc-400">Policy snapshot</summary>
                        <pre className="mt-2 overflow-x-auto whitespace-pre-wrap break-all rounded bg-black/20 p-2 text-[8px] text-zinc-500">{JSON.stringify({ previous: item.previousState, next: item.nextState }, null, 2)}</pre>
                      </details>
                    </div>
                  ))}
                  {!events.length && <div className="rounded-lg border border-dashed border-white/[0.07] px-3 py-8 text-center text-[10px] text-zinc-600">No decisions are recorded yet.</div>}
                </div>
              ) : (
                <div className="rounded-lg border border-dashed border-white/[0.07] px-3 py-10 text-center text-[10px] text-zinc-600">Connect and select a source to view the history.</div>
              )}
            </article>
          </section>
        </>
      )}

      <p className="flex items-start gap-2 text-[9px] leading-relaxed text-zinc-600">
        <Database className="mt-0.5 size-3 shrink-0" />
        This workspace records self-declared labels; it does not authenticate individual reviewers or replace legal review. Source activation controls connector access, while public data queries continue to enforce redistribution and evidence rules independently.
      </p>
    </div>
  );
}

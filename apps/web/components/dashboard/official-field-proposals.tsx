"use client";

import { useEffect, useState, type FormEvent } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Clock3,
  ExternalLink,
  FileCheck2,
  History,
  LoaderCircle,
  LockKeyhole,
  RefreshCw,
  Search,
  ShieldCheck,
  XCircle,
} from "lucide-react";

type Status = "pending_review" | "approved" | "rejected" | "applied" | "stale";
type EntityKind = "game" | "organization_unit";
type FieldChoice = { fieldPath: string; proposedValue: string; currentValue: string | null };
type Snapshot = {
  candidateId: string;
  entityKind: EntityKind;
  entityId: string;
  entityName: string;
  sourceName: string;
  pageUrl: string;
  canonicalUrl: string | null;
  pageTitle: string | null;
  description: string | null;
  evidenceRecordId: string;
  evidenceUrl: string;
  fields: FieldChoice[];
};
type Proposal = {
  id: string;
  candidateId: string;
  entityKind: EntityKind;
  entityId: string;
  entityName: string;
  fieldPath: string;
  proposedValue: string;
  currentValue: string | null;
  evidenceRecordId: string;
  evidenceUrl: string;
  sourceName: string;
  status: Status;
  submittedByLabel: string;
  submittedRationale: string;
  submittedAt: string;
  reviewedByLabel: string | null;
  reviewRationale: string | null;
  reviewedAt: string | null;
  appliedByLabel: string | null;
  applyRationale: string | null;
  appliedAt: string | null;
};
type Event = {
  id: string;
  proposalId: string;
  action: string;
  actorLabel: string;
  rationale: string;
  previousStatus: Status | null;
  nextStatus: Status;
  createdAt: string;
};
type ApiResult<T> = {
  data?: T;
  pagination?: { page: number; pageSize: number; total: number; totalPages: number };
  message?: string;
};

const inputClass = "w-full rounded-lg border border-white/[0.09] bg-[#0b0b0e] px-3 py-2.5 text-[11px] text-zinc-200 outline-none transition placeholder:text-zinc-700 focus:border-sky-400/40";
const buttonClass = "inline-flex items-center justify-center gap-2 rounded-lg border border-white/[0.1] bg-white/[0.045] px-3 py-2.5 text-[10px] font-semibold text-zinc-300 transition hover:border-white/20 hover:bg-white/[0.075] disabled:cursor-not-allowed disabled:opacity-40";
const fieldLabels: Record<string, string> = {
  canonical_title: "Game title",
  display_name: "Organization name",
  description: "Description",
  official_website_url: "Game website",
  website_url: "Organization website",
};

function formatDate(value: string | null) {
  if (!value) return "Not recorded";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Not recorded"
    : new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" }).format(date);
}

function safeHttpsUrl(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password ? url.toString() : null;
  } catch {
    return null;
  }
}

function statusClass(status: Status) {
  if (status === "approved") return "border-sky-500/20 bg-sky-500/[0.06] text-sky-300";
  if (status === "applied") return "border-emerald-500/20 bg-emerald-500/[0.06] text-emerald-300";
  if (status === "rejected" || status === "stale") return "border-red-500/20 bg-red-500/[0.06] text-red-300";
  return "border-amber-500/20 bg-amber-500/[0.06] text-amber-300";
}

export function OfficialFieldProposals() {
  const [token, setToken] = useState("");
  const [connected, setConnected] = useState(false);
  const [busy, setBusy] = useState(false);
  const [candidateId, setCandidateId] = useState("");
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [fieldPath, setFieldPath] = useState("");
  const [submitterLabel, setSubmitterLabel] = useState("");
  const [submitterRationale, setSubmitterRationale] = useState("");
  const [status, setStatus] = useState<Status | "all">("pending_review");
  const [kind, setKind] = useState<EntityKind | "all">("all");
  const [query, setQuery] = useState("");
  const [records, setRecords] = useState<Proposal[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [events, setEvents] = useState<Event[]>([]);
  const [reviewerLabel, setReviewerLabel] = useState("");
  const [reviewRationale, setReviewRationale] = useState("");
  const [applierLabel, setApplierLabel] = useState("");
  const [applyRationale, setApplyRationale] = useState("");
  const [pagination, setPagination] = useState<ApiResult<Proposal[]>["pagination"]>();
  const [notice, setNotice] = useState<{ kind: "success" | "error"; text: string } | null>(null);

  const selected = records.find((item) => item.id === selectedId) ?? null;
  const selectedField = snapshot?.fields.find((item) => item.fieldPath === fieldPath) ?? null;

  useEffect(() => {
    const queryCandidate = new URL(window.location.href).searchParams.get("candidateId");
    if (queryCandidate) setCandidateId(queryCandidate);
  }, []);

  async function request<T>(path: string, method = "GET", body?: Record<string, unknown>): Promise<ApiResult<T>> {
    const response = await fetch(path, {
      method,
      cache: "no-store",
      headers: {
        Authorization: "Bearer " + token,
        ...(body ? { "Content-Type": "application/json" } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    const payload = await response.json() as ApiResult<T>;
    if (!response.ok) throw new Error(payload.message ?? "The field proposal request failed.");
    return payload;
  }

  async function load(nextStatus = status, nextKind = kind, nextQuery = query, preferredId?: string) {
    const params = new URLSearchParams({
      status: nextStatus,
      kind: nextKind,
      q: nextQuery,
      page: "1",
      pageSize: "30",
    });
    const result = await request<Proposal[]>("/api/official-field-proposals?" + params.toString());
    const nextRecords = result.data ?? [];
    setRecords(nextRecords);
    setPagination(result.pagination);
    const nextId = preferredId && nextRecords.some((item) => item.id === preferredId)
      ? preferredId
      : nextRecords.some((item) => item.id === selectedId)
        ? selectedId
        : nextRecords[0]?.id ?? "";
    setSelectedId(nextId);
    if (nextId) {
      const history = await request<Event[]>("/api/official-field-proposals?lookup=events&proposalId=" + encodeURIComponent(nextId));
      setEvents(history.data ?? []);
    } else {
      setEvents([]);
    }
    setConnected(true);
  }

  async function loadSnapshot(id = candidateId) {
    if (!id.trim()) throw new Error("Enter the ID of an accepted official page snapshot.");
    const result = await request<Snapshot>("/api/official-field-proposals?lookup=candidate&candidateId=" + encodeURIComponent(id.trim()));
    const next = result.data ?? null;
    setSnapshot(next);
    setCandidateId(id.trim());
    setFieldPath(next?.fields[0]?.fieldPath ?? "");
    if (!next?.fields.length) setNotice({ kind: "error", text: "This accepted page has no supported metadata values that differ from the current canonical fields." });
  }

  async function connect() {
    setBusy(true);
    setNotice(null);
    try {
      await load();
      if (candidateId.trim()) await loadSnapshot(candidateId);
      setNotice({ kind: "success", text: "Field proposal workspace connected. The review token stays in page memory only." });
    } catch (error) {
      setConnected(false);
      setNotice({ kind: "error", text: error instanceof Error ? error.message : "Connection failed." });
    } finally {
      setBusy(false);
    }
  }

  async function refresh() {
    setBusy(true);
    setNotice(null);
    try {
      await load();
      if (snapshot) await loadSnapshot(snapshot.candidateId);
    } catch (error) {
      setNotice({ kind: "error", text: error instanceof Error ? error.message : "Refresh failed." });
    } finally {
      setBusy(false);
    }
  }

  async function createProposal(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!snapshot || !fieldPath) return;
    setBusy(true);
    setNotice(null);
    try {
      const result = await request<{ id: string; status: Status }>("/api/official-field-proposals", "POST", {
        candidateId: snapshot.candidateId,
        fieldPath,
        submittedByLabel: submitterLabel,
        rationale: submitterRationale,
      });
      setSubmitterRationale("");
      await load(status, kind, query, result.data?.id);
      setNotice({ kind: "success", text: "Field proposal staged for independent review. The canonical record has not changed." });
    } catch (error) {
      setNotice({ kind: "error", text: error instanceof Error ? error.message : "Could not stage proposal." });
    } finally {
      setBusy(false);
    }
  }

  async function selectProposal(item: Proposal) {
    setSelectedId(item.id);
    try {
      const result = await request<Event[]>("/api/official-field-proposals?lookup=events&proposalId=" + encodeURIComponent(item.id));
      setEvents(result.data ?? []);
    } catch (error) {
      setNotice({ kind: "error", text: error instanceof Error ? error.message : "Could not load proposal history." });
    }
  }

  async function review(decision: "approved" | "rejected") {
    if (!selected) return;
    setBusy(true);
    setNotice(null);
    try {
      await request("/api/official-field-proposals", "PATCH", {
        action: "review",
        proposalId: selected.id,
        decision,
        reviewerLabel,
        rationale: reviewRationale,
      });
      setReviewRationale("");
      await load(status, kind, query, selected.id);
      setNotice({ kind: "success", text: decision === "approved"
        ? "Proposal approved. It remains separate from the canonical record until an independent apply action."
        : "Proposal rejected. The canonical record remains unchanged." });
    } catch (error) {
      setNotice({ kind: "error", text: error instanceof Error ? error.message : "Review failed." });
    } finally {
      setBusy(false);
    }
  }

  async function applyProposal() {
    if (!selected) return;
    setBusy(true);
    setNotice(null);
    try {
      const result = await request<{ id: string; status: Status }>("/api/official-field-proposals", "PATCH", {
        action: "apply",
        proposalId: selected.id,
        applierLabel,
        rationale: applyRationale,
      });
      setApplyRationale("");
      await load("all", kind, query, selected.id);
      setStatus("all");
      setNotice({ kind: "success", text: result.data?.status === "stale"
        ? "Application blocked: the canonical field changed after the proposal was submitted. The proposal is marked stale."
        : "The approved field value was applied with provenance and a canonical change event." });
    } catch (error) {
      setNotice({ kind: "error", text: error instanceof Error ? error.message : "Could not apply proposal." });
    } finally {
      setBusy(false);
    }
  }

  async function applyFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setNotice(null);
    try {
      await load(status, kind, query);
    } catch (error) {
      setNotice({ kind: "error", text: error instanceof Error ? error.message : "Could not apply filters." });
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
              <ShieldCheck className="size-3.5" /> CANONICAL FIELD GOVERNANCE
            </div>
            <h1 className="mt-2 text-xl font-semibold tracking-tight text-zinc-100">Official field proposals</h1>
            <p className="mt-1 max-w-3xl text-[11px] leading-relaxed text-zinc-500">
              Convert an accepted official-page snapshot into a field-level proposal. The proposed value is taken directly from extracted metadata; no free-form field value is accepted.
            </p>
          </div>
          <div className="rounded-lg border border-white/[0.07] bg-white/[0.025] px-3 py-2 text-[9px] text-zinc-500">
            Submit → independent review → independent apply
          </div>
        </div>

        <div className="mt-4 grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto]">
          <label className="block text-[9px] font-semibold uppercase tracking-[0.12em] text-zinc-500">
            Server review token
            <input type="password" autoComplete="off" value={token} onChange={(event) => setToken(event.target.value)} placeholder="GIA_REVIEW_TOKEN" className={inputClass + " mt-1.5"} />
          </label>
          <div className="flex items-end">
            <button type="button" onClick={connect} disabled={busy || !token} className={buttonClass}>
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
          <section className="rounded-xl border border-white/[0.07] bg-[#101013] p-4 sm:p-5">
            <div className="mb-3 flex items-center justify-between gap-3">
              <div>
                <h2 className="text-[12px] font-semibold text-zinc-200">Create from accepted page</h2>
                <p className="mt-1 text-[9px] text-zinc-600">Open this page from an accepted snapshot or paste its snapshot UUID.</p>
              </div>
              <FileCheck2 className="size-4 text-zinc-600" />
            </div>
            <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto]">
              <input value={candidateId} onChange={(event) => setCandidateId(event.target.value)} className={inputClass} placeholder="Accepted official page snapshot UUID" />
              <button type="button" disabled={busy || !candidateId.trim()} className={buttonClass} onClick={() => { setBusy(true); setNotice(null); void loadSnapshot().catch((error) => setNotice({ kind: "error", text: error instanceof Error ? error.message : "Could not load accepted snapshot." })).finally(() => setBusy(false)); }}>
                Load snapshot
              </button>
            </div>
            {snapshot && (
              <div className="mt-4 grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,0.8fr)]">
                <div className="rounded-lg border border-white/[0.06] bg-[#0b0b0e] p-3">
                  <div className="text-[9px] font-semibold text-zinc-200">{snapshot.entityName} · {snapshot.sourceName}</div>
                  <div className="mt-2 text-[11px] text-zinc-300">{snapshot.pageTitle ?? "No page title"}</div>
                  <p className="mt-1 text-[10px] leading-relaxed text-zinc-500">{snapshot.description ?? "No description metadata."}</p>
                  <div className="mt-3 break-all text-[9px] text-zinc-600">Snapshot: {snapshot.candidateId}</div>
                  <div className="mt-1 break-all text-[9px] text-zinc-600">Evidence: {snapshot.evidenceRecordId}</div>
                  {safeHttpsUrl(snapshot.evidenceUrl) && <a href={safeHttpsUrl(snapshot.evidenceUrl) as string} target="_blank" rel="noreferrer" className="mt-2 inline-flex items-center gap-1 text-[9px] text-sky-300/80">Open official page <ExternalLink className="size-3" /></a>}
                </div>
                <form onSubmit={createProposal} className="space-y-3 rounded-lg border border-white/[0.06] bg-[#0b0b0e] p-3">
                  <div className="text-[9px] font-semibold uppercase tracking-wider text-zinc-500">Propose one canonical field</div>
                  <label className="block text-[9px] font-semibold uppercase tracking-[0.12em] text-zinc-500">
                    Field
                    <select value={fieldPath} onChange={(event) => setFieldPath(event.target.value)} className={inputClass + " mt-1.5"} required>
                      {snapshot.fields.map((field) => <option key={field.fieldPath} value={field.fieldPath}>{fieldLabels[field.fieldPath] ?? field.fieldPath}</option>)}
                    </select>
                  </label>
                  {selectedField && (
                    <div className="space-y-2 rounded-md bg-white/[0.025] p-2.5">
                      <div className="text-[8px] uppercase tracking-wider text-zinc-600">Current value</div>
                      <div className="break-words text-[10px] text-zinc-400">{selectedField.currentValue ?? "Not set"}</div>
                      <div className="text-[8px] uppercase tracking-wider text-zinc-600">Proposed source value</div>
                      <div className="break-words text-[10px] text-sky-200/90">{selectedField.proposedValue}</div>
                    </div>
                  )}
                  <label className="block text-[9px] font-semibold uppercase tracking-[0.12em] text-zinc-500">
                    Submitter label
                    <input value={submitterLabel} onChange={(event) => setSubmitterLabel(event.target.value)} maxLength={120} className={inputClass + " mt-1.5"} placeholder="Self-declared submitter label" required />
                  </label>
                  <label className="block text-[9px] font-semibold uppercase tracking-[0.12em] text-zinc-500">
                    Submission rationale
                    <textarea rows={2} value={submitterRationale} onChange={(event) => setSubmitterRationale(event.target.value)} minLength={8} maxLength={2000} className={inputClass + " mt-1.5"} placeholder="Explain why this page metadata represents the selected canonical field." required />
                  </label>
                  <button type="submit" disabled={busy || !selectedField || !submitterLabel.trim() || submitterRationale.trim().length < 8} className={buttonClass}>
                    <Clock3 className="size-3.5" /> Stage proposal
                  </button>
                </form>
              </div>
            )}
          </section>

          <section className="rounded-xl border border-white/[0.07] bg-[#101013] p-4">
            <form onSubmit={applyFilters} className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_170px_170px_auto_auto] lg:items-end">
              <label className="block text-[9px] font-semibold uppercase tracking-[0.12em] text-zinc-500">
                Search
                <div className="relative mt-1.5">
                  <Search className="absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-zinc-600" />
                  <input value={query} onChange={(event) => setQuery(event.target.value)} className={inputClass + " pl-9"} placeholder="Entity, field, source or page URL" />
                </div>
              </label>
              <label className="block text-[9px] font-semibold uppercase tracking-[0.12em] text-zinc-500">
                Proposal status
                <select value={status} onChange={(event) => setStatus(event.target.value as Status | "all")} className={inputClass + " mt-1.5"}>
                  <option value="pending_review">Pending review</option>
                  <option value="approved">Approved</option>
                  <option value="rejected">Rejected</option>
                  <option value="applied">Applied</option>
                  <option value="stale">Stale</option>
                  <option value="all">All</option>
                </select>
              </label>
              <label className="block text-[9px] font-semibold uppercase tracking-[0.12em] text-zinc-500">
                Entity type
                <select value={kind} onChange={(event) => setKind(event.target.value as EntityKind | "all")} className={inputClass + " mt-1.5"}>
                  <option value="all">All</option>
                  <option value="organization_unit">Studios / publishers</option>
                  <option value="game">Games</option>
                </select>
              </label>
              <button type="submit" disabled={busy} className={buttonClass}>Apply filters</button>
              <button type="button" onClick={refresh} disabled={busy} className={buttonClass}><RefreshCw className="size-3.5" /> Refresh</button>
            </form>
            <div className="mt-3 text-[9px] text-zinc-600">
              {pagination ? pagination.total.toLocaleString("en") + " proposals · first page " + pagination.page : "Proposal queue"}
            </div>
          </section>

          <section className="grid gap-4 xl:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)]">
            <div className="space-y-2">
              {records.map((item) => (
                <button key={item.id} type="button" onClick={() => void selectProposal(item)}
                  className={`w-full rounded-xl border p-4 text-left transition ${selectedId === item.id ? "border-sky-400/25 bg-sky-400/[0.045]" : "border-white/[0.07] bg-[#101013] hover:border-white/[0.14]"}`}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-[9px] font-semibold uppercase tracking-[0.12em] text-zinc-600">{item.sourceName} · {item.entityKind === "game" ? "Game" : "Organization"}</div>
                    <span className={`rounded border px-2 py-1 text-[8px] uppercase ${statusClass(item.status)}`}>{item.status.replace("_", " ")}</span>
                  </div>
                  <div className="mt-2 text-[12px] font-semibold text-zinc-200">{item.entityName}</div>
                  <div className="mt-1 text-[9px] text-zinc-500">{fieldLabels[item.fieldPath] ?? item.fieldPath}</div>
                  <div className="mt-2 line-clamp-2 break-words text-[10px] text-sky-200/80">{item.proposedValue}</div>
                  <div className="mt-3 text-[8px] text-zinc-600">Submitted {formatDate(item.submittedAt)} · by {item.submittedByLabel}</div>
                </button>
              ))}
              {!records.length && <div className="rounded-xl border border-dashed border-white/[0.08] bg-[#101013] px-4 py-12 text-center text-[10px] text-zinc-600">No field proposals in this view.</div>}
            </div>

            <div className="space-y-4">
              {selected ? (
                <>
                  <article className="rounded-xl border border-white/[0.07] bg-[#101013] p-4 sm:p-5">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="text-[9px] font-semibold tracking-[0.12em] text-zinc-600">SELECTED FIELD PROPOSAL</div>
                        <h2 className="mt-1 text-sm font-semibold text-zinc-100">{selected.entityName}</h2>
                        <div className="mt-1 text-[10px] text-zinc-500">{fieldLabels[selected.fieldPath] ?? selected.fieldPath} · {selected.sourceName}</div>
                      </div>
                      <span className={`rounded border px-2 py-1 text-[9px] ${statusClass(selected.status)}`}>{selected.status.replace("_", " ")}</span>
                    </div>
                    <div className="mt-4 space-y-3 rounded-lg bg-white/[0.025] p-3">
                      <div>
                        <div className="text-[8px] uppercase tracking-wider text-zinc-600">Current value at submission</div>
                        <div className="mt-1 break-words text-[10px] text-zinc-400">{selected.currentValue ?? "Not set"}</div>
                      </div>
                      <div>
                        <div className="text-[8px] uppercase tracking-wider text-zinc-600">Proposed value</div>
                        <div className="mt-1 break-words text-[10px] text-sky-200/90">{selected.proposedValue}</div>
                      </div>
                      <div>
                        <div className="text-[8px] uppercase tracking-wider text-zinc-600">Evidence source</div>
                        {safeHttpsUrl(selected.evidenceUrl) ? <a href={safeHttpsUrl(selected.evidenceUrl) as string} target="_blank" rel="noreferrer" className="mt-1 inline-flex items-center gap-1 break-all text-[9px] text-sky-300/80">{selected.evidenceUrl} <ExternalLink className="size-3 shrink-0" /></a> : <div className="mt-1 break-all text-[9px] text-zinc-500">{selected.evidenceUrl}</div>}
                        <div className="mt-1 break-all font-mono text-[8px] text-zinc-600">Evidence {selected.evidenceRecordId}</div>
                      </div>
                      <div className="border-t border-white/[0.06] pt-2">
                        <div className="text-[8px] uppercase tracking-wider text-zinc-600">Submission</div>
                        <div className="mt-1 text-[9px] text-zinc-400">{selected.submittedByLabel} · {formatDate(selected.submittedAt)}</div>
                        <p className="mt-1 text-[10px] leading-relaxed text-zinc-500">{selected.submittedRationale}</p>
                      </div>
                    </div>

                    {selected.status === "pending_review" && (
                      <div className="mt-4 space-y-3">
                        <label className="block text-[9px] font-semibold uppercase tracking-[0.12em] text-zinc-500">
                          Independent reviewer label
                          <input value={reviewerLabel} onChange={(event) => setReviewerLabel(event.target.value)} maxLength={120} className={inputClass + " mt-1.5"} placeholder="Different from submitter label" />
                        </label>
                        <label className="block text-[9px] font-semibold uppercase tracking-[0.12em] text-zinc-500">
                          Review rationale
                          <textarea rows={2} value={reviewRationale} onChange={(event) => setReviewRationale(event.target.value)} minLength={8} maxLength={2000} className={inputClass + " mt-1.5"} placeholder="Verify the evidence and field mapping." />
                        </label>
                        <div className="flex flex-wrap gap-2">
                          <button type="button" onClick={() => void review("approved")} disabled={busy || !reviewerLabel.trim() || reviewRationale.trim().length < 8} className={buttonClass + " border-sky-500/20 text-sky-300"}>
                            <CheckCircle2 className="size-3.5" /> Approve proposal
                          </button>
                          <button type="button" onClick={() => void review("rejected")} disabled={busy || !reviewerLabel.trim() || reviewRationale.trim().length < 8} className={buttonClass + " border-red-500/20 text-red-300"}>
                            <XCircle className="size-3.5" /> Reject proposal
                          </button>
                        </div>
                      </div>
                    )}

                    {selected.status === "approved" && (
                      <div className="mt-4 space-y-3">
                        <div className="rounded-lg border border-sky-500/15 bg-sky-500/[0.04] p-3">
                          <div className="text-[9px] font-semibold text-sky-200">Approved by {selected.reviewedByLabel}</div>
                          <p className="mt-1 text-[10px] text-zinc-500">{selected.reviewRationale}</p>
                          <div className="mt-1 text-[8px] text-zinc-600">{formatDate(selected.reviewedAt)}</div>
                        </div>
                        <label className="block text-[9px] font-semibold uppercase tracking-[0.12em] text-zinc-500">
                          Independent applier label
                          <input value={applierLabel} onChange={(event) => setApplierLabel(event.target.value)} maxLength={120} className={inputClass + " mt-1.5"} placeholder="Different from submitter and reviewer" />
                        </label>
                        <label className="block text-[9px] font-semibold uppercase tracking-[0.12em] text-zinc-500">
                          Apply rationale
                          <textarea rows={2} value={applyRationale} onChange={(event) => setApplyRationale(event.target.value)} minLength={8} maxLength={2000} className={inputClass + " mt-1.5"} placeholder="Confirm the final field change." />
                        </label>
                        <button type="button" onClick={() => void applyProposal()} disabled={busy || !applierLabel.trim() || applyRationale.trim().length < 8} className={buttonClass + " border-emerald-500/20 text-emerald-300"}>
                          <CheckCircle2 className="size-3.5" /> Apply to canonical record
                        </button>
                        <p className="text-[9px] leading-relaxed text-zinc-600">Application rechecks the source policy and evidence, verifies that the field has not changed since submission, and writes field provenance plus a change event.</p>
                      </div>
                    )}

                    {selected.status === "rejected" && <div className="mt-4 rounded-lg border border-red-500/15 bg-red-500/[0.04] p-3 text-[10px] text-zinc-500">Rejected by {selected.reviewedByLabel}: {selected.reviewRationale}</div>}
                    {selected.status === "applied" && <div className="mt-4 rounded-lg border border-emerald-500/15 bg-emerald-500/[0.04] p-3 text-[10px] text-zinc-500">Applied by {selected.appliedByLabel} on {formatDate(selected.appliedAt)}. Canonical field provenance and change history were recorded.</div>}
                    {selected.status === "stale" && <div className="mt-4 rounded-lg border border-red-500/15 bg-red-500/[0.04] p-3 text-[10px] text-zinc-500">This proposal became stale because the canonical field changed after submission. Create a new proposal from a recent accepted page snapshot.</div>}
                  </article>
                </>
              ) : (
                <div className="rounded-xl border border-dashed border-white/[0.08] bg-[#101013] p-10 text-center text-[10px] text-zinc-600">Select a field proposal to inspect its evidence and history.</div>
              )}

              <article className="rounded-xl border border-white/[0.07] bg-[#101013] p-4">
                <div className="mb-3 flex items-center gap-2">
                  <History className="size-3.5 text-zinc-500" />
                  <h3 className="text-[11px] font-semibold text-zinc-300">Proposal audit history</h3>
                </div>
                <div className="space-y-2">
                  {events.map((event) => (
                    <div key={event.id} className="rounded-lg border border-white/[0.06] bg-[#0c0c0f] p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[9px] font-semibold text-zinc-300">{event.action}</span>
                        <span className="text-[8px] text-zinc-600">{formatDate(event.createdAt)}</span>
                      </div>
                      <div className="mt-1 text-[9px] text-zinc-500">{event.actorLabel}</div>
                      <p className="mt-1 text-[10px] leading-relaxed text-zinc-400">{event.rationale}</p>
                    </div>
                  ))}
                  {!events.length && <div className="text-[9px] text-zinc-600">No history available.</div>}
                </div>
              </article>
            </div>
          </section>
        </>
      )}
    </div>
  );
}

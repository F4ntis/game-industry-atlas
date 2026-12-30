"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import {
  AlertCircle,
  CheckCircle2,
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

type Status = "pending" | "accepted" | "rejected";
type EntityKind = "organization_unit" | "game";

type Candidate = {
  id: string;
  sourceId: string;
  sourceName: string;
  entityKind: EntityKind;
  entityId: string;
  entityName: string;
  pageUrl: string;
  canonicalUrl: string | null;
  title: string | null;
  description: string | null;
  publishedAt: string | null;
  modifiedAt: string | null;
  contentSha256: string;
  evidenceRecordId: string;
  evidenceRightsStatus: string;
  reviewStatus: Status;
  reviewNote: string | null;
  reviewedByLabel: string | null;
  reviewedAt: string | null;
  firstSeenAt: string;
  lastSeenAt: string;
};

type Event = {
  id: string;
  candidateId: string;
  action: "staged" | "refreshed" | "accepted" | "rejected";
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

function formatDate(value: string | null) {
  if (!value) return "Not recorded";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Not recorded"
    : new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" }).format(date);
}

function safeHttpsUrl(value: string): string | null {
  try {
    const url = new URL(value);
    if (url.protocol === "https:" && !url.username && !url.password) return url.toString();
  } catch { /* Invalid external URL stays a non-link label. */ }
  return null;
}

function statusClass(status: Status) {
  if (status === "accepted") return "border-emerald-500/20 bg-emerald-500/[0.06] text-emerald-300";
  if (status === "rejected") return "border-red-500/20 bg-red-500/[0.06] text-red-300";
  return "border-amber-500/20 bg-amber-500/[0.06] text-amber-300";
}

export function OfficialPageReview() {
  const [token, setToken] = useState("");
  const [connected, setConnected] = useState(false);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<Status | "all">("pending");
  const [kind, setKind] = useState<EntityKind | "all">("all");
  const [query, setQuery] = useState("");
  const [records, setRecords] = useState<Candidate[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [events, setEvents] = useState<Event[]>([]);
  const [reviewerLabel, setReviewerLabel] = useState("");
  const [rationale, setRationale] = useState("");
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState<ApiResult<Candidate[]>["pagination"]>();
  const [notice, setNotice] = useState<{ kind: "success" | "error"; text: string } | null>(null);

  const selected = records.find((item) => item.id === selectedId) ?? null;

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
    if (!response.ok) throw new Error(payload.message ?? "The official page review request failed.");
    return payload;
  }

  async function load(preferredId?: string, nextPage = page, nextStatus = status, nextKind = kind, nextQuery = query) {
    const params = new URLSearchParams({
      status: nextStatus,
      kind: nextKind,
      page: String(nextPage),
      pageSize: "20",
      q: nextQuery,
    });
    const result = await request<Candidate[]>("/api/official-page-review?" + params.toString());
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
      const history = await request<Event[]>(
        "/api/official-page-review?lookup=events&candidateId=" + encodeURIComponent(nextId),
      );
      setEvents(history.data ?? []);
    } else {
      setEvents([]);
    }
    setConnected(true);
  }

  async function connect() {
    setBusy(true);
    setNotice(null);
    try {
      await load();
      setNotice({ kind: "success", text: "Official page review queue loaded. The token remains in page memory only." });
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
    } catch (error) {
      setNotice({ kind: "error", text: error instanceof Error ? error.message : "Refresh failed." });
    } finally {
      setBusy(false);
    }
  }

  async function selectCandidate(candidate: Candidate) {
    setSelectedId(candidate.id);
    try {
      const result = await request<Event[]>(
        "/api/official-page-review?lookup=events&candidateId=" + encodeURIComponent(candidate.id),
      );
      setEvents(result.data ?? []);
    } catch (error) {
      setNotice({ kind: "error", text: error instanceof Error ? error.message : "Could not load review history." });
    }
  }

  async function review(decision: "accepted" | "rejected") {
    if (!selected) return;
    setBusy(true);
    setNotice(null);
    try {
      await request("/api/official-page-review", "PATCH", {
        action: "review",
        candidateId: selected.id,
        decision,
        reviewerLabel,
        rationale,
      });
      setRationale("");
      await load(selected.id);
      setNotice({
        kind: "success",
        text: decision === "accepted"
          ? "Page snapshot accepted. Its metadata-only evidence is now eligible for separately reviewed field drafts."
          : "Page snapshot rejected. It remains in the private audit history.",
      });
    } catch (error) {
      setNotice({ kind: "error", text: error instanceof Error ? error.message : "Review failed." });
    } finally {
      setBusy(false);
    }
  }

  async function applyFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPage(1);
    setBusy(true);
    setNotice(null);
    try {
      await load(undefined, 1, status, kind, query);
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
              <ShieldCheck className="size-3.5" /> FIRST-PARTY SOURCE REVIEW
            </div>
            <h1 className="mt-2 text-xl font-semibold tracking-tight text-zinc-100">Official page review</h1>
            <p className="mt-1 max-w-3xl text-[11px] leading-relaxed text-zinc-500">
              Inspect metadata snapshots from registered official websites. Acceptance changes evidence eligibility only; it does not edit or publish a canonical record.
            </p>
          </div>
          <div className="rounded-lg border border-white/[0.07] bg-white/[0.025] px-3 py-2 text-[9px] text-zinc-500">
            Human review required · no HTML body retained
          </div>
        </div>

        <div className="mt-4 grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto]">
          <label className="block text-[9px] font-semibold uppercase tracking-[0.12em] text-zinc-500">
            Server review token
            <input
              type="password"
              autoComplete="off"
              value={token}
              onChange={(event) => setToken(event.target.value)}
              placeholder="GIA_REVIEW_TOKEN"
              className={inputClass + " mt-1.5"}
            />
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
          <section className="rounded-xl border border-white/[0.07] bg-[#101013] p-4">
            <form onSubmit={applyFilters} className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_170px_170px_auto_auto] lg:items-end">
              <label className="block text-[9px] font-semibold uppercase tracking-[0.12em] text-zinc-500">
                Search
                <div className="relative mt-1.5">
                  <Search className="absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-zinc-600" />
                  <input value={query} onChange={(event) => setQuery(event.target.value)} className={inputClass + " pl-9"} placeholder="Page title, URL, source or game/studio" />
                </div>
              </label>
              <label className="block text-[9px] font-semibold uppercase tracking-[0.12em] text-zinc-500">
                Review status
                <select value={status} onChange={(event) => setStatus(event.target.value as Status | "all")} className={inputClass + " mt-1.5"}>
                  <option value="pending">Pending</option>
                  <option value="accepted">Accepted</option>
                  <option value="rejected">Rejected</option>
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
              <button type="submit" className={buttonClass} disabled={busy}>Apply filters</button>
              <button type="button" className={buttonClass} onClick={refresh} disabled={busy}>
                <RefreshCw className="size-3.5" /> Refresh
              </button>
            </form>
            <div className="mt-3 text-[9px] text-zinc-600">
              {pagination ? pagination.total.toLocaleString("en") + " snapshots · page " + pagination.page + " of " + pagination.totalPages : "Loading queue"}
            </div>
          </section>

          <section className="grid gap-4 xl:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)]">
            <div className="space-y-2">
              {records.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => selectCandidate(item)}
                  className={`w-full rounded-xl border p-4 text-left transition ${selectedId === item.id ? "border-sky-400/25 bg-sky-400/[0.045]" : "border-white/[0.07] bg-[#101013] hover:border-white/[0.14]"}`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-[9px] font-semibold uppercase tracking-[0.12em] text-zinc-600">{item.sourceName} · {item.entityKind === "game" ? "Game" : "Organization"}</div>
                    <span className={`rounded border px-2 py-1 text-[8px] uppercase ${statusClass(item.reviewStatus)}`}>{item.reviewStatus}</span>
                  </div>
                  <div className="mt-2 text-[13px] font-semibold text-zinc-200">{item.title ?? item.entityName}</div>
                  <div className="mt-1 text-[10px] text-zinc-500">Entity: {item.entityName}</div>
                  {item.description && <p className="mt-2 line-clamp-2 text-[10px] leading-relaxed text-zinc-500">{item.description}</p>}
                  <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-[9px] text-zinc-600">
                    <span>Last observed {formatDate(item.lastSeenAt)}</span>
                    <span>Evidence rights: {item.evidenceRightsStatus}</span>
                  </div>
                </button>
              ))}
              {!records.length && (
                <div className="rounded-xl border border-dashed border-white/[0.08] bg-[#101013] px-4 py-12 text-center">
                  <FileCheck2 className="mx-auto size-5 text-zinc-600" />
                  <div className="mt-3 text-[11px] font-medium text-zinc-300">No page observations in this view</div>
                  <p className="mt-1 text-[10px] text-zinc-600">Run the official-site preview/stage command for a reviewed source to add metadata snapshots.</p>
                </div>
              )}
              {pagination && pagination.totalPages > 1 && (
                <div className="flex items-center justify-between rounded-lg border border-white/[0.07] bg-[#101013] px-3 py-2">
                  <button type="button" className={buttonClass} disabled={busy || page <= 1} onClick={() => { const nextPage = page - 1; setPage(nextPage); setBusy(true); void load(undefined, nextPage).catch((error) => setNotice({ kind: "error", text: error instanceof Error ? error.message : "Could not load previous page." })).finally(() => setBusy(false)); }}>Previous</button>
                  <span className="text-[9px] text-zinc-600">Page {page} / {pagination.totalPages}</span>
                  <button type="button" className={buttonClass} disabled={busy || page >= pagination.totalPages} onClick={() => { const nextPage = page + 1; setPage(nextPage); setBusy(true); void load(undefined, nextPage).catch((error) => setNotice({ kind: "error", text: error instanceof Error ? error.message : "Could not load next page." })).finally(() => setBusy(false)); }}>Next</button>
                </div>
              )}
            </div>

            <div className="space-y-4">
              {selected ? (
                <>
                  <article className="rounded-xl border border-white/[0.07] bg-[#101013] p-4 sm:p-5">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="text-[9px] font-semibold tracking-[0.12em] text-zinc-600">SELECTED SNAPSHOT</div>
                        <h2 className="mt-1 text-sm font-semibold text-zinc-100">{selected.title ?? "Page title not supplied"}</h2>
                        <div className="mt-1 text-[10px] text-zinc-500">{selected.entityName} · {selected.sourceName}</div>
                      </div>
                      <span className={`rounded border px-2 py-1 text-[9px] ${statusClass(selected.reviewStatus)}`}>{selected.reviewStatus}</span>
                    </div>
                    <div className="mt-4 space-y-2 rounded-lg bg-white/[0.025] p-3">
                      <div className="text-[8px] uppercase tracking-wider text-zinc-600">Page URL</div>
                      {safeHttpsUrl(selected.pageUrl) ? (
                        <a href={safeHttpsUrl(selected.pageUrl) as string} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 break-all text-[10px] text-sky-300/80 hover:text-sky-200">
                          {selected.pageUrl} <ExternalLink className="size-3 shrink-0" />
                        </a>
                      ) : <div className="break-all text-[10px] text-zinc-400">{selected.pageUrl}</div>}
                      <div className="pt-2 text-[8px] uppercase tracking-wider text-zinc-600">Description</div>
                      <p className="text-[10px] leading-relaxed text-zinc-400">{selected.description ?? "No description metadata."}</p>
                      <div className="grid gap-2 pt-2 sm:grid-cols-2">
                        <div><div className="text-[8px] uppercase tracking-wider text-zinc-600">Published</div><div className="mt-1 text-[10px] text-zinc-300">{formatDate(selected.publishedAt)}</div></div>
                        <div><div className="text-[8px] uppercase tracking-wider text-zinc-600">Modified</div><div className="mt-1 text-[10px] text-zinc-300">{formatDate(selected.modifiedAt)}</div></div>
                      </div>
                      <div className="pt-2 text-[8px] uppercase tracking-wider text-zinc-600">Content hash</div>
                      <div className="break-all font-mono text-[8px] text-zinc-500">{selected.contentSha256}</div>
                      <div className="pt-1 text-[8px] uppercase tracking-wider text-zinc-600">Evidence record</div>
                      <div className="break-all font-mono text-[8px] text-zinc-500">{selected.evidenceRecordId} · {selected.evidenceRightsStatus}</div>
                    </div>
                    {selected.reviewStatus === "accepted" && (
                      <div className="mt-4">
                        <Link
                          href={`/field-proposals?candidateId=${encodeURIComponent(selected.id)}`}
                          className={buttonClass + " border-sky-500/20 text-sky-300"}
                        >
                          <FileCheck2 className="size-3.5" /> Prepare canonical field proposal
                        </Link>
                        <p className="mt-2 text-[9px] leading-relaxed text-zinc-600">
                          Only title, description and official URL metadata are eligible. Submission, independent review and application remain separate steps.
                        </p>
                      </div>
                    )}
                    {selected.reviewStatus === "pending" ? (
                      <div className="mt-4 space-y-3">
                        <label className="block text-[9px] font-semibold uppercase tracking-[0.12em] text-zinc-500">
                          Reviewer label
                          <input value={reviewerLabel} onChange={(event) => setReviewerLabel(event.target.value)} maxLength={120} className={inputClass + " mt-1.5"} placeholder="Self-declared reviewer label" />
                        </label>
                        <label className="block text-[9px] font-semibold uppercase tracking-[0.12em] text-zinc-500">
                          Review rationale
                          <textarea rows={3} value={rationale} onChange={(event) => setRationale(event.target.value)} minLength={8} maxLength={2000} className={inputClass + " mt-1.5"} placeholder="Explain what the page proves and why it is relevant." />
                        </label>
                        <div className="flex flex-wrap gap-2">
                          <button type="button" onClick={() => review("accepted")} disabled={busy || !reviewerLabel.trim() || rationale.trim().length < 8} className={buttonClass + " border-emerald-500/20 text-emerald-300"}>
                            {busy ? <LoaderCircle className="size-3.5 animate-spin" /> : <CheckCircle2 className="size-3.5" />}
                            Accept evidence
                          </button>
                          <button type="button" onClick={() => review("rejected")} disabled={busy || !reviewerLabel.trim() || rationale.trim().length < 8} className={buttonClass + " border-red-500/20 text-red-300"}>
                            <XCircle className="size-3.5" /> Reject snapshot
                          </button>
                        </div>
                        <p className="text-[9px] leading-relaxed text-zinc-600">Accepting marks this single metadata snapshot&apos;s evidence as allowed. It does not update the canonical game/studio fields or publish an entity.</p>
                      </div>
                    ) : (
                      <div className="mt-4 rounded-lg border border-white/[0.06] bg-white/[0.025] p-3">
                        <div className="text-[9px] font-semibold text-zinc-300">Decision by {selected.reviewedByLabel}</div>
                        <p className="mt-1 text-[10px] leading-relaxed text-zinc-500">{selected.reviewNote}</p>
                        <div className="mt-1 text-[8px] text-zinc-600">{formatDate(selected.reviewedAt)}</div>
                      </div>
                    )}
                  </article>
                </>
              ) : (
                <div className="rounded-xl border border-dashed border-white/[0.08] bg-[#101013] p-10 text-center text-[10px] text-zinc-600">Select a page snapshot to inspect its evidence and history.</div>
              )}

              <article className="rounded-xl border border-white/[0.07] bg-[#101013] p-4">
                <div className="mb-3 flex items-center gap-2">
                  <History className="size-3.5 text-zinc-500" />
                  <h3 className="text-[11px] font-semibold text-zinc-300">Decision history</h3>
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

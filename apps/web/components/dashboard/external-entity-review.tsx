"use client";

import { useCallback, useState, type FormEvent } from "react";
import {
  CheckCircle2,
  CircleAlert,
  Database,
  ExternalLink,
  LoaderCircle,
  LockKeyhole,
  Search,
  ShieldCheck,
  XCircle,
} from "lucide-react";

type EntityKind = "game" | "organization_unit";
type ReviewStatus = "pending" | "approved" | "rejected" | "duplicate" | "all";
type Decision = Exclude<ReviewStatus, "pending" | "all">;

type Candidate = {
  id: string;
  entityKind: EntityKind;
  sourceExternalId: string;
  sourceUrl: string;
  canonicalName: string;
  candidateData: Record<string, unknown>;
  candidateSha256: string;
  reviewStatus: Exclude<ReviewStatus, "all">;
  reviewNote: string | null;
  reviewedByLabel: string | null;
  firstSeenAt: string;
  lastSeenAt: string;
  reviewedAt: string | null;
  firstSeenIngestionRunId: string;
  lastSeenIngestionRunId: string;
  sourceDisplayName: string;
  licenseName: string | null;
  redistributionStatus: string;
  sourceEnabled: boolean;
  sourcePolicyReviewed: boolean;
  evidenceRightsStatus: string;
  evidenceObservedAt: string;
  resolvedGameId: string | null;
  resolvedGameTitle: string | null;
  resolvedOrganizationUnitId: string | null;
  resolvedOrganizationName: string | null;
};

type ApiResponse<T> = {
  data?: T;
  pagination?: { page: number; pageSize: number; total: number; totalPages: number };
  message?: string;
};

const statusOptions: Array<{ value: ReviewStatus; label: string }> = [
  { value: "pending", label: "Pending" },
  { value: "approved", label: "Approved" },
  { value: "rejected", label: "Rejected" },
  { value: "duplicate", label: "Duplicates" },
  { value: "all", label: "All" },
];

function formatDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Unknown";
  return new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" }).format(date);
}

function safeIgdbUrl(value: string): string | null {
  try {
    const url = new URL(value);
    if (
      url.protocol === "https:" &&
      url.hostname === "www.igdb.com" &&
      !url.username &&
      !url.password &&
      !url.search &&
      !url.hash &&
      /^\/(games|companies)\/[a-z0-9-]+$/.test(url.pathname)
    ) {
      return url.toString();
    }
  } catch {
    return null;
  }
  return null;
}

function metadataPreview(candidate: Candidate): string {
  try {
    return JSON.stringify(candidate.candidateData, null, 2).slice(0, 3_000);
  } catch {
    return "Candidate metadata is unavailable.";
  }
}

function statusClass(status: Candidate["reviewStatus"]) {
  if (status === "approved") return "border-emerald-500/20 bg-emerald-500/[0.05] text-emerald-300/80";
  if (status === "rejected") return "border-red-500/20 bg-red-500/[0.05] text-red-300/80";
  if (status === "duplicate") return "border-amber-500/20 bg-amber-500/[0.05] text-amber-300/80";
  return "border-white/[0.1] bg-white/[0.025] text-zinc-400";
}

export function ExternalEntityReview() {
  const [draftToken, setDraftToken] = useState("");
  const [token, setToken] = useState("");
  const [reviewerLabel, setReviewerLabel] = useState("");
  const [connected, setConnected] = useState(false);
  const [status, setStatus] = useState<ReviewStatus>("pending");
  const [kind, setKind] = useState<"all" | EntityKind>("all");
  const [query, setQuery] = useState("");
  const [appliedQuery, setAppliedQuery] = useState("");
  const [items, setItems] = useState<Candidate[]>([]);
  const [pagination, setPagination] = useState({ page: 1, pageSize: 20, total: 0, totalPages: 0 });
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadCandidates = useCallback(async (
    activeToken: string,
    activeStatus: ReviewStatus,
    activeKind: "all" | EntityKind,
    search: string,
    page = 1,
  ) => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        status: activeStatus,
        kind: activeKind,
        page: String(page),
        pageSize: "20",
      });
      if (search.trim()) params.set("q", search.trim());

      const response = await fetch("/api/external-entity-review?" + params.toString(), {
        headers: { Authorization: "Bearer " + activeToken },
        cache: "no-store",
      });
      const payload = await response.json() as ApiResponse<Candidate[]>;
      if (!response.ok) throw new Error(payload.message ?? "The external candidate inbox could not be loaded.");

      setItems(payload.data ?? []);
      setPagination(payload.pagination ?? { page: 1, pageSize: 20, total: 0, totalPages: 0 });
      setConnected(true);
      setToken(activeToken);
    } catch (loadError) {
      setConnected(false);
      setError(loadError instanceof Error ? loadError.message : "The external candidate inbox could not be loaded.");
    } finally {
      setLoading(false);
    }
  }, []);

  async function connect(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextToken = draftToken.trim();
    if (nextToken.length < 32) {
      setError("Enter the server review token (at least 32 characters).");
      return;
    }
    await loadCandidates(nextToken, status, kind, appliedQuery, 1);
  }

  function disconnect() {
    setConnected(false);
    setDraftToken("");
    setToken("");
    setReviewerLabel("");
    setItems([]);
    setPagination({ page: 1, pageSize: 20, total: 0, totalPages: 0 });
    setNotes({});
    setError(null);
    setNotice(null);
  }

  async function applySearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextQuery = query.trim();
    setAppliedQuery(nextQuery);
    await loadCandidates(token, status, kind, nextQuery, 1);
  }

  async function decide(candidate: Candidate, reviewStatus: Decision) {
    if (!reviewerLabel.trim() || reviewerLabel.trim().length > 120) {
      setError("Enter a self-declared reviewer label of 1–120 characters before reviewing a candidate.");
      return;
    }
    setBusyId(candidate.id);
    setError(null);
    setNotice(null);
    try {
      const response = await fetch("/api/external-entity-review", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + token,
        },
        body: JSON.stringify({
          candidateId: candidate.id,
          reviewStatus,
          reviewerLabel: reviewerLabel.trim(),
          reviewNote: notes[candidate.id]?.trim() || null,
        }),
      });
      const payload = await response.json() as ApiResponse<{
        id: string;
        reviewStatus: Decision;
        reviewerLabel: string;
      }>;
      if (!response.ok) throw new Error(payload.message ?? "The external candidate review could not be saved.");

      const actionLabel = reviewStatus === "approved" ? "approved for internal research" : reviewStatus;
      setNotice(candidate.canonicalName + " was " + actionLabel + ". No canonical or public record was created.");
      setNotes((current) => {
        const next = { ...current };
        delete next[candidate.id];
        return next;
      });
      await loadCandidates(token, status, kind, appliedQuery, pagination.page);
    } catch (decisionError) {
      setError(decisionError instanceof Error ? decisionError.message : "The external candidate review could not be saved.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <main className="mx-auto w-full max-w-[1240px] space-y-6 p-4 pb-12 md:p-8">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-[10px] font-semibold tracking-[0.18em] text-zinc-500">
            <Database className="size-3.5" /> SOURCE RESEARCH
          </div>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-white">External entity review</h1>
          <p className="mt-2 max-w-3xl text-sm leading-relaxed text-zinc-500">
            Review IGDB game and company discovery candidates. These records are research leads, not first-party facts; approving one does not create or publish a canonical game or organization.
          </p>
        </div>
        {connected ? (
          <button type="button" onClick={disconnect} className="h-9 rounded-lg border border-white/10 px-3 text-xs text-zinc-400 hover:bg-white/[0.04] hover:text-white">
            Disconnect
          </button>
        ) : null}
      </header>

      {error ? (
        <div role="alert" className="flex items-start gap-2 rounded-xl border border-red-500/20 bg-red-500/[0.06] px-4 py-3 text-xs text-red-200/90">
          <CircleAlert className="mt-0.5 size-4 shrink-0" /> {error}
        </div>
      ) : null}
      {notice ? (
        <div role="status" className="flex items-start gap-2 rounded-xl border border-emerald-500/20 bg-emerald-500/[0.05] px-4 py-3 text-xs text-emerald-200/90">
          <CheckCircle2 className="mt-0.5 size-4 shrink-0" /> {notice}
        </div>
      ) : null}

      {!connected ? (
        <section className="rounded-2xl border border-white/[0.08] bg-[#101014] p-5">
          <div className="flex items-center gap-2 text-sm font-medium text-white">
            <LockKeyhole className="size-4 text-zinc-500" /> Connect to the review server
          </div>
          <p className="mt-1 text-xs leading-relaxed text-zinc-500">
            The token stays in component memory. It is not stored in local storage, cookies or the URL.
          </p>
          <form onSubmit={connect} className="mt-4 flex max-w-2xl flex-wrap gap-2">
            <input
              type="password"
              autoComplete="off"
              value={draftToken}
              onChange={(event) => setDraftToken(event.target.value)}
              placeholder="Server review token"
              className="h-10 min-w-[240px] flex-1 rounded-lg border border-white/[0.08] bg-[#08080b] px-3 text-xs text-zinc-200 outline-none placeholder:text-zinc-700 focus:border-white/20"
            />
            <button type="submit" disabled={loading} className="inline-flex h-10 items-center gap-2 rounded-lg bg-white px-4 text-xs font-semibold text-black disabled:opacity-50">
              {loading ? <LoaderCircle className="size-3.5 animate-spin" /> : null} Connect
            </button>
          </form>
        </section>
      ) : (
        <>
          <section className="rounded-2xl border border-white/[0.08] bg-[#101014] p-4 md:p-5">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div className="flex flex-wrap gap-3">
                <label className="space-y-1.5 text-[10px] text-zinc-500">
                  Review status
                  <select value={status} onChange={(event) => {
                    const nextStatus = event.target.value as ReviewStatus;
                    setStatus(nextStatus);
                    void loadCandidates(token, nextStatus, kind, appliedQuery, 1);
                  }} className="block h-9 min-w-32 rounded-lg border border-white/[0.08] bg-[#08080b] px-3 text-xs text-zinc-200 outline-none">
                    {statusOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                  </select>
                </label>
                <label className="space-y-1.5 text-[10px] text-zinc-500">
                  Entity kind
                  <select value={kind} onChange={(event) => {
                    const nextKind = event.target.value as "all" | EntityKind;
                    setKind(nextKind);
                    void loadCandidates(token, status, nextKind, appliedQuery, 1);
                  }} className="block h-9 min-w-36 rounded-lg border border-white/[0.08] bg-[#08080b] px-3 text-xs text-zinc-200 outline-none">
                    <option value="all">Games and companies</option>
                    <option value="game">Games</option>
                    <option value="organization_unit">Companies</option>
                  </select>
                </label>
              </div>
              <form onSubmit={applySearch} className="flex min-w-[240px] flex-1 gap-2 md:max-w-md">
                <div className="relative min-w-0 flex-1">
                  <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-zinc-600" />
                  <input value={query} onChange={(event) => setQuery(event.target.value)} maxLength={100} placeholder="Search title or IGDB ID…" className="h-9 w-full rounded-lg border border-white/[0.08] bg-[#08080b] pl-9 pr-3 text-xs text-zinc-200 outline-none focus:border-white/20" />
                </div>
                <button type="submit" disabled={loading} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/[0.1] px-3 text-[10px] text-zinc-300 hover:bg-white/[0.04] disabled:opacity-40">
                  {loading ? <LoaderCircle className="size-3 animate-spin" /> : <Search className="size-3" />} Search
                </button>
              </form>
            </div>
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.05] pt-3">
              <div className="text-[10px] text-zinc-500">
                {pagination.total} candidates · page {pagination.page} of {Math.max(1, pagination.totalPages)}
              </div>
              <label className="flex items-center gap-2 text-[10px] text-zinc-500">
                Reviewer label (self-declared)
                <input value={reviewerLabel} onChange={(event) => setReviewerLabel(event.target.value)} maxLength={120} placeholder="Reviewer display name" className="h-8 w-40 rounded-lg border border-white/[0.08] bg-[#08080b] px-2.5 text-[10px] text-zinc-300 outline-none focus:border-white/20" />
              </label>
            </div>
          </section>

          {items.length ? (
            <section className="space-y-3">
              {items.map((candidate) => {
                const pending = candidate.reviewStatus === "pending";
                const sourceUrl = safeIgdbUrl(candidate.sourceUrl);
                const metadata = metadataPreview(candidate);
                const rightsCleared = candidate.redistributionStatus === "allowed" &&
                  candidate.sourceEnabled && candidate.sourcePolicyReviewed &&
                  candidate.evidenceRightsStatus === "allowed";
                return (
                  <article key={candidate.id} className="rounded-2xl border border-white/[0.08] bg-[#101014] p-4 md:p-5">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-[9px] uppercase tracking-[0.15em] text-zinc-600">
                          <span>{candidate.entityKind === "game" ? "GAME CANDIDATE" : "COMPANY CANDIDATE"}</span>
                          <span>IGDB · {candidate.sourceExternalId}</span>
                        </div>
                        <h2 className="mt-1 truncate text-base font-semibold text-white">{candidate.canonicalName}</h2>
                      </div>
                      <span className={"rounded-full border px-2.5 py-1 text-[9px] uppercase tracking-wide " + statusClass(candidate.reviewStatus)}>
                        {candidate.reviewStatus}
                      </span>
                    </div>

                    <div className="mt-3 grid gap-2 text-[10px] text-zinc-500 sm:grid-cols-2 lg:grid-cols-4">
                      <div><span className="text-zinc-600">Source</span><p className="mt-0.5 text-zinc-300">{candidate.sourceDisplayName}</p></div>
                      <div><span className="text-zinc-600">Redistribution</span><p className="mt-0.5 text-zinc-300">{candidate.redistributionStatus}</p></div>
                      <div><span className="text-zinc-600">Evidence rights</span><p className="mt-0.5 text-zinc-300">{candidate.evidenceRightsStatus}</p></div>
                      <div><span className="text-zinc-600">Source policy reviewed</span><p className="mt-0.5 text-zinc-300">{candidate.sourceEnabled && candidate.sourcePolicyReviewed ? "Yes" : "No / disabled"}</p></div>
                    </div>

                    <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[10px] text-zinc-600">
                      <span>First seen {formatDate(candidate.firstSeenAt)}</span>
                      <span>Last seen {formatDate(candidate.lastSeenAt)}</span>
                      <span>Evidence observed {formatDate(candidate.evidenceObservedAt)}</span>
                      {candidate.licenseName ? <span>Terms/licence: {candidate.licenseName}</span> : null}
                    </div>

                    {sourceUrl ? (
                      <a href={sourceUrl} target="_blank" rel="noreferrer" className="mt-3 inline-flex items-center gap-1.5 break-all text-[10px] text-zinc-300 underline decoration-white/15 underline-offset-2 hover:text-white">
                        Open IGDB record <ExternalLink className="size-3 shrink-0" />
                      </a>
                    ) : (
                      <p className="mt-3 text-[10px] text-amber-300/70">The stored provider URL is not a safe IGDB link.</p>
                    )}

                    <details className="mt-3 rounded-lg border border-white/[0.06] bg-[#09090c]">
                      <summary className="cursor-pointer px-3 py-2 text-[10px] text-zinc-400">Normalized discovery metadata</summary>
                      <pre className="max-h-56 overflow-auto whitespace-pre-wrap break-words border-t border-white/[0.05] px-3 py-2 text-[9px] leading-relaxed text-zinc-500">{metadata}</pre>
                    </details>

                    {candidate.resolvedGameTitle || candidate.resolvedOrganizationName ? (
                      <div className="mt-3 rounded-lg border border-white/[0.06] bg-white/[0.02] px-3 py-2 text-[10px] text-zinc-400">
                        Linked to an existing canonical record: {candidate.resolvedGameTitle ?? candidate.resolvedOrganizationName}
                      </div>
                    ) : null}

                    {pending ? (
                      <>
                        <label className="mt-4 block space-y-1.5 text-[10px] text-zinc-500">
                          Review note (optional)
                          <textarea value={notes[candidate.id] ?? ""} onChange={(event) => setNotes((current) => ({ ...current, [candidate.id]: event.target.value }))} maxLength={1000} rows={2} placeholder="Record what was checked, or why this is a duplicate." className="w-full resize-y rounded-lg border border-white/[0.08] bg-[#08080b] px-3 py-2 text-xs text-zinc-200 outline-none focus:border-white/20" />
                        </label>
                        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                          <p className={"max-w-2xl text-[10px] leading-relaxed " + (rightsCleared ? "text-emerald-300/70" : "text-amber-300/70")}>
                            {rightsCleared
                              ? "Source and evidence are marked allowed. This decision still does not create or publish a canonical record."
                              : "Rights are conditional or not cleared. This decision only moderates the private research candidate; it grants no public redistribution permission."}
                          </p>
                          <div className="flex flex-wrap gap-2">
                            <button type="button" disabled={busyId === candidate.id || !reviewerLabel.trim()} onClick={() => void decide(candidate, "duplicate")} className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-amber-500/20 px-3 text-[10px] text-amber-200/80 disabled:opacity-40">
                              Mark duplicate
                            </button>
                            <button type="button" disabled={busyId === candidate.id || !reviewerLabel.trim()} onClick={() => void decide(candidate, "rejected")} className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-red-500/20 px-3 text-[10px] text-red-300/80 disabled:opacity-40">
                              {busyId === candidate.id ? <LoaderCircle className="size-3 animate-spin" /> : <XCircle className="size-3" />} Reject
                            </button>
                            <button type="button" disabled={busyId === candidate.id || !reviewerLabel.trim()} onClick={() => void decide(candidate, "approved")} className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-emerald-500/20 bg-emerald-500/[0.05] px-3 text-[10px] text-emerald-200/90 disabled:opacity-40">
                              {busyId === candidate.id ? <LoaderCircle className="size-3 animate-spin" /> : <ShieldCheck className="size-3" />} Approve research candidate
                            </button>
                          </div>
                        </div>
                      </>
                    ) : (
                      <div className="mt-3 border-t border-white/[0.05] pt-3 text-[10px] text-zinc-600">
                        Reviewed {candidate.reviewedAt ? formatDate(candidate.reviewedAt) : "at an unknown time"}.
                        {candidate.reviewedByLabel ? <span className="ml-1">by {candidate.reviewedByLabel} (self-declared).</span> : null}
                        {candidate.reviewNote ? <p className="mt-1 whitespace-pre-wrap text-zinc-500">{candidate.reviewNote}</p> : null}
                      </div>
                    )}
                  </article>
                );
              })}
            </section>
          ) : (
            <div className="rounded-2xl border border-dashed border-white/[0.1] bg-[#0d0d11] p-10 text-center">
              <Database className="mx-auto size-5 text-zinc-700" />
              <p className="mt-3 text-sm text-zinc-400">No {status === "all" ? "" : status + " "}external candidates found.</p>
              <p className="mt-1 text-[10px] text-zinc-600">IGDB staging is disabled until its source terms and redistribution policy are reviewed by a project maintainer.</p>
            </div>
          )}

          <div className="flex items-center justify-between gap-3">
            <button type="button" disabled={loading || pagination.page <= 1} onClick={() => void loadCandidates(token, status, kind, appliedQuery, pagination.page - 1)} className="h-9 rounded-lg border border-white/[0.08] px-3 text-xs text-zinc-300 disabled:opacity-40">
              Previous
            </button>
            <span className="text-[10px] text-zinc-600">{pagination.page} / {Math.max(1, pagination.totalPages)}</span>
            <button type="button" disabled={loading || pagination.page >= pagination.totalPages} onClick={() => void loadCandidates(token, status, kind, appliedQuery, pagination.page + 1)} className="h-9 rounded-lg border border-white/[0.08] px-3 text-xs text-zinc-300 disabled:opacity-40">
              Next
            </button>
          </div>
        </>
      )}
    </main>
  );
}

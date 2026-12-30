"use client";

import { useCallback, useState, type FormEvent } from "react";
import {
  ArrowDownRight,
  ArrowUpRight,
  Check,
  CheckCircle2,
  ExternalLink,
  LoaderCircle,
  LockKeyhole,
  LogOut,
  RotateCw,
  Search,
  ShieldCheck,
  X,
} from "lucide-react";

type ReviewStatus = "pending" | "approved" | "rejected" | "duplicate" | "all";
type Decision = Exclude<ReviewStatus, "pending" | "all">;

type Candidate = {
  id: string;
  sourceExternalId: string;
  sourceUrl: string;
  canonicalName: string;
  candidateRoles: Array<"developer" | "publisher">;
  candidateData: Record<string, unknown>;
  candidateSha256: string;
  reviewStatus: Exclude<ReviewStatus, "all">;
  reviewNote: string | null;
  resolvedOrganizationUnitId: string | null;
  firstSeenAt: string;
  lastSeenAt: string;
  reviewedAt: string | null;
  sourceDisplayName: string;
  licenseName: string | null;
  redistributionStatus: string;
  evidenceObservedAt: string;
  sourceEnabled: boolean;
  sourcePolicyReviewed: boolean;
  evidenceRightsStatus: string;
  publicationStatus: "not_published" | "published";
  publicationAction: "created" | "linked" | null;
  publishedOrganizationUnitId: string | null;
  publishedAt: string | null;
};

type OrganizationOption = { id: string; displayName: string; roles: string[]; slug: string | null; unitType: string; operatingStatus: string };
type OrganizationSearchResponse = { data?: OrganizationOption[]; message?: string };

type ApiResponse = {
  data?: Candidate[];
  pagination?: { page: number; pageSize: number; total: number; totalPages: number };
  error?: string;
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

function candidateClaim(candidate: Candidate, key: string) {
  const value = candidate.candidateData[key];
  return typeof value === "string" && value.trim() ? value : null;
}

export function ReviewInbox() {
  const [draftToken, setDraftToken] = useState("");
  const [token, setToken] = useState("");
  const [connected, setConnected] = useState(false);
  const [status, setStatus] = useState<ReviewStatus>("pending");
  const [query, setQuery] = useState("");
  const [appliedQuery, setAppliedQuery] = useState("");
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [pagination, setPagination] = useState({ page: 1, pageSize: 20, total: 0, totalPages: 0 });
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [organizationQueries, setOrganizationQueries] = useState<Record<string, string>>({});
  const [organizationResults, setOrganizationResults] = useState<Record<string, OrganizationOption[]>>({});
  const [selectedOrganizations, setSelectedOrganizations] = useState<Record<string, OrganizationOption>>({});
  const [searchingOrganizationId, setSearchingOrganizationId] = useState<string | null>(null);

  const loadCandidates = useCallback(async (activeToken: string, activeStatus: ReviewStatus, search: string, page = 1) => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ status: activeStatus, page: String(page), pageSize: "20" });
      if (search) params.set("q", search);
      const response = await fetch("/api/review-candidates?" + params.toString(), {
        headers: { Authorization: "Bearer " + activeToken },
        cache: "no-store",
      });
      const payload = await response.json() as ApiResponse;
      if (!response.ok) throw new Error(payload.message ?? "The review inbox could not be loaded.");
      setCandidates(payload.data ?? []);
      setPagination(payload.pagination ?? { page: 1, pageSize: 20, total: 0, totalPages: 0 });
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "The review inbox could not be loaded.");
      if (loadError instanceof Error && /token|required|unauthorized|access is not configured/i.test(loadError.message)) {
        setConnected(false);
        setToken("");
      }
    } finally {
      setLoading(false);
    }
  }, []);

  function connect(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = draftToken.trim();
    if (value.length < 32) {
      setError("Enter the review token configured on the server (at least 32 characters).");
      return;
    }
    setError(null);
    setNotice(null);
    setToken(value);
    setConnected(true);
    void loadCandidates(value, status, appliedQuery, 1);
  }

  function disconnect() {
    setConnected(false);
    setDraftToken("");
    setToken("");
    setCandidates([]);
    setPagination({ page: 1, pageSize: 20, total: 0, totalPages: 0 });
    setNotes({});
    setOrganizationQueries({});
    setOrganizationResults({});
    setSelectedOrganizations({});
    setSearchingOrganizationId(null);
    setError(null);
    setNotice(null);
  }

  async function searchExistingOrganizations(candidate: Candidate) {
    const query = organizationQueries[candidate.id]?.trim() ?? "";
    if (query.length < 2) {
      setError("Enter at least two characters to search existing organizations.");
      return;
    }
    setSearchingOrganizationId(candidate.id);
    setError(null);
    setOrganizationResults((current) => ({ ...current, [candidate.id]: [] }));
    setSelectedOrganizations((current) => {
      const next = { ...current };
      delete next[candidate.id];
      return next;
    });
    try {
      const results = await Promise.all(candidate.candidateRoles.map(async (role) => {
        const params = new URLSearchParams({ role, q: query, page: "1", pageSize: "10" });
        const response = await fetch("/api/organizations?" + params.toString(), { cache: "no-store" });
        const payload = await response.json() as OrganizationSearchResponse;
        if (!response.ok) throw new Error(payload.message ?? "The organization directory could not be searched.");
        return payload.data ?? [];
      }));
      const unique = new Map<string, OrganizationOption>();
      for (const result of results) for (const organization of result) unique.set(organization.id, organization);
      setOrganizationResults((current) => ({ ...current, [candidate.id]: [...unique.values()] }));
    } catch (searchError) {
      setError(searchError instanceof Error ? searchError.message : "The organization directory could not be searched.");
    } finally {
      setSearchingOrganizationId(null);
    }
  }

  async function decide(candidateId: string, reviewStatus: Decision) {
    const note = notes[candidateId]?.trim() ?? "";
    setBusyId(candidateId);
    setError(null);
    setNotice(null);
    try {
      const response = await fetch("/api/review-candidates", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + token,
        },
        body: JSON.stringify({
          candidateId,
          reviewStatus,
          reviewNote: note || null,
          resolvedOrganizationUnitId: selectedOrganizations[candidateId]?.id ?? null,
        }),
      });
      const payload = await response.json() as { data?: Candidate; message?: string };
      if (!response.ok) throw new Error(payload.message ?? "The review decision could not be saved.");
      setNotice("Review decision saved. The candidate remains outside the public directory.");
      setSelectedOrganizations((current) => {
        const next = { ...current };
        delete next[candidateId];
        return next;
      });
      setOrganizationResults((current) => {
        const next = { ...current };
        delete next[candidateId];
        return next;
      });
      setNotes((current) => {
        const next = { ...current };
        delete next[candidateId];
        return next;
      });
      await loadCandidates(token, status, appliedQuery, pagination.page);
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "The review decision could not be saved.");
    } finally {
      setBusyId(null);
    }
  }

  async function publish(candidateId: string) {
    setBusyId(candidateId);
    setError(null);
    setNotice(null);
    try {
      const response = await fetch("/api/candidate-publications", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + token,
        },
        body: JSON.stringify({ candidateId }),
      });
      const payload = await response.json() as {
        data?: { action: "created" | "linked"; displayName: string; organizationUnitId: string };
        message?: string;
      };
      if (!response.ok) throw new Error(payload.message ?? "The candidate could not be published.");
      const actionLabel = payload.data?.action === "linked" ? "linked to the existing organization" : "added as a new organization";
      setNotice((payload.data?.displayName ?? "Candidate") + " was " + actionLabel + ". Only the approved name and roles were published.");
      await loadCandidates(token, status, appliedQuery, pagination.page);
    } catch (publishError) {
      setError(publishError instanceof Error ? publishError.message : "The candidate could not be published.");
    } finally {
      setBusyId(null);
    }
  }

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextQuery = query.trim();
    setAppliedQuery(nextQuery);
    void loadCandidates(token, status, nextQuery, 1);
  }

  return (
    <div className="space-y-6">
      <section className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
        <div>
          <div className="mb-2 flex items-center gap-2 text-[10px] font-semibold tracking-[0.18em] text-[#e25a60]">
            <ShieldCheck className="size-3.5" />
            DATA QUALITY · INTERNAL REVIEW
          </div>
          <h1 className="text-[26px] font-semibold tracking-[-0.04em] text-white sm:text-[30px]">Organization review inbox</h1>
          <p className="mt-2 max-w-[700px] text-[12px] leading-relaxed text-zinc-500 sm:text-[13px]">
            Inspect source-backed developer and publisher candidates before any record enters the public atlas.
          </p>
        </div>
        {connected ? (
          <button type="button" onClick={disconnect} className="inline-flex h-9 items-center justify-center gap-2 rounded-lg border border-white/[0.08] px-3 text-[10px] text-zinc-400 hover:bg-white/[0.04] hover:text-white">
            <LogOut className="size-3.5" /> Disconnect review session
          </button>
        ) : null}
      </section>

      {!connected ? (
        <section className="max-w-2xl rounded-xl border border-white/[0.08] bg-[#101013] p-5 sm:p-6">
          <div className="flex items-center gap-3">
            <div className="flex size-10 items-center justify-center rounded-xl border border-red-500/15 bg-red-500/[0.07] text-[#e25a60]">
              <LockKeyhole className="size-4" />
            </div>
            <div>
              <h2 className="text-[13px] font-semibold text-zinc-200">Protected review access</h2>
              <p className="mt-1 text-[10px] text-zinc-600">Connect with the private token configured by the server operator.</p>
            </div>
          </div>
          <form onSubmit={connect} className="mt-5 space-y-3">
            <label htmlFor="review-token" className="block text-[10px] font-medium text-zinc-500">Review token</label>
            <input id="review-token" type="password" autoComplete="off" value={draftToken} onChange={(event) => setDraftToken(event.target.value)} placeholder="Paste server review token" className="h-10 w-full rounded-lg border border-white/[0.09] bg-[#09090b] px-3 text-[12px] text-zinc-200 outline-none placeholder:text-zinc-700 focus:border-red-500/40 focus:ring-2 focus:ring-red-500/10" />
            <button type="submit" className="inline-flex h-9 items-center gap-2 rounded-lg bg-[#c92d33] px-4 text-[10px] font-semibold text-white transition hover:bg-[#dc373d]">
              Connect to inbox <ArrowUpRight className="size-3.5" />
            </button>
          </form>
          <p className="mt-4 border-t border-white/[0.06] pt-4 text-[10px] leading-relaxed text-zinc-600">
            The token is sent only to this application server and stays in this browser tab&apos;s memory. It is not saved to local storage or cookies. Use this review tool only over HTTPS.
          </p>
        </section>
      ) : (
        <>
          <section className="rounded-xl border border-white/[0.07] bg-[#101013] p-4 sm:p-5">
            <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
              <div>
                <div className="text-[9px] font-semibold tracking-[0.16em] text-zinc-600">CANDIDATE QUEUE</div>
                <div className="mt-1 text-[12px] font-medium text-zinc-300">
                  {pagination.total.toLocaleString("en-US")} {status === "pending" ? "awaiting review" : "matching candidates"}
                </div>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {statusOptions.map((option) => (
                  <button key={option.value} type="button" onClick={() => {
                    setStatus(option.value);
                    void loadCandidates(token, option.value, appliedQuery, 1);
                  }} aria-pressed={status === option.value} className={`h-8 rounded-md border px-3 text-[10px] font-medium transition ${status === option.value ? "border-red-500/30 bg-red-500/[0.1] text-red-200" : "border-white/[0.07] text-zinc-500 hover:bg-white/[0.035] hover:text-zinc-200"}`}>
                    {option.label}
                  </button>
                ))}
              </div>
            </div>
            <form onSubmit={submitSearch} className="mt-4 flex gap-2">
              <div className="relative min-w-0 flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-zinc-600" />
                <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search candidate name or Wikidata QID" className="h-9 w-full rounded-lg border border-white/[0.07] bg-[#09090b] pl-9 pr-3 text-[11px] text-zinc-200 outline-none placeholder:text-zinc-700 focus:border-white/20" />
              </div>
              <button type="submit" className="h-9 rounded-lg border border-white/[0.09] px-3 text-[10px] text-zinc-300 hover:bg-white/[0.04]">Search</button>
              <button type="button" onClick={() => void loadCandidates(token, status, appliedQuery, pagination.page)} title="Refresh inbox" aria-label="Refresh inbox" className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-white/[0.07] text-zinc-500 hover:bg-white/[0.04] hover:text-white">
                <RotateCw className="size-3.5" />
              </button>
            </form>
          </section>

          {notice ? <div role="status" className="rounded-lg border border-emerald-500/15 bg-emerald-500/[0.05] px-4 py-3 text-[11px] text-emerald-300/80">{notice}</div> : null}
          {error ? <div role="alert" className="rounded-lg border border-red-500/20 bg-red-500/[0.06] px-4 py-3 text-[11px] text-red-300/90">{error}</div> : null}

          <section className="space-y-3">
            {loading ? (
              <div className="flex min-h-44 items-center justify-center rounded-xl border border-white/[0.07] bg-[#101013] text-[11px] text-zinc-500">
                <LoaderCircle className="mr-2 size-4 animate-spin" /> Loading source candidates…
              </div>
            ) : candidates.length ? candidates.map((candidate) => {
              const country = candidateClaim(candidate, "countryName");
              const countryCode = candidateClaim(candidate, "countryIso2");
              const inception = candidateClaim(candidate, "inceptionDate");
              return (
                <article key={candidate.id} className="rounded-xl border border-white/[0.07] bg-[#101013] p-4 sm:p-5">
                  <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-md border border-white/[0.07] bg-white/[0.025] px-2 py-1 text-[9px] font-semibold tracking-wide text-zinc-500">{candidate.sourceExternalId}</span>
                        <span className={`rounded-md px-2 py-1 text-[9px] font-medium ${candidate.publicationStatus === "published" ? "bg-emerald-500/[0.08] text-emerald-300/80" : candidate.reviewStatus === "pending" ? "bg-amber-500/[0.08] text-amber-300/80" : "bg-white/[0.05] text-zinc-400"}`}>{candidate.publicationStatus === "published" ? "PUBLISHED" : candidate.reviewStatus.toUpperCase()}</span>
                      </div>
                      <h2 className="mt-3 break-words text-[16px] font-semibold tracking-tight text-zinc-100">{candidate.canonicalName}</h2>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {candidate.candidateRoles.map((role) => <span key={role} className="rounded-md border border-red-500/15 bg-red-500/[0.05] px-2 py-1 text-[9px] text-red-200/80">{role}</span>)}
                      </div>
                    </div>
                    <a href={candidate.sourceUrl} target="_blank" rel="noreferrer" className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-white/[0.08] px-3 text-[10px] text-zinc-400 hover:bg-white/[0.04] hover:text-white">
                      Open Wikidata <ExternalLink className="size-3" />
                    </a>
                  </div>

                  <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-3">
                    <div className="rounded-lg border border-white/[0.055] bg-[#0b0b0e] p-3">
                      <div className="text-[9px] font-semibold tracking-wide text-zinc-600">COUNTRY STATEMENT</div>
                      <div className="mt-1 text-[11px] text-zinc-300">{country ? country + (countryCode ? " · " + countryCode : "") : "Not provided"}</div>
                      <div className="mt-1 text-[9px] text-zinc-600">Wikidata claim · unverified</div>
                    </div>
                    <div className="rounded-lg border border-white/[0.055] bg-[#0b0b0e] p-3">
                      <div className="text-[9px] font-semibold tracking-wide text-zinc-600">INCEPTION STATEMENT</div>
                      <div className="mt-1 text-[11px] text-zinc-300">{inception ?? "Not provided"}</div>
                      <div className="mt-1 text-[9px] text-zinc-600">Wikidata claim · unverified</div>
                    </div>
                    <div className="rounded-lg border border-white/[0.055] bg-[#0b0b0e] p-3">
                      <div className="text-[9px] font-semibold tracking-wide text-zinc-600">SOURCE RIGHTS</div>
                      <div className="mt-1 text-[11px] text-zinc-300">{candidate.licenseName ?? "Not specified"}</div>
                      <div className="mt-1 text-[9px] text-zinc-600">{candidate.redistributionStatus.replaceAll("_", " ")}</div>
                    </div>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[9px] text-zinc-600">
                    <span>Last observed {formatDate(candidate.lastSeenAt)}</span>
                    <span>Evidence observed {formatDate(candidate.evidenceObservedAt)}</span>
                    <span>{candidate.sourceDisplayName}</span>
                  </div>

                  {candidate.reviewNote ? <div className="mt-3 rounded-lg border border-white/[0.06] bg-[#0b0b0e] px-3 py-2 text-[10px] text-zinc-400">Previous note: {candidate.reviewNote}</div> : null}

                  {candidate.reviewStatus === "pending" ? (
                    <div className="mt-4 border-t border-white/[0.06] pt-4">
                      <label htmlFor={"note-" + candidate.id} className="mb-1.5 block text-[9px] font-semibold tracking-wide text-zinc-600">REVIEW NOTE (OPTIONAL)</label>
                      <textarea id={"note-" + candidate.id} value={notes[candidate.id] ?? ""} onChange={(event) => setNotes((current) => ({ ...current, [candidate.id]: event.target.value }))} maxLength={1000} rows={2} placeholder="Record what you checked or why this candidate should not be published…" className="w-full resize-y rounded-lg border border-white/[0.07] bg-[#09090b] px-3 py-2 text-[10px] leading-relaxed text-zinc-300 outline-none placeholder:text-zinc-700 focus:border-white/20" />
                      <div className="mt-4 rounded-lg border border-white/[0.06] bg-[#0b0b0e] p-3">
                        <div className="text-[9px] font-semibold tracking-wide text-zinc-500">LINK TO AN EXISTING ORGANIZATION (OPTIONAL)</div>
                        <p className="mt-1 text-[9px] leading-relaxed text-zinc-600">Search by name before approving to avoid creating a duplicate studio or publisher record.</p>
                        <div className="mt-2 flex gap-2">
                          <input
                            value={organizationQueries[candidate.id] ?? ""}
                            onChange={(event) => setOrganizationQueries((current) => ({ ...current, [candidate.id]: event.target.value }))}
                            onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); void searchExistingOrganizations(candidate); } }}
                            maxLength={100}
                            placeholder="Organization name…"
                            aria-label={"Search existing organization for " + candidate.canonicalName}
                            className="h-8 min-w-0 flex-1 rounded-md border border-white/[0.07] bg-[#09090b] px-2.5 text-[10px] text-zinc-300 outline-none placeholder:text-zinc-700 focus:border-white/20"
                          />
                          <button type="button" disabled={searchingOrganizationId === candidate.id} onClick={() => void searchExistingOrganizations(candidate)} className="h-8 rounded-md border border-white/[0.08] px-3 text-[9px] text-zinc-300 hover:bg-white/[0.04] disabled:opacity-40">
                            {searchingOrganizationId === candidate.id ? "Searching…" : "Search"}
                          </button>
                        </div>
                        {selectedOrganizations[candidate.id] ? (
                          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-md border border-emerald-500/15 bg-emerald-500/[0.04] px-2.5 py-2">
                            <span className="text-[10px] text-emerald-200/90">Selected: {selectedOrganizations[candidate.id].displayName}</span>
                            <button type="button" onClick={() => setSelectedOrganizations((current) => {
                              const next = { ...current }; delete next[candidate.id]; return next;
                            })} className="text-[9px] text-zinc-500 underline underline-offset-2 hover:text-white">Clear selection</button>
                          </div>
                        ) : null}
                        {(organizationResults[candidate.id] ?? []).length ? (
                          <div className="mt-2 space-y-1">
                            {(organizationResults[candidate.id] ?? []).map((organization) => (
                              <button key={organization.id} type="button" onClick={() => setSelectedOrganizations((current) => ({ ...current, [candidate.id]: organization }))} className={"flex w-full items-center justify-between gap-3 rounded-md border px-2.5 py-2 text-left transition " + (selectedOrganizations[candidate.id]?.id === organization.id ? "border-emerald-500/25 bg-emerald-500/[0.06]" : "border-white/[0.05] bg-white/[0.015] hover:bg-white/[0.04]")}>
                                <span className="min-w-0">
                                  <span className="block truncate text-[10px] text-zinc-200">{organization.displayName}</span>
                                  <span className="mt-0.5 block text-[8px] text-zinc-600">{organization.roles.join(" · ")} · {organization.unitType.replaceAll("_", " ")} · {organization.operatingStatus.replaceAll("_", " ")}</span>
                                </span>
                                <span className="shrink-0 text-[8px] text-zinc-500">{selectedOrganizations[candidate.id]?.id === organization.id ? "Selected" : "Select"}</span>
                              </button>
                            ))}
                          </div>
                        ) : organizationResults[candidate.id] ? (
                          <p className="mt-2 text-[9px] text-zinc-600">No matching organization was found in the candidate&apos;s current roles.</p>
                        ) : null}
                      </div>
                      <div className="mt-3 flex flex-wrap gap-2">
                        <button type="button" disabled={busyId === candidate.id} onClick={() => void decide(candidate.id, "approved")} className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-emerald-500/20 bg-emerald-500/[0.06] px-3 text-[10px] font-medium text-emerald-300/80 hover:bg-emerald-500/[0.1] disabled:opacity-50">
                          <Check className="size-3.5" /> Approve review
                        </button>
                        <button type="button" disabled={busyId === candidate.id} onClick={() => void decide(candidate.id, "rejected")} className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-red-500/20 bg-red-500/[0.06] px-3 text-[10px] font-medium text-red-300/80 hover:bg-red-500/[0.1] disabled:opacity-50">
                          <X className="size-3.5" /> Reject
                        </button>
                        <button type="button" disabled={busyId === candidate.id} onClick={() => void decide(candidate.id, "duplicate")} className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/[0.09] px-3 text-[10px] font-medium text-zinc-400 hover:bg-white/[0.04] disabled:opacity-50">
                          <ArrowDownRight className="size-3.5" /> Mark duplicate
                        </button>
                        {busyId === candidate.id ? <span className="inline-flex items-center gap-1.5 text-[9px] text-zinc-600"><LoaderCircle className="size-3 animate-spin" /> Saving decision…</span> : null}
                      </div>
                    </div>
                  ) : candidate.reviewStatus === "approved" ? (
                    <div className="mt-4 border-t border-white/[0.06] pt-4">
                      {candidate.publicationStatus === "published" ? (
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-emerald-300/80">
                          <span className="inline-flex items-center gap-2">
                            <CheckCircle2 className="size-3.5" />
                            Published {candidate.publishedAt ? formatDate(candidate.publishedAt) : ""}
                            · {candidate.publicationAction === "linked" ? "linked to an existing organization" : "new organization created"}
                          </span>
                          {candidate.publishedOrganizationUnitId ? (
                            <a href={"/organizations/" + candidate.publishedOrganizationUnitId} className="text-zinc-400 underline decoration-white/20 underline-offset-2 hover:text-white">
                              Open organization profile
                            </a>
                          ) : null}
                        </div>
                      ) : (
                        <div className="space-y-3">
                          <div>
                            <div className="text-[10px] font-semibold tracking-wide text-zinc-300">APPROVED · READY FOR PUBLICATION</div>
                            <p className="mt-1 max-w-3xl text-[10px] leading-relaxed text-zinc-500">
                              This separate step publishes only the reviewed name and developer/publisher roles. Country, inception date, website and locations remain excluded until independently verified.
                            </p>
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              disabled={busyId === candidate.id || !candidate.sourceEnabled || !candidate.sourcePolicyReviewed || candidate.redistributionStatus !== "allowed" || candidate.evidenceRightsStatus !== "allowed"}
                              onClick={() => void publish(candidate.id)}
                              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-emerald-500/20 bg-emerald-500/[0.06] px-3 text-[10px] font-medium text-emerald-300/80 hover:bg-emerald-500/[0.1] disabled:cursor-not-allowed disabled:opacity-40"
                            >
                              <CheckCircle2 className="size-3.5" />
                              {busyId === candidate.id ? "Publishing…" : candidate.resolvedOrganizationUnitId ? "Link existing organization" : "Publish organization"}
                            </button>
                            {(!candidate.sourceEnabled || !candidate.sourcePolicyReviewed || candidate.redistributionStatus !== "allowed" || candidate.evidenceRightsStatus !== "allowed") ? (
                              <span className="text-[9px] text-amber-300/70">Blocked: source/evidence policy must be enabled, reviewed and allow redistribution.</span>
                            ) : null}
                          </div>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="mt-4 flex items-center gap-2 border-t border-white/[0.06] pt-3 text-[10px] text-zinc-500">
                      <CheckCircle2 className="size-3.5" /> Reviewed {candidate.reviewedAt ? formatDate(candidate.reviewedAt) : "at an unknown time"} · not published
                    </div>
                  )}
                </article>
              );
            }) : (
              <div className="flex min-h-48 flex-col items-center justify-center rounded-xl border border-dashed border-white/[0.08] bg-[#101013] px-5 text-center">
                <div className="flex size-10 items-center justify-center rounded-xl border border-white/[0.07] bg-white/[0.025] text-zinc-600">
                  <ShieldCheck className="size-4" />
                </div>
                <h2 className="mt-3 text-[12px] font-semibold text-zinc-300">{status === "pending" ? "No candidates awaiting review" : "No candidates in this view"}</h2>
                <p className="mt-1 max-w-md text-[10px] leading-relaxed text-zinc-600">
                  {status === "pending" ? "Run the Wikidata discovery worker to stage source-backed research leads. The public directories remain unchanged." : "Try another status or clear the search."}
                </p>
              </div>
            )}
          </section>

          {pagination.totalPages > 1 ? (
            <div className="flex items-center justify-between rounded-xl border border-white/[0.07] bg-[#101013] px-4 py-3">
              <span className="text-[10px] text-zinc-600">Page {pagination.page} of {pagination.totalPages} · {pagination.total.toLocaleString("en-US")} candidates</span>
              <div className="flex gap-2">
                <button type="button" disabled={pagination.page <= 1 || loading} onClick={() => void loadCandidates(token, status, appliedQuery, pagination.page - 1)} className="inline-flex h-8 items-center gap-1 rounded-md border border-white/[0.08] px-2.5 text-[10px] text-zinc-400 disabled:opacity-30"><ArrowDownRight className="size-3 rotate-90" /> Previous</button>
                <button type="button" disabled={pagination.page >= pagination.totalPages || loading} onClick={() => void loadCandidates(token, status, appliedQuery, pagination.page + 1)} className="inline-flex h-8 items-center gap-1 rounded-md border border-white/[0.08] px-2.5 text-[10px] text-zinc-400 disabled:opacity-30">Next <ArrowUpRight className="size-3 rotate-90" /></button>
              </div>
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}

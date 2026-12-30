"use client";

import { useState, type FormEvent } from "react";
import {
  AlertCircle,
  CheckCircle2,
  ClipboardCheck,
  Database,
  ExternalLink,
  FileCheck2,
  LoaderCircle,
  LockKeyhole,
  PlusCircle,
  Search,
  ShieldCheck,
  XCircle,
} from "lucide-react";

type EntityKind = "game" | "organization_unit";
type DraftStatus = "pending_review" | "approved" | "rejected" | "published";
type Tab = "candidates" | "pending_review" | "approved" | "rejected" | "published";

type Candidate = {
  id: string;
  entityKind: EntityKind;
  sourceExternalId: string;
  sourceUrl: string;
  canonicalName: string;
  candidateData: Record<string, unknown>;
  candidateSha256: string;
  sourceName: string;
  sourceEnabled: boolean;
  sourceRedistributionStatus: string;
  sourcePolicyReviewed: boolean;
  evidenceRightsStatus: string;
  existingDraftStatus: "rejected" | null;
};

type Evidence = {
  id: string;
  evidenceUrl: string;
  evidenceKind: string;
  factualNote: string | null;
  sourceName: string;
  sourceCategory: string;
  sourceLicense: string | null;
};

type Draft = {
  id: string;
  candidateId: string;
  entityKind: EntityKind;
  canonicalName: string;
  sourceExternalId: string;
  sourceUrl: string;
  draftData: Record<string, unknown>;
  fieldEvidence: Array<{
    fieldPath: string;
    evidenceRecordId: string;
    evidenceUrl: string;
    evidenceKind: string;
    sourceName: string;
    factualNote: string | null;
  }>;
  status: DraftStatus;
  submittedByLabel: string;
  submittedAt: string;
  reviewedByLabel: string | null;
  reviewNote: string | null;
  reviewedAt: string | null;
  publishedByLabel: string | null;
  publishedEntityId: string | null;
  publishedAt: string | null;
};

type ApiResponse<T> = {
  data?: T;
  pagination?: { page: number; pageSize: number; total: number; totalPages: number };
  message?: string;
};

const tabs: Array<{ value: Tab; label: string }> = [
  { value: "candidates", label: "Unmatched candidates" },
  { value: "pending_review", label: "Review queue" },
  { value: "approved", label: "Ready to publish" },
  { value: "rejected", label: "Rejected" },
  { value: "published", label: "Published" },
];

const fieldLabels: Record<string, string> = {
  canonical_title: "Canonical title",
  game_type: "Game type",
  development_status: "Development status",
  first_announced_on: "First announced date",
  announcement_date_precision: "Announcement date precision",
  description: "Description",
  official_website_url: "Official website",
  display_name: "Organization name",
  unit_type: "Organization type",
  operating_status: "Operating status",
  founded_on: "Founded date",
  closed_on: "Closed date",
  website_url: "Official website",
  "roles.developer": "Developer role",
  "roles.publisher": "Publisher role",
};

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
    ) return url.toString();
  } catch {
    return null;
  }
  return null;
}

function statusClass(status: DraftStatus) {
  if (status === "approved") return "border-emerald-500/20 bg-emerald-500/[0.05] text-emerald-200/80";
  if (status === "published") return "border-sky-500/20 bg-sky-500/[0.05] text-sky-200/80";
  if (status === "rejected") return "border-red-500/20 bg-red-500/[0.05] text-red-200/80";
  return "border-amber-500/20 bg-amber-500/[0.05] text-amber-200/80";
}

function displayDraftData(data: Record<string, unknown>) {
  return Object.entries(data).map(([key, value]) => {
    const display = Array.isArray(value) ? value.join(", ") : String(value);
    const path = key === "roles" && Array.isArray(value) ? value.map((role) => "roles." + String(role)) : [key];
    return { label: fieldLabels[path[0]] ?? key, value: display };
  });
}

export function CanonicalPublication() {
  const [draftToken, setDraftToken] = useState("");
  const [token, setToken] = useState("");
  const [connected, setConnected] = useState(false);
  const [activeTab, setActiveTab] = useState<Tab>("candidates");
  const [kind, setKind] = useState<"all" | EntityKind>("all");
  const [query, setQuery] = useState("");
  const [appliedQuery, setAppliedQuery] = useState("");
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [candidateTotal, setCandidateTotal] = useState(0);
  const [selectedCandidate, setSelectedCandidate] = useState<Candidate | null>(null);
  const [values, setValues] = useState<Record<string, string>>({});
  const [roles, setRoles] = useState<string[]>([]);
  const [evidenceQuery, setEvidenceQuery] = useState("");
  const [evidenceResults, setEvidenceResults] = useState<Evidence[]>([]);
  const [selectedEvidence, setSelectedEvidence] = useState<Record<string, string>>({});
  const [submittedByLabel, setSubmittedByLabel] = useState("");
  const [reviewerLabel, setReviewerLabel] = useState("");
  const [publisherLabel, setPublisherLabel] = useState("");
  const [reviewNote, setReviewNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
    const response = await fetch(url, {
      ...init,
      headers: {
        Authorization: "Bearer " + token,
        ...(init?.headers ?? {}),
      },
      cache: "no-store",
    });
    const payload = await response.json() as ApiResponse<T>;
    if (!response.ok) throw new Error(payload.message ?? "The canonical publication request failed.");
    return payload.data as T;
  }

  async function loadCandidates(activeKind = kind, search = appliedQuery) {
    const params = new URLSearchParams({ lookup: "candidates", kind: activeKind, page: "1", pageSize: "50" });
    if (search.trim()) params.set("q", search.trim());
    const response = await fetch("/api/external-entity-publication?" + params.toString(), {
      headers: { Authorization: "Bearer " + token },
      cache: "no-store",
    });
    const payload = await response.json() as ApiResponse<Candidate[]>;
    if (!response.ok) throw new Error(payload.message ?? "The candidate list could not be loaded.");
    setCandidates(payload.data ?? []);
    setCandidateTotal(payload.pagination?.total ?? 0);
  }

  async function loadDrafts(status: Exclude<Tab, "candidates"> = activeTab as Exclude<Tab, "candidates">, search = appliedQuery) {
    const params = new URLSearchParams({ status, kind, q: search });
    const data = await requestJson<Draft[]>("/api/external-entity-publication?" + params.toString());
    setDrafts(data ?? []);
  }

  async function connect(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextToken = draftToken.trim();
    if (nextToken.length < 32) {
      setError("Enter the server review token (at least 32 characters).");
      return;
    }
    setToken(nextToken);
    setBusy(true);
    setError(null);
    try {
      const params = new URLSearchParams({ lookup: "candidates", kind: "all", page: "1", pageSize: "50" });
      const response = await fetch("/api/external-entity-publication?" + params.toString(), {
        headers: { Authorization: "Bearer " + nextToken },
        cache: "no-store",
      });
      const payload = await response.json() as ApiResponse<Candidate[]>;
      if (!response.ok) throw new Error(payload.message ?? "The publication server could not be reached.");
      setCandidates(payload.data ?? []);
      setCandidateTotal(payload.pagination?.total ?? 0);
      setConnected(true);
      setKind("all");
      const draftResponse = await fetch("/api/external-entity-publication?status=pending_review&kind=all", {
        headers: { Authorization: "Bearer " + nextToken },
        cache: "no-store",
      });
      const draftPayload = await draftResponse.json() as ApiResponse<Draft[]>;
      if (!draftResponse.ok) throw new Error(draftPayload.message ?? "The publication queue could not be loaded.");
      setDrafts(draftPayload.data ?? []);
      setNotice("Connected. Canonical creation remains gated by field evidence, independent review and a separate publication action.");
    } catch (connectError) {
      setToken("");
      setConnected(false);
      setError(connectError instanceof Error ? connectError.message : "The publication server could not be reached.");
    } finally {
      setBusy(false);
    }
  }

  function disconnect() {
    setConnected(false);
    setToken("");
    setDraftToken("");
    setCandidates([]);
    setDrafts([]);
    setSelectedCandidate(null);
    setEvidenceResults([]);
    setSelectedEvidence({});
    setError(null);
    setNotice(null);
  }

  function chooseCandidate(candidate: Candidate) {
    setSelectedCandidate(candidate);
    setValues({});
    setRoles([]);
    setSelectedEvidence({});
    setEvidenceQuery("");
    setEvidenceResults([]);
    setError(null);
    setNotice(null);
  }

  function setValue(field: string, value: string) {
    setValues((current) => ({ ...current, [field]: value }));
    if (!value) {
      const evidencePath = ({
        canonicalTitle: "canonical_title",
        gameType: "game_type",
        developmentStatus: "development_status",
        firstAnnouncedOn: "first_announced_on",
        announcementDatePrecision: "announcement_date_precision",
        description: "description",
        officialWebsiteUrl: "official_website_url",
        displayName: "display_name",
        unitType: "unit_type",
        operatingStatus: "operating_status",
        foundedOn: "founded_on",
        closedOn: "closed_on",
        websiteUrl: "website_url",
      } as Record<string, string>)[field];
      if (evidencePath) setSelectedEvidence((current) => {
        const next = { ...current };
        delete next[evidencePath];
        return next;
      });
    }
  }

  function toggleRole(role: string) {
    setRoles((current) => {
      const next = current.includes(role) ? current.filter((entry) => entry !== role) : [...current, role];
      setSelectedEvidence((evidence) => {
        const updated = { ...evidence };
        if (current.includes(role)) delete updated["roles." + role];
        return updated;
      });
      return next;
    });
  }

  function activeFieldPaths(candidate: Candidate) {
    const fields: string[] = [candidate.entityKind === "game" ? "canonical_title" : "display_name"];
    if (candidate.entityKind === "game") {
      if (values.gameType) fields.push("game_type");
      if (values.developmentStatus) fields.push("development_status");
      if (values.firstAnnouncedOn) fields.push("first_announced_on", "announcement_date_precision");
      if (values.description?.trim()) fields.push("description");
      if (values.officialWebsiteUrl?.trim()) fields.push("official_website_url");
    } else {
      if (values.unitType) fields.push("unit_type");
      if (values.operatingStatus) fields.push("operating_status");
      if (values.foundedOn) fields.push("founded_on");
      if (values.closedOn) fields.push("closed_on");
      if (values.websiteUrl?.trim()) fields.push("website_url");
      if (values.description?.trim()) fields.push("description");
      for (const role of roles) fields.push("roles." + role);
    }
    return fields;
  }

  async function searchEvidence() {
    if (evidenceQuery.trim().length < 2) {
      setError("Enter at least two characters to search first-party/manual evidence.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const params = new URLSearchParams({ lookup: "evidence", q: evidenceQuery.trim() });
      const result = await requestJson<Evidence[]>("/api/external-entity-publication?" + params.toString());
      setEvidenceResults(result ?? []);
      setNotice(result?.length
        ? "Found eligible evidence records. Assign a source to every populated field."
        : "No eligible first-party/manual evidence matched that search.");
    } catch (searchError) {
      setError(searchError instanceof Error ? searchError.message : "Evidence search failed.");
    } finally {
      setBusy(false);
    }
  }

  function buildSubmission(candidate: Candidate) {
    const fieldEvidence: Record<string, string> = {};
    for (const path of activeFieldPaths(candidate)) {
      if (selectedEvidence[path]) fieldEvidence[path] = selectedEvidence[path];
    }
    if (candidate.entityKind === "game") {
      const draftData: Record<string, unknown> = {
        canonicalTitle: values.canonicalTitle ?? "",
      };
      if (values.gameType) draftData.gameType = values.gameType;
      if (values.developmentStatus) draftData.developmentStatus = values.developmentStatus;
      if (values.firstAnnouncedOn) {
        draftData.firstAnnouncedOn = values.firstAnnouncedOn;
        draftData.announcementDatePrecision = values.announcementDatePrecision || "";
      }
      if (values.description?.trim()) draftData.description = values.description.trim();
      if (values.officialWebsiteUrl?.trim()) draftData.officialWebsiteUrl = values.officialWebsiteUrl.trim();
      return { draftData, fieldEvidence };
    }
    const draftData: Record<string, unknown> = {
      displayName: values.displayName ?? "",
      roles,
    };
    if (values.unitType) draftData.unitType = values.unitType;
    if (values.operatingStatus) draftData.operatingStatus = values.operatingStatus;
    if (values.foundedOn) draftData.foundedOn = values.foundedOn;
    if (values.closedOn) draftData.closedOn = values.closedOn;
    if (values.websiteUrl?.trim()) draftData.websiteUrl = values.websiteUrl.trim();
    if (values.description?.trim()) draftData.description = values.description.trim();
    return { draftData, fieldEvidence };
  }

  async function submitCandidate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedCandidate) return;
    if (!submittedByLabel.trim()) {
      setError("Enter a submitter label before sending the draft for independent review.");
      return;
    }
    const activePaths = activeFieldPaths(selectedCandidate);
    const missing = activePaths.filter((path) => !selectedEvidence[path]);
    if (missing.length) {
      setError("Assign eligible evidence to every populated field: " + missing.map((path) => fieldLabels[path] ?? path).join(", "));
      return;
    }
    const { draftData, fieldEvidence } = buildSubmission(selectedCandidate);
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const data = await requestJson<{ id: string; canonicalName: string; status: DraftStatus }>(
        "/api/external-entity-publication",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            candidateId: selectedCandidate.id,
            entityKind: selectedCandidate.entityKind,
            draftData,
            fieldEvidence,
            submittedByLabel: submittedByLabel.trim(),
          }),
        },
      );
      setSelectedCandidate(null);
      setValues({});
      setRoles([]);
      setSelectedEvidence({});
      setNotice(data.canonicalName + " was submitted for an independent publication review. No canonical record has been created yet.");
      setActiveTab("pending_review");
      await loadCandidates();
      await loadDrafts("pending_review");
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "The canonical draft could not be submitted.");
    } finally {
      setBusy(false);
    }
  }

  async function reviewDraft(draft: Draft, decision: "approved" | "rejected") {
    if (!reviewerLabel.trim() || reviewerLabel.trim().length > 120) {
      setError("Enter a reviewer label of 1–120 characters.");
      return;
    }
    if (reviewerLabel.trim().toLowerCase() === draft.submittedByLabel.trim().toLowerCase()) {
      setError("The reviewer label must be different from the submitter label.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await requestJson("/api/external-entity-publication", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "review",
          draftId: draft.id,
          decision,
          reviewerLabel: reviewerLabel.trim(),
          reviewNote: reviewNote.trim() || null,
        }),
      });
      setNotice(draft.canonicalName + " was " + decision + ". " +
        (decision === "approved" ? "It is ready for a separate publication decision." : "No canonical record was created."));
      setReviewNote("");
      await loadDrafts(activeTab as Exclude<Tab, "candidates">);
    } catch (reviewError) {
      setError(reviewError instanceof Error ? reviewError.message : "The review decision could not be saved.");
    } finally {
      setBusy(false);
    }
  }

  async function publishDraft(draft: Draft) {
    if (!publisherLabel.trim() || publisherLabel.trim().length > 120) {
      setError("Enter a publisher label of 1–120 characters.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const result = await requestJson<{ canonicalEntityId: string; canonicalName: string }>(
        "/api/external-entity-publication",
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "publish", draftId: draft.id, publisherLabel: publisherLabel.trim() }),
        },
      );
      setNotice((result.canonicalName ?? draft.canonicalName) + " was published as a new canonical entity. ID: " + result.canonicalEntityId);
      setActiveTab("published");
      await loadDrafts("published");
      await loadCandidates();
    } catch (publishError) {
      setError(publishError instanceof Error ? publishError.message : "The canonical entity could not be published.");
    } finally {
      setBusy(false);
    }
  }

  async function changeTab(nextTab: Tab) {
    setActiveTab(nextTab);
    setError(null);
    if (!connected) return;
    setBusy(true);
    try {
      if (nextTab === "candidates") await loadCandidates();
      else await loadDrafts(nextTab);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "The publication list could not be loaded.");
    } finally {
      setBusy(false);
    }
  }

  async function applySearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setAppliedQuery(query.trim());
    setBusy(true);
    setError(null);
    try {
      if (activeTab === "candidates") await loadCandidates(kind, query.trim());
      else await loadDrafts(activeTab, query.trim());
    } catch (searchError) {
      setError(searchError instanceof Error ? searchError.message : "The publication search failed.");
    } finally {
      setBusy(false);
    }
  }

  const evidencePaths = selectedCandidate ? activeFieldPaths(selectedCandidate) : [];
  const sourceReady = selectedCandidate !== null &&
    selectedCandidate.sourceEnabled &&
    selectedCandidate.sourceRedistributionStatus === "allowed" &&
    selectedCandidate.sourcePolicyReviewed &&
    selectedCandidate.evidenceRightsStatus === "allowed";
  const canSubmit = selectedCandidate !== null &&
    sourceReady &&
    submittedByLabel.trim().length > 0 &&
    (selectedCandidate.entityKind !== "organization_unit" || roles.length > 0) &&
    evidencePaths.every((path) => Boolean(selectedEvidence[path]));

  return (
    <main className="mx-auto w-full max-w-[1320px] space-y-6 p-4 pb-12 md:p-8">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-[10px] font-semibold tracking-[0.18em] text-zinc-500">
            <FileCheck2 className="size-3.5" /> CANONICAL DATA CURATION
          </div>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-white">Canonical publication</h1>
          <p className="mt-2 max-w-3xl text-sm leading-relaxed text-zinc-500">
            Create new game and organization records from unmatched, approved research candidates. Every submitted field needs separate, eligible first-party/manual evidence; review and publication are distinct decisions.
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
          <AlertCircle className="mt-0.5 size-4 shrink-0" /> {error}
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
            <LockKeyhole className="size-4 text-zinc-500" /> Connect to the publication server
          </div>
          <p className="mt-1 text-xs leading-relaxed text-zinc-500">
            The review token remains in component memory. It is not stored in local storage, cookies or the URL.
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
            <button type="submit" disabled={busy} className="inline-flex h-10 items-center gap-2 rounded-lg bg-white px-4 text-xs font-semibold text-black disabled:opacity-50">
              {busy ? <LoaderCircle className="size-3.5 animate-spin" /> : null} Connect
            </button>
          </form>
        </section>
      ) : (
        <>
          <section className="rounded-2xl border border-white/[0.08] bg-[#101014] p-4 md:p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-1">
                {tabs.map((tab) => (
                  <button
                    key={tab.value}
                    type="button"
                    onClick={() => void changeTab(tab.value)}
                    className={"rounded-lg px-3 py-2 text-[10px] " + (activeTab === tab.value ? "bg-white text-black" : "text-zinc-400 hover:bg-white/[0.04] hover:text-white")}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
              <form onSubmit={applySearch} className="flex min-w-[220px] gap-2">
                <input value={query} onChange={(event) => setQuery(event.target.value)} maxLength={100} placeholder="Search candidates…" className="h-9 min-w-0 flex-1 rounded-lg border border-white/[0.08] bg-[#08080b] px-3 text-xs text-zinc-200 outline-none" />
                <button type="submit" disabled={busy} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/[0.1] px-3 text-[10px] text-zinc-300 disabled:opacity-40">
                  {busy ? <LoaderCircle className="size-3 animate-spin" /> : <Search className="size-3" />} Search
                </button>
              </form>
            </div>
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.05] pt-3">
              <label className="flex items-center gap-2 text-[10px] text-zinc-500">
                Entity kind
                <select value={kind} onChange={(event) => {
                  const nextKind = event.target.value as "all" | EntityKind;
                  setKind(nextKind);
                  if (activeTab === "candidates") void loadCandidates(nextKind);
                  else void loadDrafts(activeTab as Exclude<Tab, "candidates">);
                }} className="h-8 rounded-lg border border-white/[0.08] bg-[#08080b] px-2 text-xs text-zinc-300">
                  <option value="all">Games and companies</option>
                  <option value="game">Games</option>
                  <option value="organization_unit">Companies</option>
                </select>
              </label>
              <div className="text-[10px] text-zinc-600">
                {activeTab === "candidates" ? candidateTotal + " unmatched approved candidates" : drafts.length + " publication submissions in this view"}
              </div>
            </div>
          </section>

          {activeTab === "candidates" ? (
            <div className="grid gap-4 xl:grid-cols-[minmax(280px,0.8fr)_minmax(0,1.4fr)]">
              <section className="space-y-2">
                {candidates.map((candidate) => {
                  const selected = selectedCandidate?.id === candidate.id;
                  const sourceReady = candidate.sourceEnabled && candidate.sourceRedistributionStatus === "allowed" &&
                    candidate.sourcePolicyReviewed && candidate.evidenceRightsStatus === "allowed";
                  const sourceUrl = safeIgdbUrl(candidate.sourceUrl);
                  return (
                    <button
                      key={candidate.id}
                      type="button"
                      onClick={() => chooseCandidate(candidate)}
                      className={"w-full rounded-xl border p-3 text-left " + (selected ? "border-sky-400/30 bg-sky-400/[0.06]" : "border-white/[0.08] bg-[#101014] hover:bg-white/[0.025]")}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[9px] uppercase tracking-[0.12em] text-zinc-600">{candidate.entityKind === "game" ? "Game" : "Company"} · IGDB {candidate.sourceExternalId}</span>
                        {sourceReady ? <span className="text-[9px] text-emerald-300/70">Source allowed</span> : <span className="text-[9px] text-amber-300/70">Source blocked</span>}
                      </div>
                      <span className="mt-1 block text-sm font-medium text-zinc-200">{candidate.canonicalName}</span>
                      <span className="mt-1 block text-[10px] text-zinc-600">{candidate.sourceName}</span>
                      {candidate.existingDraftStatus === "rejected" ? <span className="mt-2 inline-flex text-[9px] text-amber-200/60">Resubmission available</span> : null}
                      {sourceUrl ? <span className="sr-only">Source URL: {sourceUrl}</span> : null}
                    </button>
                  );
                })}
                {!candidates.length ? (
                  <div className="rounded-xl border border-dashed border-white/[0.1] bg-[#0d0d11] p-8 text-center">
                    <Database className="mx-auto size-5 text-zinc-700" />
                    <p className="mt-3 text-sm text-zinc-400">No unmatched approved candidates</p>
                    <p className="mt-1 text-[10px] text-zinc-600">Candidates must be approved and not already linked. The IGDB source must have an explicitly allowed, reviewed policy before submission.</p>
                  </div>
                ) : null}
              </section>

              {selectedCandidate ? (
                <form onSubmit={submitCandidate} className="space-y-4 rounded-2xl border border-white/[0.08] bg-[#101014] p-4 md:p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="text-[9px] uppercase tracking-[0.15em] text-zinc-600">New canonical {selectedCandidate.entityKind === "game" ? "game" : "organization"} draft</div>
                      <h2 className="mt-1 text-lg font-semibold text-white">{selectedCandidate.canonicalName}</h2>
                      <p className="mt-1 text-[10px] text-zinc-500">IGDB {selectedCandidate.sourceExternalId} is a discovery identifier only; its candidate attributes will not be copied.</p>
                    </div>
                    <button type="button" onClick={() => setSelectedCandidate(null)} className="text-[10px] text-zinc-600 hover:text-white">Close</button>
                  </div>

                  {selectedCandidate.entityKind === "game" ? (
                    <div className="grid gap-3 sm:grid-cols-2">
                      <label className="space-y-1.5 text-[10px] text-zinc-500 sm:col-span-2">
                        Canonical title *
                        <input required value={values.canonicalTitle ?? ""} onChange={(event) => setValue("canonicalTitle", event.target.value)} maxLength={300} className="h-9 w-full rounded-lg border border-white/[0.08] bg-[#08080b] px-3 text-xs text-zinc-200 outline-none" />
                      </label>
                      <label className="space-y-1.5 text-[10px] text-zinc-500">
                        Game type (optional)
                        <select value={values.gameType ?? ""} onChange={(event) => setValue("gameType", event.target.value)} className="h-9 w-full rounded-lg border border-white/[0.08] bg-[#08080b] px-2 text-xs text-zinc-300">
                          <option value="">Not verified / leave default</option>
                          {["video_game", "expansion", "dlc", "remake", "remaster", "demo", "other"].map((item) => <option key={item} value={item}>{item.replaceAll("_", " ")}</option>)}
                        </select>
                      </label>
                      <label className="space-y-1.5 text-[10px] text-zinc-500">
                        Development status (optional)
                        <select value={values.developmentStatus ?? ""} onChange={(event) => setValue("developmentStatus", event.target.value)} className="h-9 w-full rounded-lg border border-white/[0.08] bg-[#08080b] px-2 text-xs text-zinc-300">
                          <option value="">Not verified / leave unknown</option>
                          {["rumoured", "announced", "in_development", "early_access", "released", "cancelled", "unknown"].map((item) => <option key={item} value={item}>{item.replaceAll("_", " ")}</option>)}
                        </select>
                      </label>
                      <label className="space-y-1.5 text-[10px] text-zinc-500">
                        First announced on (optional)
                        <input type="date" value={values.firstAnnouncedOn ?? ""} onChange={(event) => setValue("firstAnnouncedOn", event.target.value)} className="h-9 w-full rounded-lg border border-white/[0.08] bg-[#08080b] px-3 text-xs text-zinc-200" />
                      </label>
                      <label className="space-y-1.5 text-[10px] text-zinc-500">
                        Date precision
                        <select value={values.announcementDatePrecision ?? ""} onChange={(event) => setValue("announcementDatePrecision", event.target.value)} disabled={!values.firstAnnouncedOn} className="h-9 w-full rounded-lg border border-white/[0.08] bg-[#08080b] px-2 text-xs text-zinc-300 disabled:opacity-30">
                          <option value="">Choose precision</option>
                          {["day", "month", "year", "approximate", "unknown"].map((item) => <option key={item} value={item}>{item}</option>)}
                        </select>
                      </label>
                      <label className="space-y-1.5 text-[10px] text-zinc-500 sm:col-span-2">
                        Official website (optional)
                        <input type="url" value={values.officialWebsiteUrl ?? ""} onChange={(event) => setValue("officialWebsiteUrl", event.target.value)} placeholder="https://…" className="h-9 w-full rounded-lg border border-white/[0.08] bg-[#08080b] px-3 text-xs text-zinc-200" />
                      </label>
                      <label className="space-y-1.5 text-[10px] text-zinc-500 sm:col-span-2">
                        Description (optional)
                        <textarea value={values.description ?? ""} onChange={(event) => setValue("description", event.target.value)} maxLength={6000} rows={3} className="w-full rounded-lg border border-white/[0.08] bg-[#08080b] px-3 py-2 text-xs text-zinc-200" />
                      </label>
                    </div>
                  ) : (
                    <div className="grid gap-3 sm:grid-cols-2">
                      <label className="space-y-1.5 text-[10px] text-zinc-500 sm:col-span-2">
                        Organization name *
                        <input required value={values.displayName ?? ""} onChange={(event) => setValue("displayName", event.target.value)} maxLength={300} className="h-9 w-full rounded-lg border border-white/[0.08] bg-[#08080b] px-3 text-xs text-zinc-200 outline-none" />
                      </label>
                      <label className="space-y-1.5 text-[10px] text-zinc-500">
                        Organization type (optional)
                        <select value={values.unitType ?? ""} onChange={(event) => setValue("unitType", event.target.value)} className="h-9 w-full rounded-lg border border-white/[0.08] bg-[#08080b] px-2 text-xs text-zinc-300">
                          <option value="">Not verified / use safe default</option>
                          {["studio", "publisher_label", "division", "brand", "subsidiary", "team", "co_development_team", "other"].map((item) => <option key={item} value={item}>{item.replaceAll("_", " ")}</option>)}
                        </select>
                      </label>
                      <label className="space-y-1.5 text-[10px] text-zinc-500">
                        Operating status (optional)
                        <select value={values.operatingStatus ?? ""} onChange={(event) => setValue("operatingStatus", event.target.value)} className="h-9 w-full rounded-lg border border-white/[0.08] bg-[#08080b] px-2 text-xs text-zinc-300">
                          <option value="">Not verified / leave unknown</option>
                          {["active", "inactive", "closed", "acquired", "merged", "unknown"].map((item) => <option key={item} value={item}>{item}</option>)}
                        </select>
                      </label>
                      <div className="space-y-2 sm:col-span-2">
                        <div className="text-[10px] text-zinc-500">Verified organization role * (at least one)</div>
                        <div className="flex flex-wrap gap-4">
                          {["developer", "publisher"].map((role) => (
                            <label key={role} className="flex items-center gap-2 text-xs text-zinc-300">
                              <input type="checkbox" checked={roles.includes(role)} onChange={() => toggleRole(role)} className="accent-white" /> {role}
                            </label>
                          ))}
                        </div>
                      </div>
                      <label className="space-y-1.5 text-[10px] text-zinc-500">
                        Founded on (optional)
                        <input type="date" value={values.foundedOn ?? ""} onChange={(event) => setValue("foundedOn", event.target.value)} className="h-9 w-full rounded-lg border border-white/[0.08] bg-[#08080b] px-3 text-xs text-zinc-200" />
                      </label>
                      <label className="space-y-1.5 text-[10px] text-zinc-500">
                        Closed on (optional)
                        <input type="date" value={values.closedOn ?? ""} onChange={(event) => setValue("closedOn", event.target.value)} className="h-9 w-full rounded-lg border border-white/[0.08] bg-[#08080b] px-3 text-xs text-zinc-200" />
                      </label>
                      <label className="space-y-1.5 text-[10px] text-zinc-500 sm:col-span-2">
                        Official website (optional)
                        <input type="url" value={values.websiteUrl ?? ""} onChange={(event) => setValue("websiteUrl", event.target.value)} placeholder="https://…" className="h-9 w-full rounded-lg border border-white/[0.08] bg-[#08080b] px-3 text-xs text-zinc-200" />
                      </label>
                      <label className="space-y-1.5 text-[10px] text-zinc-500 sm:col-span-2">
                        Description (optional)
                        <textarea value={values.description ?? ""} onChange={(event) => setValue("description", event.target.value)} maxLength={4000} rows={3} className="w-full rounded-lg border border-white/[0.08] bg-[#08080b] px-3 py-2 text-xs text-zinc-200" />
                      </label>
                    </div>
                  )}

                  <div className="space-y-3 border-t border-white/[0.06] pt-4">
                    {!sourceReady ? (
                      <p className="rounded-lg border border-amber-500/15 bg-amber-500/[0.04] px-3 py-2 text-[10px] text-amber-200/70">
                        Submission is blocked until the IGDB source itself is enabled, policy-reviewed and explicitly allowed, with candidate evidence rights allowed.
                      </p>
                    ) : null}
                    <div>
                      <h3 className="text-xs font-medium text-zinc-200">Field evidence</h3>
                      <p className="mt-1 text-[10px] leading-relaxed text-zinc-500">Search eligible official/manual evidence, then assign one supporting record to each populated field. Reuse a record only when it supports every mapped field.</p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <input value={evidenceQuery} onChange={(event) => setEvidenceQuery(event.target.value)} maxLength={200} placeholder="Search evidence URL or source note…" className="h-9 min-w-[220px] flex-1 rounded-lg border border-white/[0.08] bg-[#08080b] px-3 text-xs text-zinc-200" />
                      <button type="button" disabled={busy} onClick={() => void searchEvidence()} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/[0.1] px-3 text-[10px] text-zinc-300 disabled:opacity-40">
                        {busy ? <LoaderCircle className="size-3 animate-spin" /> : <Search className="size-3" />} Search evidence
                      </button>
                    </div>
                    {evidenceResults.length ? (
                      <div className="space-y-2 rounded-lg border border-white/[0.06] bg-[#09090c] p-3">
                        {evidenceResults.map((evidence) => (
                          <div key={evidence.id} className="min-w-0 text-[10px]">
                            <div className="break-all text-zinc-300">{evidence.evidenceUrl}</div>
                            <div className="mt-0.5 text-zinc-600">{evidence.evidenceKind.replaceAll("_", " ")} · {evidence.sourceName} · {evidence.sourceCategory}</div>
                            {evidence.factualNote ? <p className="mt-0.5 text-zinc-600">{evidence.factualNote}</p> : null}
                          </div>
                        ))}
                      </div>
                    ) : null}
                    <div className="space-y-2">
                      {evidencePaths.map((path) => (
                        <label key={path} className="grid gap-1.5 text-[10px] text-zinc-500 sm:grid-cols-[180px_minmax(0,1fr)] sm:items-center">
                          <span>{fieldLabels[path] ?? path} *</span>
                          <select value={selectedEvidence[path] ?? ""} onChange={(event) => setSelectedEvidence((current) => ({ ...current, [path]: event.target.value }))} className="h-9 min-w-0 rounded-lg border border-white/[0.08] bg-[#08080b] px-2 text-[10px] text-zinc-300">
                            <option value="">Select supporting evidence…</option>
                            {evidenceResults.map((evidence) => <option key={evidence.id} value={evidence.id}>{evidence.sourceName} · {evidence.evidenceKind.replaceAll("_", " ")} · {evidence.evidenceUrl}</option>)}
                          </select>
                        </label>
                      ))}
                      {!evidencePaths.length ? <p className="text-[10px] text-zinc-600">Complete the required fields to assign evidence.</p> : null}
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <label className="space-y-1.5 text-[10px] text-zinc-500">
                        Submitter label
                        <input value={submittedByLabel} onChange={(event) => setSubmittedByLabel(event.target.value)} maxLength={120} placeholder="Your reviewer label" className="h-9 w-full rounded-lg border border-white/[0.08] bg-[#08080b] px-3 text-xs text-zinc-200" />
                      </label>
                      <div className="flex items-end">
                        <button type="submit" disabled={busy || !canSubmit} className="inline-flex h-9 w-full items-center justify-center gap-2 rounded-lg bg-white px-3 text-[10px] font-semibold text-black disabled:opacity-40">
                          {busy ? <LoaderCircle className="size-3 animate-spin" /> : <PlusCircle className="size-3" />} Submit for independent review
                        </button>
                      </div>
                    </div>
                  </div>
                </form>
              ) : (
                <div className="flex min-h-[420px] items-center justify-center rounded-2xl border border-dashed border-white/[0.1] bg-[#0d0d11] p-8 text-center">
                  <div>
                    <FileCheck2 className="mx-auto size-6 text-zinc-700" />
                    <p className="mt-3 text-sm text-zinc-400">Select an unmatched candidate</p>
                    <p className="mt-1 max-w-md text-[10px] leading-relaxed text-zinc-600">Only approved candidates without an existing canonical link are listed. No canonical record is created until an independent reviewer approves the draft and a publisher separately publishes it.</p>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <section className="space-y-3">
              {drafts.map((draft) => {
                const published = draft.status === "published";
                const canPublish = draft.status === "approved";
                const valuesToShow = displayDraftData(draft.draftData);
                const safeSourceUrl = safeIgdbUrl(draft.sourceUrl);
                return (
                  <article key={draft.id} className="rounded-2xl border border-white/[0.08] bg-[#101014] p-4 md:p-5">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="text-[9px] uppercase tracking-[0.14em] text-zinc-600">{draft.entityKind === "game" ? "Game" : "Organization"} · IGDB {draft.sourceExternalId}</div>
                        <h2 className="mt-1 text-base font-semibold text-white">{draft.entityKind === "game" ? String(draft.draftData.canonicalTitle) : String(draft.draftData.displayName)}</h2>
                        <p className="mt-1 text-[10px] text-zinc-600">Discovery candidate: {draft.canonicalName}</p>
                      </div>
                      <span className={"rounded-full border px-2.5 py-1 text-[9px] uppercase tracking-wide " + statusClass(draft.status)}>{draft.status.replaceAll("_", " ")}</span>
                    </div>
                    <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                      {valuesToShow.map((entry) => (
                        <div key={entry.label} className="rounded-lg border border-white/[0.05] bg-white/[0.015] px-3 py-2">
                          <div className="text-[9px] text-zinc-600">{entry.label}</div>
                          <div className="mt-0.5 break-words text-[11px] text-zinc-300">{entry.value}</div>
                        </div>
                      ))}
                    </div>
                    <div className="mt-4 rounded-lg border border-white/[0.05] bg-[#09090c] p-3">
                      <div className="mb-2 text-[10px] font-medium text-zinc-400">Field evidence ({draft.fieldEvidence.length} records)</div>
                      <div className="grid gap-2 sm:grid-cols-2">
                        {draft.fieldEvidence.map((evidence) => (
                          <div key={evidence.fieldPath} className="min-w-0 text-[10px]">
                            <div className="text-zinc-500">{fieldLabels[evidence.fieldPath] ?? evidence.fieldPath}</div>
                            <div className="mt-0.5 break-all text-zinc-300">{evidence.evidenceUrl}</div>
                            <div className="mt-0.5 text-zinc-600">{evidence.sourceName} · {evidence.evidenceKind.replaceAll("_", " ")}</div>
                          </div>
                        ))}
                      </div>
                    </div>
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-[10px] text-zinc-600">
                      <span>Submitted {formatDate(draft.submittedAt)} by {draft.submittedByLabel} (self-declared).</span>
                      {safeSourceUrl ? <a href={safeSourceUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-zinc-400 underline underline-offset-2">IGDB source <ExternalLink className="size-3" /></a> : null}
                    </div>
                    {draft.reviewedAt ? (
                      <div className="mt-2 text-[10px] text-zinc-600">
                        Reviewed {formatDate(draft.reviewedAt)} by {draft.reviewedByLabel} (self-declared).
                        {draft.reviewNote ? <p className="mt-1 whitespace-pre-wrap text-zinc-500">Review note: {draft.reviewNote}</p> : null}
                      </div>
                    ) : null}
                    {published ? (
                      <div className="mt-3 rounded-lg border border-sky-500/15 bg-sky-500/[0.04] px-3 py-2 text-[10px] text-sky-200/80">
                        Published canonical entity ID: <span className="font-mono">{draft.publishedEntityId}</span>
                        {draft.publishedAt ? <span className="ml-2 text-sky-200/50">{formatDate(draft.publishedAt)}</span> : null}
                        {draft.publishedByLabel ? <span className="ml-2">by {draft.publishedByLabel}</span> : null}
                      </div>
                    ) : null}
                    {draft.status === "pending_review" ? (
                      <div className="mt-4 space-y-3 border-t border-white/[0.05] pt-3">
                        <div className="grid gap-3 sm:grid-cols-2">
                          <label className="space-y-1.5 text-[10px] text-zinc-500">
                            Independent reviewer label
                            <input value={reviewerLabel} onChange={(event) => setReviewerLabel(event.target.value)} maxLength={120} placeholder="Different from submitter" className="h-9 w-full rounded-lg border border-white/[0.08] bg-[#08080b] px-3 text-xs text-zinc-200" />
                          </label>
                          <label className="space-y-1.5 text-[10px] text-zinc-500">
                            Review note (optional)
                            <input value={reviewNote} onChange={(event) => setReviewNote(event.target.value)} maxLength={1000} placeholder="What was checked?" className="h-9 w-full rounded-lg border border-white/[0.08] bg-[#08080b] px-3 text-xs text-zinc-200" />
                          </label>
                        </div>
                        <div className="flex flex-wrap justify-end gap-2">
                          <button type="button" disabled={busy || !reviewerLabel.trim()} onClick={() => void reviewDraft(draft, "rejected")} className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-red-500/20 px-3 text-[10px] text-red-200/80 disabled:opacity-40"><XCircle className="size-3" /> Reject draft</button>
                          <button type="button" disabled={busy || !reviewerLabel.trim()} onClick={() => void reviewDraft(draft, "approved")} className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-emerald-500/20 bg-emerald-500/[0.05] px-3 text-[10px] text-emerald-200/80 disabled:opacity-40"><ShieldCheck className="size-3" /> Approve draft</button>
                        </div>
                      </div>
                    ) : null}
                    {canPublish ? (
                      <div className="mt-4 flex flex-wrap items-end justify-between gap-3 border-t border-white/[0.05] pt-3">
                        <div className="max-w-2xl text-[10px] leading-relaxed text-amber-200/60">
                          Publishing creates a new canonical record and records the reviewed field evidence. Candidate metadata is not copied. This is a separate, irreversible publication step.
                        </div>
                        <div className="flex min-w-[240px] flex-wrap gap-2">
                          <input value={publisherLabel} onChange={(event) => setPublisherLabel(event.target.value)} maxLength={120} placeholder="Publisher label" className="h-9 min-w-0 flex-1 rounded-lg border border-white/[0.08] bg-[#08080b] px-3 text-xs text-zinc-200" />
                          <button type="button" disabled={busy || !publisherLabel.trim()} onClick={() => void publishDraft(draft)} className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-white px-3 text-[10px] font-semibold text-black disabled:opacity-40">
                            {busy ? <LoaderCircle className="size-3 animate-spin" /> : <CheckCircle2 className="size-3" />} Publish canonical record
                          </button>
                        </div>
                      </div>
                    ) : null}
                  </article>
                );
              })}
              {!drafts.length ? (
                <div className="rounded-2xl border border-dashed border-white/[0.1] bg-[#0d0d11] p-10 text-center">
                  <ClipboardCheck className="mx-auto size-5 text-zinc-700" />
                  <p className="mt-3 text-sm text-zinc-400">No submissions in this view</p>
                  <p className="mt-1 text-[10px] text-zinc-600">Review, approval and publication are separate steps. Rejected submissions can be revised and resubmitted from the candidate list.</p>
                </div>
              ) : null}
            </section>
          )}
        </>
      )}
    </main>
  );
}

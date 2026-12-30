"use client";

import { useState, type FormEvent } from "react";
import {
  CheckCircle2,
  CircleAlert,
  FileText,
  LoaderCircle,
  Newspaper,
  RefreshCw,
  Search,
  ShieldCheck,
  XCircle,
} from "lucide-react";

type EditorialStatus = "pending_review" | "approved" | "published" | "rejected" | "withdrawn";
type QueueStatus = EditorialStatus | "all";
type EditorialAction = "approve" | "reject" | "publish" | "withdraw";

type NewsItem = {
  id: string;
  headline: string;
  summary: string | null;
  canonicalUrl: string;
  eventDate: string | null;
  sourcePublishedAt: string | null;
  detectedAt: string;
  editorialStatus: EditorialStatus;
  rightsStatus: string;
  sourceName: string;
  sourceEnabled: boolean;
  sourceRedistributionStatus: string;
  sourcePolicyReviewed: boolean;
  evidenceRecordId: string;
  evidenceUrl: string;
  evidenceRightsStatus: string;
  relatedGameId: string | null;
  relatedGameTitle: string | null;
  latestAction: string;
  latestReviewNote: string | null;
  latestReviewAt: string;
};

type EvidenceOption = {
  id: string;
  evidenceUrl: string;
  sourceExternalId: string | null;
  factualNote: string | null;
  rightsStatus: string;
  sourceName: string;
  sourceEnabled: boolean;
  redistributionStatus: string;
  sourcePolicyReviewed: boolean;
  observedAt: string;
};

type GameOption = { id: string; title: string; slug: string | null };
type ApiPayload<T> = { data?: T; message?: string };

const STATUS_OPTIONS: { value: QueueStatus; label: string }[] = [
  { value: "pending_review", label: "Pending review" },
  { value: "approved", label: "Approved" },
  { value: "published", label: "Published" },
  { value: "rejected", label: "Rejected" },
  { value: "withdrawn", label: "Withdrawn" },
  { value: "all", label: "All" },
];

function safeHttpUrl(value: string): string | null {
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:" ? url.toString() : null;
  } catch {
    return null;
  }
}

function formatDate(value: string | null) {
  if (!value) return "Not recorded";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Unknown date"
    : new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" }).format(date);
}

function statusLabel(status: EditorialStatus) {
  return status.replaceAll("_", " ");
}

function statusClass(status: EditorialStatus) {
  if (status === "published") return "text-emerald-300/85";
  if (status === "approved") return "text-sky-300/80";
  if (status === "rejected" || status === "withdrawn") return "text-red-300/75";
  return "text-amber-300/80";
}

export function NewsroomReview() {
  const [token, setToken] = useState("");
  const [connected, setConnected] = useState(false);
  const [items, setItems] = useState<NewsItem[]>([]);
  const [queueStatus, setQueueStatus] = useState<QueueStatus>("pending_review");
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [lookupBusy, setLookupBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [evidenceQuery, setEvidenceQuery] = useState("");
  const [evidenceResults, setEvidenceResults] = useState<EvidenceOption[]>([]);
  const [selectedEvidence, setSelectedEvidence] = useState<EvidenceOption | null>(null);
  const [evidenceRecordId, setEvidenceRecordId] = useState("");
  const [gameQuery, setGameQuery] = useState("");
  const [gameResults, setGameResults] = useState<GameOption[]>([]);
  const [selectedGame, setSelectedGame] = useState<GameOption | null>(null);

  const [headline, setHeadline] = useState("");
  const [summary, setSummary] = useState("");
  const [eventDate, setEventDate] = useState("");
  const [sourcePublishedAt, setSourcePublishedAt] = useState("");
  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});

  async function load(nextToken = token, nextStatus: QueueStatus = queueStatus) {
    if (!nextToken) return;
    setLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/news-editorial?status=" + encodeURIComponent(nextStatus), {
        headers: { Authorization: "Bearer " + nextToken },
        cache: "no-store",
      });
      const payload = await response.json() as ApiPayload<NewsItem[]>;
      if (!response.ok) throw new Error(payload.message ?? "The newsroom editorial queue could not be loaded.");
      setItems(payload.data ?? []);
      setConnected(true);
    } catch (loadError) {
      setConnected(false);
      setError(loadError instanceof Error ? loadError.message : "The newsroom editorial queue could not be loaded.");
    } finally {
      setLoading(false);
    }
  }

  async function connect(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (token.trim().length < 32) {
      setError("Enter the server review token (at least 32 characters).");
      return;
    }
    await load(token.trim(), queueStatus);
  }

  function disconnect() {
    setConnected(false);
    setToken("");
    setItems([]);
    setQueueStatus("pending_review");
    setEvidenceQuery("");
    setEvidenceResults([]);
    setSelectedEvidence(null);
    setEvidenceRecordId("");
    setGameQuery("");
    setGameResults([]);
    setSelectedGame(null);
    setHeadline("");
    setSummary("");
    setEventDate("");
    setSourcePublishedAt("");
    setReviewNotes({});
    setError(null);
    setNotice(null);
  }

  async function searchEvidence() {
    const query = evidenceQuery.trim();
    if (query.length < 2) {
      setError("Enter at least two characters to search evidence.");
      return;
    }
    setLookupBusy("evidence");
    setError(null);
    setEvidenceResults([]);
    setSelectedEvidence(null);
    try {
      const params = new URLSearchParams({ lookup: "evidence", q: query });
      const response = await fetch("/api/news-editorial?" + params.toString(), {
        headers: { Authorization: "Bearer " + token },
        cache: "no-store",
      });
      const payload = await response.json() as ApiPayload<EvidenceOption[]>;
      if (!response.ok) throw new Error(payload.message ?? "Evidence records could not be searched.");
      setEvidenceResults(payload.data ?? []);
    } catch (searchError) {
      setError(searchError instanceof Error ? searchError.message : "Evidence records could not be searched.");
    } finally {
      setLookupBusy(null);
    }
  }

  async function searchGames() {
    const query = gameQuery.trim();
    if (query.length < 2) {
      setError("Enter at least two characters to search games.");
      return;
    }
    setLookupBusy("games");
    setError(null);
    setGameResults([]);
    setSelectedGame(null);
    try {
      const params = new URLSearchParams({ lookup: "games", q: query });
      const response = await fetch("/api/news-editorial?" + params.toString(), {
        headers: { Authorization: "Bearer " + token },
        cache: "no-store",
      });
      const payload = await response.json() as ApiPayload<GameOption[]>;
      if (!response.ok) throw new Error(payload.message ?? "The game directory could not be searched.");
      setGameResults(payload.data ?? []);
    } catch (searchError) {
      setError(searchError instanceof Error ? searchError.message : "The game directory could not be searched.");
    } finally {
      setLookupBusy(null);
    }
  }

  async function createNewsItem(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedEvidence) {
      setError("Select an existing evidence record before creating a newsroom item.");
      return;
    }
    if (!headline.trim()) {
      setError("Enter a headline.");
      return;
    }
    setBusyId("create");
    setError(null);
    setNotice(null);
    try {
      const response = await fetch("/api/news-editorial", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + token,
        },
        body: JSON.stringify({
          evidenceRecordId: selectedEvidence.id,
          headline: headline.trim(),
          summary: summary.trim() || null,
          eventDate: eventDate || null,
          sourcePublishedAt: sourcePublishedAt ? new Date(sourcePublishedAt).toISOString() : null,
          relatedGameId: selectedGame?.id ?? null,
        }),
      });
      const payload = await response.json() as ApiPayload<{ id: string; canonicalUrl: string }>;
      if (!response.ok) throw new Error(payload.message ?? "The newsroom item could not be created.");
      setNotice("Newsroom draft created in pending review. It is not visible in the public newsroom.");
      setHeadline("");
      setSummary("");
      setEventDate("");
      setSourcePublishedAt("");
      setEvidenceQuery("");
      setEvidenceResults([]);
      setSelectedEvidence(null);
      setEvidenceRecordId("");
      setGameQuery("");
      setGameResults([]);
      setSelectedGame(null);
      setQueueStatus("pending_review");
      await load(token, "pending_review");
    } catch (createError) {
      setError(createError instanceof Error ? createError.message : "The newsroom item could not be created.");
    } finally {
      setBusyId(null);
    }
  }

  async function performAction(item: NewsItem, action: EditorialAction) {
    setBusyId(item.id);
    setError(null);
    setNotice(null);
    try {
      const response = await fetch("/api/news-editorial", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + token,
        },
        body: JSON.stringify({
          newsItemId: item.id,
          action,
          reviewNote: reviewNotes[item.id]?.trim() || null,
        }),
      });
      const payload = await response.json() as ApiPayload<{ id: string; editorialStatus: EditorialStatus }>;
      if (!response.ok) throw new Error(payload.message ?? "The newsroom editorial action could not be completed.");
      setNotice("Newsroom item " + statusLabel(payload.data?.editorialStatus ?? item.editorialStatus) + ".");
      setReviewNotes((current) => {
        const next = { ...current };
        delete next[item.id];
        return next;
      });
      await load(token, queueStatus);
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : "The newsroom editorial action could not be completed.");
    } finally {
      setBusyId(null);
    }
  }

  function canApprove(item: NewsItem) {
    return item.rightsStatus === "allowed" &&
      item.evidenceRightsStatus === "allowed" &&
      item.sourceEnabled &&
      item.sourceRedistributionStatus === "allowed" &&
      item.sourcePolicyReviewed;
  }

  return (
    <main className="mx-auto w-full max-w-[1180px] space-y-6 p-4 pb-12 md:p-8">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-[10px] font-semibold tracking-[0.18em] text-zinc-500">
            <Newspaper className="size-3.5" /> EDITORIAL TOOLS
          </div>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-white">Newsroom editorial review</h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-zinc-500">
            Stage source-backed news drafts, review rights and publication policy, then publish or withdraw with an audit trail.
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
          <h2 className="text-sm font-medium text-white">Connect to the review server</h2>
          <p className="mt-1 text-xs leading-relaxed text-zinc-500">The token is kept in component memory only. It is not written to local storage, cookies or the URL.</p>
          <form onSubmit={connect} className="mt-4 flex max-w-2xl flex-wrap gap-2">
            <input type="password" autoComplete="off" value={token} onChange={(event) => setToken(event.target.value)} placeholder="Server review token" className="h-10 min-w-[240px] flex-1 rounded-lg border border-white/[0.08] bg-[#08080b] px-3 text-xs text-zinc-200 outline-none placeholder:text-zinc-700 focus:border-white/20" />
            <button type="submit" disabled={loading} className="inline-flex h-10 items-center gap-2 rounded-lg bg-white px-4 text-xs font-semibold text-black disabled:opacity-50">
              {loading ? <LoaderCircle className="size-3.5 animate-spin" /> : null} Connect
            </button>
          </form>
        </section>
      ) : (
        <>
          <section className="rounded-2xl border border-white/[0.08] bg-[#101014] p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-medium text-white">Create a newsroom draft</h2>
                <p className="mt-1 text-xs text-zinc-500">Every draft must be linked to an existing evidence record. It remains private until approved and published.</p>
              </div>
              <button type="button" onClick={() => void load()} disabled={loading} className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/[0.08] px-2.5 text-[10px] text-zinc-400 hover:text-white disabled:opacity-40">
                <RefreshCw className={"size-3 " + (loading ? "animate-spin" : "")} /> Refresh
              </button>
            </div>

            <form onSubmit={createNewsItem} className="mt-4 grid gap-3 md:grid-cols-2">
              <div className="space-y-2 text-[10px] text-zinc-500 md:col-span-2">
                <label htmlFor="news-evidence-search">Supporting source evidence</label>
                <div className="flex gap-2">
                  <input id="news-evidence-search" value={evidenceQuery} onChange={(event) => {
                    setEvidenceQuery(event.target.value);
                    setSelectedEvidence(null);
                    setEvidenceResults([]);
                  }} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); void searchEvidence(); } }} placeholder="Search evidence URL, source ID or source note…" className="h-9 min-w-0 flex-1 rounded-lg border border-white/[0.08] bg-[#08080b] px-3 text-xs text-zinc-200 outline-none focus:border-white/20" />
                  <button type="button" onClick={() => void searchEvidence()} disabled={lookupBusy === "evidence"} className="h-9 rounded-lg border border-white/[0.1] px-3 text-[10px] text-zinc-300 disabled:opacity-40">{lookupBusy === "evidence" ? "…" : "Search"}</button>
                </div>
                {selectedEvidence ? (
                  <div className="rounded-lg border border-white/[0.08] bg-[#08080b] p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[10px] text-zinc-200">{selectedEvidence.sourceName}</span>
                      <span className={"text-[9px] " + (selectedEvidence.rightsStatus === "allowed" && selectedEvidence.sourceEnabled && selectedEvidence.sourceRedistributionStatus === "allowed" && selectedEvidence.sourcePolicyReviewed ? "text-emerald-300/80" : "text-amber-300/80")}>
                        {selectedEvidence.rightsStatus} · {selectedEvidence.sourceEnabled && selectedEvidence.sourcePolicyReviewed ? selectedEvidence.sourceRedistributionStatus : "source disabled / unreviewed"}
                      </span>
                    </div>
                    <div className="mt-1 break-all text-[9px] text-zinc-500">{selectedEvidence.evidenceUrl}</div>
                    {selectedEvidence.factualNote ? <p className="mt-2 text-[9px] leading-relaxed text-zinc-600">{selectedEvidence.factualNote}</p> : null}
                    <button type="button" onClick={() => { setSelectedEvidence(null); setEvidenceRecordId(""); setEvidenceQuery(""); }} className="mt-2 text-[9px] text-zinc-500 underline">Clear selected evidence</button>
                  </div>
                ) : evidenceResults.length ? (
                  <div className="max-h-44 space-y-1 overflow-y-auto rounded-lg border border-white/[0.06] bg-[#08080b] p-1">
                    {evidenceResults.map((evidence) => (
                      <button key={evidence.id} type="button" onClick={() => {
                        setSelectedEvidence(evidence);
                        setEvidenceRecordId(evidence.id);
                        setEvidenceQuery(evidence.evidenceUrl);
                        setEvidenceResults([]);
                      }} className="block w-full rounded-md px-2 py-2 text-left hover:bg-white/[0.05]">
                        <span className="block text-[10px] text-zinc-300">{evidence.sourceName} · {evidence.rightsStatus}</span>
                        <span className="mt-0.5 block truncate text-[9px] text-zinc-600">{evidence.evidenceUrl}</span>
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>

              <label className="space-y-1.5 text-[10px] text-zinc-500 md:col-span-2">
                Headline
                <input value={headline} onChange={(event) => setHeadline(event.target.value)} maxLength={300} required placeholder="Write an original factual headline…" className="h-9 w-full rounded-lg border border-white/[0.08] bg-[#08080b] px-3 text-xs text-zinc-200 outline-none focus:border-white/20" />
              </label>
              <label className="space-y-1.5 text-[10px] text-zinc-500 md:col-span-2">
                Summary (optional)
                <textarea value={summary} onChange={(event) => setSummary(event.target.value)} maxLength={1800} rows={3} placeholder="Write a brief original summary. Do not copy the full source article." className="w-full resize-y rounded-lg border border-white/[0.08] bg-[#08080b] px-3 py-2 text-xs text-zinc-200 outline-none focus:border-white/20" />
              </label>
              <label className="space-y-1.5 text-[10px] text-zinc-500">
                Event date (optional)
                <input type="date" value={eventDate} onChange={(event) => setEventDate(event.target.value)} className="h-9 w-full rounded-lg border border-white/[0.08] bg-[#08080b] px-3 text-xs text-zinc-200 outline-none focus:border-white/20" />
              </label>
              <label className="space-y-1.5 text-[10px] text-zinc-500">
                Source publication time (optional)
                <input type="datetime-local" value={sourcePublishedAt} onChange={(event) => setSourcePublishedAt(event.target.value)} className="h-9 w-full rounded-lg border border-white/[0.08] bg-[#08080b] px-3 text-xs text-zinc-200 outline-none focus:border-white/20" />
              </label>

              <div className="space-y-2 text-[10px] text-zinc-500 md:col-span-2">
                <label htmlFor="news-game-search">Related game (optional)</label>
                <div className="flex gap-2">
                  <input id="news-game-search" value={gameQuery} onChange={(event) => {
                    setGameQuery(event.target.value);
                    setSelectedGame(null);
                    setGameResults([]);
                  }} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); void searchGames(); } }} placeholder="Search canonical game title…" className="h-9 min-w-0 flex-1 rounded-lg border border-white/[0.08] bg-[#08080b] px-3 text-xs text-zinc-200 outline-none focus:border-white/20" />
                  <button type="button" onClick={() => void searchGames()} disabled={lookupBusy === "games"} className="h-9 rounded-lg border border-white/[0.1] px-3 text-[10px] text-zinc-300 disabled:opacity-40">{lookupBusy === "games" ? "…" : "Search"}</button>
                </div>
                {selectedGame ? (
                  <div className="flex items-center justify-between gap-2 rounded-lg border border-white/[0.08] bg-[#08080b] px-3 py-2">
                    <span className="text-[10px] text-zinc-200">{selectedGame.title}</span>
                    <button type="button" onClick={() => { setSelectedGame(null); setGameQuery(""); }} className="text-[9px] text-zinc-500 underline">Clear</button>
                  </div>
                ) : gameResults.length ? (
                  <div className="max-h-36 space-y-1 overflow-y-auto rounded-lg border border-white/[0.06] bg-[#08080b] p-1">
                    {gameResults.map((game) => (
                      <button key={game.id} type="button" onClick={() => {
                        setSelectedGame(game);
                        setGameQuery(game.title);
                        setGameResults([]);
                      }} className="block w-full rounded-md px-2 py-2 text-left text-[10px] text-zinc-300 hover:bg-white/[0.05]">
                        {game.title}
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>

              <div className="flex items-center justify-between gap-3 md:col-span-2">
                <p className="text-[10px] text-zinc-600">The draft inherits source rights. A separate approval and publish action re-checks them.</p>
                <button type="submit" disabled={busyId === "create" || !selectedEvidence} className="inline-flex h-9 items-center gap-2 rounded-lg border border-white/[0.12] bg-white/[0.04] px-3 text-xs text-white hover:bg-white/[0.08] disabled:opacity-40">
                  {busyId === "create" ? <LoaderCircle className="size-3.5 animate-spin" /> : <FileText className="size-3.5" />} Add pending draft
                </button>
              </div>
            </form>
          </section>

          <section className="space-y-3">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <div className="text-[9px] font-semibold tracking-[0.16em] text-zinc-600">EDITORIAL HISTORY</div>
                <h2 className="mt-1 text-base font-semibold text-white">{queueStatus === "all" ? "All newsroom items" : statusLabel(queueStatus) + " items"} <span className="ml-1 text-xs font-normal text-zinc-600">{items.length}</span></h2>
              </div>
              <label className="flex items-center gap-2 text-[10px] text-zinc-500">
                Status
                <select value={queueStatus} onChange={(event) => {
                  const next = event.target.value as QueueStatus;
                  setQueueStatus(next);
                  void load(token, next);
                }} className="h-8 rounded-lg border border-white/[0.08] bg-[#08080b] px-2.5 text-[10px] text-zinc-300 outline-none focus:border-white/20">
                  {STATUS_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                </select>
              </label>
            </div>

            {items.length ? items.map((item) => {
              const eligible = canApprove(item);
              const pending = item.editorialStatus === "pending_review";
              const approved = item.editorialStatus === "approved";
              const published = item.editorialStatus === "published";
              const itemUrl = safeHttpUrl(item.canonicalUrl);
              const evidenceUrl = safeHttpUrl(item.evidenceUrl);
              return (
                <article key={item.id} className="rounded-2xl border border-white/[0.08] bg-[#101014] p-4 md:p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-white">{item.headline}</div>
                      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] text-zinc-600">
                        <span>{item.sourceName}</span>
                        <span className={statusClass(item.editorialStatus)}>{statusLabel(item.editorialStatus)}</span>
                        <span>Rights: {item.rightsStatus} / evidence {item.evidenceRightsStatus}</span>
                      </div>
                    </div>
                    <div className="text-right text-[9px] text-zinc-600">Detected {formatDate(item.detectedAt)}</div>
                  </div>
                  {item.summary ? <p className="mt-3 max-w-4xl whitespace-pre-wrap text-xs leading-relaxed text-zinc-400">{item.summary}</p> : null}
                  <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[10px] text-zinc-600">
                    <span>Event: {item.eventDate ?? "Unknown"}</span>
                    <span>Source publication: {formatDate(item.sourcePublishedAt)}</span>
                    {item.relatedGameTitle ? <span>Game: {item.relatedGameTitle}</span> : null}
                    <span>Source policy: {item.sourceEnabled && item.sourcePolicyReviewed ? item.sourceRedistributionStatus : "blocked / unreviewed"}</span>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-3 text-[10px]">
                    {itemUrl ? <a href={itemUrl} target="_blank" rel="noreferrer" className="text-zinc-400 underline decoration-white/15 underline-offset-2 hover:text-white">Open canonical source</a> : <span className="text-amber-300/70">Unsafe canonical URL</span>}
                    {evidenceUrl ? <a href={evidenceUrl} target="_blank" rel="noreferrer" className="text-zinc-500 underline decoration-white/10 underline-offset-2 hover:text-white">Open evidence</a> : null}
                  </div>
                  {pending || approved || published ? (
                    <>
                      <label className="mt-4 block space-y-1.5 text-[10px] text-zinc-500">
                        {pending || approved ? "Review note (optional)" : "Withdrawal note (optional)"}
                        <textarea value={reviewNotes[item.id] ?? ""} onChange={(event) => setReviewNotes((current) => ({ ...current, [item.id]: event.target.value }))} maxLength={1000} rows={2} placeholder="Record the editorial decision or reason for withdrawal…" className="w-full resize-y rounded-lg border border-white/[0.08] bg-[#08080b] px-3 py-2 text-xs text-zinc-200 outline-none focus:border-white/20" />
                      </label>
                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                        {!eligible && (pending || approved) ? (
                          <span className="text-[10px] text-amber-300/70">Approval/publication blocked until the source and evidence rights are approved.</span>
                        ) : <span className="text-[10px] text-emerald-300/70">{published ? "Public item" : "Source and evidence are eligible."}</span>}
                        <div className="flex flex-wrap gap-2">
                          {pending ? (
                            <>
                              <button type="button" disabled={busyId === item.id} onClick={() => void performAction(item, "reject")} className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-red-500/20 px-3 text-[10px] text-red-300/80 hover:bg-red-500/[0.06] disabled:opacity-40">
                                {busyId === item.id ? <LoaderCircle className="size-3 animate-spin" /> : <XCircle className="size-3" />} Reject
                              </button>
                              <button type="button" disabled={busyId === item.id || !eligible} onClick={() => void performAction(item, "approve")} className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-emerald-500/20 px-3 text-[10px] text-emerald-200/90 hover:bg-emerald-500/[0.06] disabled:opacity-40">
                                {busyId === item.id ? <LoaderCircle className="size-3 animate-spin" /> : <ShieldCheck className="size-3" />} Approve
                              </button>
                            </>
                          ) : null}
                          {approved ? (
                            <>
                              <button type="button" disabled={busyId === item.id} onClick={() => void performAction(item, "reject")} className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-red-500/20 px-3 text-[10px] text-red-300/80 disabled:opacity-40">
                                <XCircle className="size-3" /> Reject
                              </button>
                              <button type="button" disabled={busyId === item.id || !eligible} onClick={() => void performAction(item, "publish")} className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-emerald-500/20 bg-emerald-500/[0.05] px-3 text-[10px] text-emerald-200/90 disabled:opacity-40">
                                {busyId === item.id ? <LoaderCircle className="size-3 animate-spin" /> : <CheckCircle2 className="size-3" />} Publish
                              </button>
                            </>
                          ) : null}
                          {published ? (
                            <button type="button" disabled={busyId === item.id} onClick={() => void performAction(item, "withdraw")} className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-red-500/20 px-3 text-[10px] text-red-300/80 disabled:opacity-40">
                              {busyId === item.id ? <LoaderCircle className="size-3 animate-spin" /> : <XCircle className="size-3" />} Withdraw
                            </button>
                          ) : null}
                        </div>
                      </div>
                    </>
                  ) : (
                    <div className="mt-3 border-t border-white/[0.05] pt-3 text-[10px] text-zinc-600">
                      Last action: {item.latestAction} · {formatDate(item.latestReviewAt)}
                      {item.latestReviewNote ? <p className="mt-1 whitespace-pre-wrap text-zinc-500">{item.latestReviewNote}</p> : null}
                    </div>
                  )}
                </article>
              );
            }) : (
              <div className="rounded-2xl border border-dashed border-white/[0.1] bg-[#0d0d11] p-8 text-center">
                <Newspaper className="mx-auto size-5 text-zinc-700" />
                <p className="mt-3 text-xs text-zinc-400">No {queueStatus === "all" ? "" : statusLabel(queueStatus) + " "}newsroom items.</p>
              </div>
            )}
          </section>
        </>
      )}
    </main>
  );
}

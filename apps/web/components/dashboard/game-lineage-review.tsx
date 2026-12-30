"use client";

import { useState, type FormEvent } from "react";
import { CheckCircle2, CircleAlert, LoaderCircle, Network, Plus, RefreshCw, XCircle } from "lucide-react";

type RelationKind =
  | "sequel" | "prequel" | "spin_off" | "remake" | "remaster"
  | "expansion" | "crossover" | "spiritual_successor" | "same_universe" | "other";

type ReviewItem = {
  id: string;
  sourceGameId: string;
  sourceGameTitle: string;
  targetGameId: string;
  targetGameTitle: string;
  relationKind: RelationKind;
  reviewStatus: "pending" | "approved" | "rejected";
  reviewNote: string | null;
  createdAt: string;
  reviewedAt: string | null;
  reviewedByLabel: string | null;
  evidenceRecordId: string;
  evidenceUrl: string;
  evidenceRightsStatus: string;
  sourceName: string;
  sourceEnabled: boolean;
  sourceRedistributionStatus: string;
  sourcePolicyReviewed: boolean;
};

type GameOption = { id: string; title: string; slug: string | null };
type EvidenceOption = {
  id: string;
  evidenceUrl: string;
  rightsStatus: string;
  sourceName: string;
  sourceEnabled: boolean;
  redistributionStatus: string;
  sourcePolicyReviewed: boolean;
};

type QueueStatus = "pending" | "approved" | "rejected" | "all";
type BulkPreviewRow = {
  rowNumber: number;
  sourceGameId: string | null;
  sourceGameTitle: string | null;
  targetGameId: string | null;
  targetGameTitle: string | null;
  relationKind: string | null;
  evidenceRecordId: string | null;
  status: "ready" | "duplicate" | "invalid";
  issueCode: string | null;
  issueMessage: string | null;
  approvalEligible: boolean;
  approvalWarning: string | null;
};

type BulkPreview = {
  total: number;
  ready: number;
  duplicates: number;
  invalid: number;
  approvalBlocked: number;
  rows: BulkPreviewRow[];
};

type BulkImportOutcome = {
  batchId: string;
  batchLabel: string;
  submittedByLabel: string;
  total: number;
  created: number;
  duplicates: number;
  invalid: number;
};

type ApiPayload<T> = { data?: T; message?: string };

const BULK_JSON_EXAMPLE = `[
  {
    "sourceGameId": "SOURCE-GAME-UUID",
    "targetGameId": "TARGET-GAME-UUID",
    "relationKind": "sequel",
    "evidenceRecordId": "EVIDENCE-UUID"
  }
]`;

const RELATION_OPTIONS: { value: RelationKind; label: string }[] = [
  { value: "sequel", label: "Sequel" },
  { value: "prequel", label: "Prequel" },
  { value: "spin_off", label: "Spin-off" },
  { value: "remake", label: "Remake" },
  { value: "remaster", label: "Remaster" },
  { value: "expansion", label: "Expansion" },
  { value: "crossover", label: "Crossover" },
  { value: "spiritual_successor", label: "Spiritual successor" },
  { value: "same_universe", label: "Same universe" },
  { value: "other", label: "Other" },
];

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function safeEvidenceUrl(value: string): string | null {
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:" ? url.toString() : null;
  } catch {
    return null;
  }
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
}

export function GameLineageReview() {
  const [token, setToken] = useState("");
  const [connected, setConnected] = useState(false);
  const [items, setItems] = useState<ReviewItem[]>([]);
  const [queueStatus, setQueueStatus] = useState<QueueStatus>("pending");
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [sourceGameId, setSourceGameId] = useState("");
  const [targetGameId, setTargetGameId] = useState("");
  const [evidenceRecordId, setEvidenceRecordId] = useState("");
  const [relationKind, setRelationKind] = useState<RelationKind>("sequel");
  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});
  const [sourceGameQuery, setSourceGameQuery] = useState("");
  const [targetGameQuery, setTargetGameQuery] = useState("");
  const [sourceGameResults, setSourceGameResults] = useState<GameOption[]>([]);
  const [targetGameResults, setTargetGameResults] = useState<GameOption[]>([]);
  const [selectedSourceGame, setSelectedSourceGame] = useState<GameOption | null>(null);
  const [selectedTargetGame, setSelectedTargetGame] = useState<GameOption | null>(null);
  const [evidenceQuery, setEvidenceQuery] = useState("");
  const [evidenceResults, setEvidenceResults] = useState<EvidenceOption[]>([]);
  const [selectedEvidence, setSelectedEvidence] = useState<EvidenceOption | null>(null);
  const [lookupBusy, setLookupBusy] = useState<string | null>(null);
  const [reviewerLabel, setReviewerLabel] = useState("");
  const [bulkBatchLabel, setBulkBatchLabel] = useState("");
  const [bulkSubmittedByLabel, setBulkSubmittedByLabel] = useState("");
  const [bulkJson, setBulkJson] = useState(BULK_JSON_EXAMPLE);
  const [bulkPreview, setBulkPreview] = useState<BulkPreview | null>(null);
  const [bulkOutcome, setBulkOutcome] = useState<BulkImportOutcome | null>(null);
  const [bulkBusy, setBulkBusy] = useState<"preview" | "commit" | null>(null);

  async function load(nextToken = token, nextStatus: QueueStatus = queueStatus) {
    if (!nextToken) return;
    setLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/game-lineage?status=" + encodeURIComponent(nextStatus), {
        headers: { Authorization: "Bearer " + nextToken },
        cache: "no-store",
      });
      const payload = await response.json() as ApiPayload<ReviewItem[]>;
      if (!response.ok) throw new Error(payload.message ?? "The lineage review queue could not be loaded.");
      setItems(payload.data ?? []);
      setConnected(true);
    } catch (loadError) {
      setConnected(false);
      setError(loadError instanceof Error ? loadError.message : "The lineage review queue could not be loaded.");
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
    await load(token.trim());
  }

  function disconnect() {
    setConnected(false);
    setToken("");
    setItems([]);
    setQueueStatus("pending");
    setReviewNotes({});
    setSourceGameQuery("");
    setTargetGameQuery("");
    setSourceGameResults([]);
    setTargetGameResults([]);
    setSelectedSourceGame(null);
    setSelectedTargetGame(null);
    setEvidenceQuery("");
    setEvidenceResults([]);
    setSelectedEvidence(null);
    setSourceGameId("");
    setTargetGameId("");
    setEvidenceRecordId("");
    setReviewerLabel("");
    setBulkPreview(null);
    setBulkOutcome(null);
    setBulkBusy(null);
    setError(null);
    setNotice(null);
  }

  async function searchGames(side: "source" | "target") {
    const query = (side === "source" ? sourceGameQuery : targetGameQuery).trim();
    if (query.length < 2) {
      setError("Enter at least two characters to search games.");
      return;
    }
    setLookupBusy(side);
    setError(null);
    try {
      const params = new URLSearchParams({ lookup: "games", q: query });
      const response = await fetch("/api/game-lineage?" + params.toString(), {
        headers: { Authorization: "Bearer " + token },
        cache: "no-store",
      });
      const payload = await response.json() as ApiPayload<GameOption[]>;
      if (!response.ok) throw new Error(payload.message ?? "The game directory could not be searched.");
      if (side === "source") setSourceGameResults(payload.data ?? []);
      else setTargetGameResults(payload.data ?? []);
    } catch (searchError) {
      setError(searchError instanceof Error ? searchError.message : "The game directory could not be searched.");
    } finally {
      setLookupBusy(null);
    }
  }

  async function searchEvidence() {
    const query = evidenceQuery.trim();
    if (query.length < 2) {
      setError("Enter at least two characters to search evidence.");
      return;
    }
    setLookupBusy("evidence");
    setError(null);
    try {
      const params = new URLSearchParams({ lookup: "evidence", q: query });
      const response = await fetch("/api/game-lineage?" + params.toString(), {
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

  async function createRelation(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (![sourceGameId, targetGameId, evidenceRecordId].every((value) => UUID_PATTERN.test(value.trim()))) {
      setError("Select both games and an evidence record from the search results.");
      return;
    }
    if (sourceGameId.trim() === targetGameId.trim()) {
      setError("A game cannot be related to itself.");
      return;
    }
    setBusyId("create");
    setError(null);
    setNotice(null);
    try {
      const response = await fetch("/api/game-lineage", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + token,
        },
        body: JSON.stringify({
          sourceGameId: sourceGameId.trim(),
          targetGameId: targetGameId.trim(),
          evidenceRecordId: evidenceRecordId.trim(),
          relationKind,
        }),
      });
      const payload = await response.json() as ApiPayload<{ id: string }>;
      if (!response.ok) throw new Error(payload.message ?? "The game relationship could not be created.");
      setNotice("Relationship added to the pending review queue. It is not visible on public profiles.");
      setSourceGameId("");
      setTargetGameId("");
      setEvidenceRecordId("");
      setSourceGameQuery("");
      setTargetGameQuery("");
      setEvidenceQuery("");
      setSourceGameResults([]);
      setTargetGameResults([]);
      setEvidenceResults([]);
      setSelectedSourceGame(null);
      setSelectedTargetGame(null);
      setSelectedEvidence(null);
      setQueueStatus("pending");
      await load(token, "pending");
    } catch (createError) {
      setError(createError instanceof Error ? createError.message : "The game relationship could not be created.");
    } finally {
      setBusyId(null);
    }
  }

  function parseBulkRows(): unknown[] {
    const parsed: unknown = JSON.parse(bulkJson);
    if (!Array.isArray(parsed)) {
      throw new Error("The import file must contain a JSON array of rows.");
    }
    if (parsed.length < 1 || parsed.length > 250) {
      throw new Error("The import must contain between 1 and 250 rows.");
    }
    return parsed;
  }

  async function previewBulkImport() {
    if (!bulkBatchLabel.trim() || !bulkSubmittedByLabel.trim()) {
      setError("Enter a batch label and a self-declared submitter label before previewing.");
      return;
    }
    let rows: unknown[];
    try {
      rows = parseBulkRows();
    } catch (parseError) {
      setError(parseError instanceof Error ? parseError.message : "The JSON import could not be parsed.");
      return;
    }

    setBulkBusy("preview");
    setBulkOutcome(null);
    setBulkPreview(null);
    setError(null);
    setNotice(null);
    try {
      const response = await fetch("/api/game-lineage", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + token,
        },
        body: JSON.stringify({
          mode: "bulk_preview",
          batchLabel: bulkBatchLabel.trim(),
          submittedByLabel: bulkSubmittedByLabel.trim(),
          rows,
        }),
      });
      const payload = await response.json() as ApiPayload<BulkPreview>;
      if (!response.ok) throw new Error(payload.message ?? "The lineage import preview could not be generated.");
      if (!payload.data) throw new Error("The server returned an empty import preview.");
      setBulkPreview(payload.data);
    } catch (previewError) {
      setError(previewError instanceof Error ? previewError.message : "The lineage import preview could not be generated.");
    } finally {
      setBulkBusy(null);
    }
  }

  async function commitBulkImport() {
    if (!bulkPreview || bulkPreview.ready < 1) {
      setError("Preview the import and resolve invalid rows before creating pending relationships.");
      return;
    }
    let rows: unknown[];
    try {
      rows = parseBulkRows();
    } catch (parseError) {
      setError(parseError instanceof Error ? parseError.message : "The JSON import could not be parsed.");
      return;
    }

    setBulkBusy("commit");
    setError(null);
    setNotice(null);
    try {
      const response = await fetch("/api/game-lineage", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + token,
        },
        body: JSON.stringify({
          mode: "bulk_commit",
          batchLabel: bulkBatchLabel.trim(),
          submittedByLabel: bulkSubmittedByLabel.trim(),
          rows,
        }),
      });
      const payload = await response.json() as ApiPayload<BulkImportOutcome>;
      if (!response.ok) throw new Error(payload.message ?? "The lineage batch could not be imported.");
      if (!payload.data) throw new Error("The server returned an empty import result.");
      setBulkOutcome(payload.data);
      setBulkPreview(null);
      setNotice(
        "Batch " + payload.data.batchLabel + ": " + payload.data.created +
        " pending relationships created, " + payload.data.duplicates +
        " duplicates skipped, " + payload.data.invalid + " invalid rows skipped. No relationship was approved.",
      );
      setQueueStatus("pending");
      await load(token, "pending");
    } catch (commitError) {
      setError(commitError instanceof Error ? commitError.message : "The lineage batch could not be imported.");
    } finally {
      setBulkBusy(null);
    }
  }

  async function decide(item: ReviewItem, reviewStatus: "approved" | "rejected") {
    if (!reviewerLabel.trim() || reviewerLabel.trim().length > 120) {
      setError("Enter a self-declared reviewer label of 1–120 characters before reviewing a relationship.");
      return;
    }
    setBusyId(item.id);
    setError(null);
    setNotice(null);
    try {
      const response = await fetch("/api/game-lineage", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + token,
        },
        body: JSON.stringify({
          relationId: item.id,
          reviewStatus,
          reviewerLabel: reviewerLabel.trim(),
          reviewNote: reviewNotes[item.id]?.trim() || null,
        }),
      });
      const payload = await response.json() as ApiPayload<{ id: string }>;
      if (!response.ok) throw new Error(payload.message ?? "The game relationship could not be reviewed.");
      setNotice(reviewStatus === "approved" ? "Game relationship approved and now eligible for public profiles." : "Game relationship rejected.");
      setReviewNotes((current) => {
        const next = { ...current };
        delete next[item.id];
        return next;
      });
      await load();
    } catch (decisionError) {
      setError(decisionError instanceof Error ? decisionError.message : "The game relationship could not be reviewed.");
    } finally {
      setBusyId(null);
    }
  }

  const canApprove = (item: ReviewItem) =>
    item.evidenceRightsStatus === "allowed" &&
    item.sourceEnabled &&
    item.sourceRedistributionStatus === "allowed" &&
    item.sourcePolicyReviewed;

  return (
    <main className="mx-auto w-full max-w-[1180px] space-y-6 p-4 pb-12 md:p-8">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-[10px] font-semibold tracking-[0.18em] text-zinc-500">
            <Network className="size-3.5" /> EDITORIAL TOOLS
          </div>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-white">Game lineage review</h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-zinc-500">
            Curate evidence-backed sequel, prequel, remake and related-game connections. New relationships stay private until a reviewer approves them.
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
            <input
              type="password"
              autoComplete="off"
              value={token}
              onChange={(event) => setToken(event.target.value)}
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
          <section className="rounded-2xl border border-white/[0.08] bg-[#101014] p-5">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-medium text-white">Add a game relationship</h2>
                <p className="mt-1 text-xs text-zinc-500">Search for the two canonical games and the supporting evidence record. This action only creates a pending item.</p>
              </div>
              <button type="button" onClick={() => void load()} disabled={loading} className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/[0.08] px-2.5 text-[10px] text-zinc-400 hover:text-white disabled:opacity-40">
                <RefreshCw className={"size-3 " + (loading ? "animate-spin" : "")} /> Refresh
              </button>
            </div>
            <form onSubmit={createRelation} className="mt-4 grid gap-3 md:grid-cols-2">
              <div className="space-y-2 text-[10px] text-zinc-500">
                <label htmlFor="source-game-search">Source game</label>
                <div className="flex gap-2">
                  <input id="source-game-search" value={sourceGameQuery} onChange={(event) => {
                    setSourceGameQuery(event.target.value);
                    setSelectedSourceGame(null);
                    setSourceGameId("");
                    setSourceGameResults([]);
                  }} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); void searchGames("source"); } }} placeholder="Search title…" className="h-9 min-w-0 flex-1 rounded-lg border border-white/[0.08] bg-[#08080b] px-3 text-xs text-zinc-200 outline-none focus:border-white/20" />
                  <button type="button" onClick={() => void searchGames("source")} disabled={lookupBusy === "source"} className="h-9 rounded-lg border border-white/[0.1] px-3 text-[10px] text-zinc-300 disabled:opacity-40">{lookupBusy === "source" ? "…" : "Search"}</button>
                </div>
                {selectedSourceGame ? (
                  <div className="flex items-center justify-between gap-2 rounded-lg border border-emerald-500/20 bg-emerald-500/[0.04] px-3 py-2 text-emerald-200/90">
                    <span className="truncate">{selectedSourceGame.title}</span>
                    <button type="button" onClick={() => { setSelectedSourceGame(null); setSourceGameId(""); }} className="text-[9px] text-zinc-500 underline">Clear</button>
                  </div>
                ) : sourceGameResults.length ? (
                  <div className="max-h-36 space-y-1 overflow-y-auto rounded-lg border border-white/[0.06] bg-[#08080b] p-1">
                    {sourceGameResults.map((game) => (
                      <button key={game.id} type="button" onClick={() => {
                        setSelectedSourceGame(game); setSourceGameId(game.id); setSourceGameQuery(game.title); setSourceGameResults([]);
                      }} className="block w-full rounded-md px-2 py-2 text-left text-[10px] text-zinc-300 hover:bg-white/[0.05]">
                        {game.title}
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>

              <div className="space-y-2 text-[10px] text-zinc-500">
                <label htmlFor="target-game-search">Target game</label>
                <div className="flex gap-2">
                  <input id="target-game-search" value={targetGameQuery} onChange={(event) => {
                    setTargetGameQuery(event.target.value);
                    setSelectedTargetGame(null);
                    setTargetGameId("");
                    setTargetGameResults([]);
                  }} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); void searchGames("target"); } }} placeholder="Search title…" className="h-9 min-w-0 flex-1 rounded-lg border border-white/[0.08] bg-[#08080b] px-3 text-xs text-zinc-200 outline-none focus:border-white/20" />
                  <button type="button" onClick={() => void searchGames("target")} disabled={lookupBusy === "target"} className="h-9 rounded-lg border border-white/[0.1] px-3 text-[10px] text-zinc-300 disabled:opacity-40">{lookupBusy === "target" ? "…" : "Search"}</button>
                </div>
                {selectedTargetGame ? (
                  <div className="flex items-center justify-between gap-2 rounded-lg border border-emerald-500/20 bg-emerald-500/[0.04] px-3 py-2 text-emerald-200/90">
                    <span className="truncate">{selectedTargetGame.title}</span>
                    <button type="button" onClick={() => { setSelectedTargetGame(null); setTargetGameId(""); }} className="text-[9px] text-zinc-500 underline">Clear</button>
                  </div>
                ) : targetGameResults.length ? (
                  <div className="max-h-36 space-y-1 overflow-y-auto rounded-lg border border-white/[0.06] bg-[#08080b] p-1">
                    {targetGameResults.map((game) => (
                      <button key={game.id} type="button" onClick={() => {
                        setSelectedTargetGame(game); setTargetGameId(game.id); setTargetGameQuery(game.title); setTargetGameResults([]);
                      }} className="block w-full rounded-md px-2 py-2 text-left text-[10px] text-zinc-300 hover:bg-white/[0.05]">
                        {game.title}
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>

              <label className="space-y-1.5 text-[10px] text-zinc-500">
                Relationship kind (describes target relative to source)
                <select value={relationKind} onChange={(event) => setRelationKind(event.target.value as RelationKind)} className="h-9 w-full rounded-lg border border-white/[0.08] bg-[#08080b] px-3 text-xs text-zinc-200 outline-none">
                  {RELATION_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                </select>
              </label>

              <div className="space-y-2 text-[10px] text-zinc-500">
                <label htmlFor="lineage-evidence-search">Evidence record</label>
                <div className="flex gap-2">
                  <input id="lineage-evidence-search" value={evidenceQuery} onChange={(event) => {
                    setEvidenceQuery(event.target.value);
                    setSelectedEvidence(null);
                    setEvidenceRecordId("");
                    setEvidenceResults([]);
                  }} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); void searchEvidence(); } }} placeholder="Search evidence URL or source note…" className="h-9 min-w-0 flex-1 rounded-lg border border-white/[0.08] bg-[#08080b] px-3 text-xs text-zinc-200 outline-none focus:border-white/20" />
                  <button type="button" onClick={() => void searchEvidence()} disabled={lookupBusy === "evidence"} className="h-9 rounded-lg border border-white/[0.1] px-3 text-[10px] text-zinc-300 disabled:opacity-40">{lookupBusy === "evidence" ? "…" : "Search"}</button>
                </div>
                {selectedEvidence ? (
                  <div className="rounded-lg border border-emerald-500/20 bg-emerald-500/[0.04] px-3 py-2 text-[10px] text-emerald-200/90">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate">{selectedEvidence.sourceName} · {selectedEvidence.rightsStatus}</span>
                      <button type="button" onClick={() => { setSelectedEvidence(null); setEvidenceRecordId(""); }} className="text-[9px] text-zinc-500 underline">Clear</button>
                    </div>
                    <div className="mt-1 break-all text-[9px] text-zinc-500">{selectedEvidence.evidenceUrl}</div>
                  </div>
                ) : evidenceResults.length ? (
                  <div className="max-h-40 space-y-1 overflow-y-auto rounded-lg border border-white/[0.06] bg-[#08080b] p-1">
                    {evidenceResults.map((evidence) => (
                      <button key={evidence.id} type="button" onClick={() => {
                        setSelectedEvidence(evidence); setEvidenceRecordId(evidence.id); setEvidenceQuery(evidence.evidenceUrl); setEvidenceResults([]);
                      }} className="block w-full rounded-md px-2 py-2 text-left hover:bg-white/[0.05]">
                        <span className="block text-[10px] text-zinc-300">{evidence.sourceName} · {evidence.rightsStatus}</span>
                        <span className="mt-0.5 block truncate text-[9px] text-zinc-600">{evidence.evidenceUrl}</span>
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>

              <div className="flex items-center justify-between gap-3 md:col-span-2">
                <p className="text-[10px] text-zinc-600">Approval is a separate step and re-checks source/evidence redistribution rights.</p>
                <button type="submit" disabled={busyId === "create"} className="inline-flex h-9 items-center gap-2 rounded-lg border border-white/[0.12] bg-white/[0.04] px-3 text-xs text-white hover:bg-white/[0.08] disabled:opacity-40">
                  {busyId === "create" ? <LoaderCircle className="size-3.5 animate-spin" /> : <Plus className="size-3.5" />} Add pending
                </button>
              </div>
            </form>
          </section>

          <section className="rounded-2xl border border-white/[0.08] bg-[#101014] p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-sm font-medium text-white">Bulk import game relationships</h2>
                <p className="mt-1 max-w-2xl text-xs leading-relaxed text-zinc-500">
                  Import up to 250 evidence-linked rows from JSON. Preview checks game IDs, relation kinds, evidence records and duplicates before any write.
                </p>
              </div>
              <span className="rounded-full border border-amber-500/20 px-2 py-1 text-[9px] uppercase tracking-wide text-amber-300/80">Pending only</span>
            </div>

            <div className="mt-4 grid gap-3 md:grid-cols-2">
              <label className="space-y-1.5 text-[10px] text-zinc-500">
                Batch label
                <input value={bulkBatchLabel} onChange={(event) => {
                  setBulkBatchLabel(event.target.value);
                  setBulkPreview(null);
                  setBulkOutcome(null);
                }} maxLength={120} placeholder="e.g. Verified sequel references — December 2026" className="h-9 w-full rounded-lg border border-white/[0.08] bg-[#08080b] px-3 text-xs text-zinc-200 outline-none focus:border-white/20" />
              </label>
              <label className="space-y-1.5 text-[10px] text-zinc-500">
                Submitted by (self-declared label)
                <input value={bulkSubmittedByLabel} onChange={(event) => {
                  setBulkSubmittedByLabel(event.target.value);
                  setBulkPreview(null);
                  setBulkOutcome(null);
                }} maxLength={120} placeholder="Operator display name" className="h-9 w-full rounded-lg border border-white/[0.08] bg-[#08080b] px-3 text-xs text-zinc-200 outline-none focus:border-white/20" />
              </label>
            </div>

            <label className="mt-3 block space-y-1.5 text-[10px] text-zinc-500">
              JSON import rows
              <textarea value={bulkJson} onChange={(event) => {
                setBulkJson(event.target.value);
                setBulkPreview(null);
                setBulkOutcome(null);
              }} rows={9} spellCheck={false} className="w-full resize-y rounded-lg border border-white/[0.08] bg-[#08080b] px-3 py-2 font-mono text-[10px] leading-relaxed text-zinc-200 outline-none focus:border-white/20" />
            </label>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
              <label className="flex items-center gap-2 text-[10px] text-zinc-500">
                <input type="file" accept=".json,application/json" onChange={async (event) => {
                  const file = event.currentTarget.files?.[0];
                  if (!file) return;
                  if (file.size > 240 * 1024) {
                    setError("JSON import files must be 240 KiB or smaller.");
                    event.currentTarget.value = "";
                    return;
                  }
                  try {
                    const text = await file.text();
                    setBulkJson(text);
                    setBulkPreview(null);
                    setBulkOutcome(null);
                    setError(null);
                  } catch {
                    setError("The selected JSON file could not be read.");
                  }
                  event.currentTarget.value = "";
                }} className="max-w-[220px] text-[10px] text-zinc-500 file:mr-2 file:rounded-md file:border-0 file:bg-white/[0.06] file:px-2 file:py-1 file:text-[10px] file:text-zinc-300" />
                Load JSON file
              </label>
              <div className="flex gap-2">
                <button type="button" onClick={() => void previewBulkImport()} disabled={bulkBusy !== null} className="inline-flex h-9 items-center gap-2 rounded-lg border border-white/[0.12] px-3 text-xs text-zinc-200 hover:bg-white/[0.05] disabled:opacity-40">
                  {bulkBusy === "preview" ? <LoaderCircle className="size-3.5 animate-spin" /> : <RefreshCw className="size-3.5" />} Preview
                </button>
                <button type="button" onClick={() => void commitBulkImport()} disabled={bulkBusy !== null || !bulkPreview || bulkPreview.ready < 1} className="inline-flex h-9 items-center gap-2 rounded-lg bg-white px-3 text-xs font-semibold text-black disabled:opacity-40">
                  {bulkBusy === "commit" ? <LoaderCircle className="size-3.5 animate-spin" /> : <Plus className="size-3.5" />} Create pending rows
                </button>
              </div>
            </div>

            {bulkPreview ? (
              <div className="mt-4 rounded-xl border border-white/[0.08] bg-[#08080b] p-3">
                <div className="flex flex-wrap gap-x-4 gap-y-1 text-[10px] text-zinc-400">
                  <span>{bulkPreview.total} rows</span>
                  <span className="text-emerald-300/80">{bulkPreview.ready} ready</span>
                  <span className="text-amber-300/80">{bulkPreview.duplicates} duplicates</span>
                  <span className="text-red-300/80">{bulkPreview.invalid} invalid</span>
                  <span>{bulkPreview.approvalBlocked} have source/evidence policy warnings</span>
                </div>
                <div className="mt-3 max-h-64 space-y-1 overflow-y-auto">
                  {bulkPreview.rows.map((row) => (
                    <div key={row.rowNumber} className="flex flex-wrap items-start justify-between gap-2 border-t border-white/[0.04] py-2 text-[10px]">
                      <div className="min-w-0 flex-1">
                        <div className="text-zinc-300">
                          #{row.rowNumber} · {row.sourceGameTitle ?? row.sourceGameId ?? "Unknown source"}
                          <span className="mx-1 text-zinc-600">→</span>
                          {row.targetGameTitle ?? row.targetGameId ?? "Unknown target"}
                          {row.relationKind ? <span className="ml-2 text-zinc-500">{row.relationKind}</span> : null}
                        </div>
                        {row.issueMessage ? <p className="mt-1 text-red-300/75">{row.issueMessage}</p> : null}
                        {row.approvalWarning ? <p className="mt-1 text-amber-300/70">{row.approvalWarning}</p> : null}
                      </div>
                      <span className={"shrink-0 uppercase tracking-wide " + (row.status === "ready" ? "text-emerald-300/80" : row.status === "duplicate" ? "text-amber-300/80" : "text-red-300/80")}>
                        {row.status}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}

            {bulkOutcome ? (
              <p className="mt-3 text-[10px] text-emerald-300/80">
                Saved batch {bulkOutcome.batchId}: {bulkOutcome.created} pending, {bulkOutcome.duplicates} duplicates, {bulkOutcome.invalid} invalid. Submitted by: {bulkOutcome.submittedByLabel} (self-declared).
              </p>
            ) : null}
            <p className="mt-3 text-[10px] leading-relaxed text-zinc-600">
              Import labels are self-declared, not verified account identities. Every created relation remains pending. Approval is still a separate action and re-checks source/evidence redistribution rights.
            </p>
          </section>

          <section className="space-y-3">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <div className="text-[9px] font-semibold tracking-[0.16em] text-zinc-600">MODERATION QUEUE</div>
                <h2 className="mt-1 text-base font-semibold text-white">
                  {queueStatus === "all" ? "All relationships" : queueStatus[0].toUpperCase() + queueStatus.slice(1) + " relationships"}
                  <span className="ml-1 text-xs font-normal text-zinc-600">{items.length}</span>
                </h2>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <label className="flex items-center gap-2 text-[10px] text-zinc-500">
                  Reviewer label (self-declared)
                  <input value={reviewerLabel} onChange={(event) => setReviewerLabel(event.target.value)} maxLength={120} placeholder="Reviewer display name" className="h-8 w-40 rounded-lg border border-white/[0.08] bg-[#08080b] px-2.5 text-[10px] text-zinc-300 outline-none focus:border-white/20" />
                </label>
                <label className="flex items-center gap-2 text-[10px] text-zinc-500">
                Status
                <select
                  value={queueStatus}
                  onChange={(event) => {
                    const nextStatus = event.target.value as QueueStatus;
                    setQueueStatus(nextStatus);
                    void load(token, nextStatus);
                  }}
                  className="h-8 rounded-lg border border-white/[0.08] bg-[#08080b] px-2.5 text-[10px] text-zinc-300 outline-none focus:border-white/20"
                >
                  <option value="pending">Pending</option>
                  <option value="approved">Approved</option>
                  <option value="rejected">Rejected</option>
                  <option value="all">All</option>
                </select>
                </label>
              </div>
            </div>
            {items.length ? items.map((item) => {
              const isPending = item.reviewStatus === "pending";
              const eligible = isPending && canApprove(item);
              return (
                <article key={item.id} className="rounded-2xl border border-white/[0.08] bg-[#101014] p-4 md:p-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-2 text-sm text-white">
                      <span className="truncate font-medium">{item.sourceGameTitle}</span>
                      <span className="shrink-0 text-[10px] uppercase tracking-wide text-zinc-600">{item.relationKind.replaceAll("_", " ")}</span>
                      <span className="shrink-0 text-zinc-600">→</span>
                      <span className="truncate font-medium">{item.targetGameTitle}</span>
                    </div>
                    <span className={"text-[9px] uppercase tracking-[0.14em] " + (item.reviewStatus === "approved" ? "text-emerald-300/80" : item.reviewStatus === "rejected" ? "text-red-300/75" : "text-amber-300/70")}>
                      {item.reviewStatus === "pending" ? "Pending review" : item.reviewStatus}
                    </span>
                  </div>
                  <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[10px] text-zinc-600">
                    <span>Source: {item.sourceName}</span>
                    <span>Evidence rights: {item.evidenceRightsStatus}</span>
                    <span>Source policy: {item.sourceEnabled && item.sourcePolicyReviewed && item.sourceRedistributionStatus === "allowed" ? "approved" : "blocked / unreviewed"}</span>
                    <span>Added {formatDate(item.createdAt)}</span>
                  </div>
                  {safeEvidenceUrl(item.evidenceUrl) ? (
                    <a href={safeEvidenceUrl(item.evidenceUrl)!} target="_blank" rel="noreferrer" className="mt-2 inline-block break-all text-[10px] text-zinc-400 underline decoration-white/15 underline-offset-2 hover:text-white">
                      Open evidence
                    </a>
                  ) : (
                    <span className="mt-2 inline-block text-[10px] text-amber-300/70">Evidence URL is not a safe HTTP(S) link.</span>
                  )}
                  {isPending ? (
                    <>
                      <label className="mt-4 block space-y-1.5 text-[10px] text-zinc-500">
                        Review note (optional)
                        <textarea value={reviewNotes[item.id] ?? ""} onChange={(event) => setReviewNotes((current) => ({ ...current, [item.id]: event.target.value }))} maxLength={1000} rows={2} placeholder="What supports or contradicts this relationship?" className="w-full resize-y rounded-lg border border-white/[0.08] bg-[#08080b] px-3 py-2 text-xs text-zinc-200 outline-none focus:border-white/20" />
                      </label>
                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                        {!eligible ? (
                          <span className="text-[10px] text-amber-300/70">Approval disabled until source policy and evidence rights are approved.</span>
                        ) : <span className="text-[10px] text-emerald-300/70">Source and evidence are eligible for publication.</span>}
                        <div className="flex gap-2">
                          <button type="button" disabled={busyId === item.id || !reviewerLabel.trim()} onClick={() => void decide(item, "rejected")} className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-red-500/20 px-3 text-[10px] text-red-300/80 hover:bg-red-500/[0.06] disabled:opacity-40">
                            {busyId === item.id ? <LoaderCircle className="size-3 animate-spin" /> : <XCircle className="size-3" />} Reject
                          </button>
                          <button type="button" disabled={busyId === item.id || !eligible || !reviewerLabel.trim()} onClick={() => void decide(item, "approved")} className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-emerald-500/20 bg-emerald-500/[0.05] px-3 text-[10px] text-emerald-200/90 hover:bg-emerald-500/[0.1] disabled:opacity-40">
                            {busyId === item.id ? <LoaderCircle className="size-3 animate-spin" /> : <CheckCircle2 className="size-3" />} Approve
                          </button>
                        </div>
                      </div>
                    </>
                  ) : (
                    <div className="mt-3 border-t border-white/[0.05] pt-3 text-[10px] text-zinc-600">
                      Reviewed {item.reviewedAt ? formatDate(item.reviewedAt) : "at an unknown time"}.
                      {item.reviewedByLabel ? <span className="ml-1">by {item.reviewedByLabel} (self-declared).</span> : null}
                      {item.reviewNote ? <p className="mt-1 whitespace-pre-wrap text-zinc-500">{item.reviewNote}</p> : <span className="ml-1">No review note was saved.</span>}
                    </div>
                  )}
                </article>
              );
            }) : (
              <div className="rounded-2xl border border-dashed border-white/[0.1] bg-[#0d0d11] p-8 text-center">
                <Network className="mx-auto size-5 text-zinc-700" />
                <p className="mt-3 text-xs text-zinc-400">No {queueStatus === "all" ? "" : queueStatus + " "}game relationships.</p>
              </div>
            )}
          </section>
        </>
      )}
    </main>
  );
}

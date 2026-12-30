import Link from "next/link";
import { ArrowLeft, ArrowRight, CheckCircle2, Database, Info, Search } from "lucide-react";
import type { SectionConfig } from "@/lib/sections";

export type SectionRecordPage = {
  records: Array<{ id: string; cells: string[]; href?: string }>;
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
};

export type SectionDataState = "not_configured" | "connected" | "unavailable";

export type SectionQueryFilters = {
  q?: string;
  country?: string;
  status?: string;
  platform?: string;
};

function buildPageHref(page: number, filters: SectionQueryFilters) {
  const params = new URLSearchParams();
  if (filters.q) params.set("q", filters.q);
  if (filters.country) params.set("country", filters.country);
  if (filters.status) params.set("status", filters.status);
  if (filters.platform) params.set("platform", filters.platform);
  params.set("page", String(page));
  return "?" + params.toString();
}

export function SectionPage({
  config,
  dataState = "not_configured",
  recordPage,
  filters = {},
}: {
  config: SectionConfig;
  dataState?: SectionDataState;
  recordPage?: SectionRecordPage;
  filters?: SectionQueryFilters;
}) {
  const Icon = config.icon;
  const records = recordPage?.records ?? [];
  const total = recordPage?.total ?? 0;
  const currentPage = recordPage?.page ?? 1;
  const totalPages = recordPage?.totalPages ?? 0;
  const isGamesDirectory = config.title === "Games library";
  const isIngestionActivity = config.title === "Data activity";
  const isReleaseCalendar = config.title === "Release calendar";
  const isAwardResults = config.title === "Awards & recognition";
  const isFinancialDirectory = config.title === "Financial insights";
  const isMarketDirectory = config.title === "Public companies";
  const supportsDirectorySearch = [
    "Developers", "Publishers", "Games library", "Countries", "Cities", "Data activity",
    "Release calendar", "Franchises", "Awards & recognition", "Industry recognition", "Stores & distribution",
    "Financial insights", "Public companies", "Newsroom", "Game updates", "Monthly reports",
  ].includes(config.title);
  const supportsCountryFilter = ["Developers", "Publishers", "Games library", "Cities"].includes(config.title);
  const isCityDirectory = config.title === "Cities";
  const connected = dataState === "connected";

  let statusLabel = "Data module not connected";
  let statusClass = "border-amber-500/15 bg-amber-500/[0.06] text-amber-300/80";
  if (connected) {
    statusLabel = "Database connected · " + total.toLocaleString("en-US") + " records";
    statusClass = "border-emerald-500/15 bg-emerald-500/[0.06] text-emerald-300/80";
  } else if (dataState === "unavailable") {
    statusLabel = "Data source temporarily unavailable";
    statusClass = "border-amber-500/15 bg-amber-500/[0.06] text-amber-300/80";
  }

  return (
    <div className="space-y-7">
      <section className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
        <div>
          <div className="mb-2 text-[9px] font-semibold tracking-[0.18em] text-[#e25a60]">{config.eyebrow}</div>
          <div className="flex items-center gap-3">
            <div className="flex size-10 items-center justify-center rounded-xl border border-red-500/15 bg-red-500/[0.07] text-[#e25a60]">
              <Icon className="size-5" strokeWidth={1.7} />
            </div>
            <h1 className="text-[26px] font-semibold tracking-[-0.04em] text-white sm:text-[30px]">{config.title}</h1>
          </div>
          <p className="mt-3 max-w-[720px] text-[12px] leading-relaxed text-zinc-500 sm:text-[13px]">{config.description}</p>
        </div>
        <div className={`inline-flex h-9 w-fit items-center gap-2 rounded-lg border px-3 text-[10px] font-medium ${statusClass}`}>
          <span className={`size-1.5 rounded-full ${connected ? "bg-emerald-400" : "bg-amber-400"}`} />
          {statusLabel}
        </div>
      </section>

      <section className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-white/[0.07] bg-[#101013] p-4">
          <div className="text-[9px] font-semibold tracking-[0.14em] text-zinc-600">DATA SCOPE</div>
          <p className="mt-3 text-[11px] leading-relaxed text-zinc-300">{config.dataScope}</p>
        </div>
        <div className="rounded-xl border border-white/[0.07] bg-[#101013] p-4 sm:col-span-2">
          <div className="text-[9px] font-semibold tracking-[0.14em] text-zinc-600">PLANNED CAPABILITIES</div>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            {config.capabilities.map((capability) => (
              <div key={capability} className="flex items-start gap-2 text-[10px] leading-relaxed text-zinc-400">
                <CheckCircle2 className="mt-0.5 size-3 shrink-0 text-zinc-700" />
                {capability}
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="overflow-hidden rounded-xl border border-white/[0.07] bg-[#101013]">
        <div className="flex flex-col gap-3 border-b border-white/[0.06] p-4 sm:px-5 sm:py-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="text-[9px] font-semibold tracking-[0.16em] text-zinc-600">
                {isIngestionActivity ? "INGESTION HISTORY" : config.title === "Data sources" ? "SOURCE REGISTRY" : "CANONICAL DIRECTORY"}
              </div>
              <h2 className="mt-1 text-[13px] font-semibold text-zinc-200">
                {isIngestionActivity ? "Ingestion runs" : config.title === "Data sources" ? "Registered sources" : "Records"}
              </h2>
            </div>
            {recordPage ? (
              <span className="text-[10px] text-zinc-600">{total.toLocaleString("en-US")} records · {recordPage.pageSize} per page</span>
            ) : null}
          </div>
          {supportsDirectorySearch && connected ? (
            <form method="get" className="flex flex-wrap items-center gap-2">
              <label className="flex h-9 min-w-[190px] flex-1 items-center gap-2 rounded-lg border border-white/[0.07] bg-[#0c0c0f] px-3">
                <Search className="size-3.5 shrink-0 text-zinc-600" />
                <input
                  type="search"
                  name="q"
                  defaultValue={filters.q ?? ""}
                  placeholder={isIngestionActivity ? "Search source or connector…" : config.title === "Countries" ? "Search country or ISO code…" : isCityDirectory ? "Search city, region or country…" : isReleaseCalendar ? "Search game or platform…" : config.title === "Franchises" ? "Search franchise or series…" : isAwardResults ? "Search award, category or nominee…" : "Search records…" }
                  className="min-w-0 flex-1 bg-transparent text-[10px] text-zinc-300 outline-none placeholder:text-zinc-700"
                  aria-label="Search records"
                  maxLength={100}
                />
              </label>
              {supportsCountryFilter ? (
                <label className="flex h-9 items-center rounded-lg border border-white/[0.07] bg-[#0c0c0f] px-2.5">
                  <input
                    type="text"
                    name="country"
                    defaultValue={filters.country ?? ""}
                    placeholder="Country"
                    aria-label="Filter by ISO country code"
                    maxLength={2}
                    className="w-[66px] bg-transparent text-center text-[10px] uppercase text-zinc-300 outline-none placeholder:normal-case placeholder:text-zinc-700"
                  />
                </label>
              ) : null}
              {isGamesDirectory ? (
                <>
                  <select
                    name="status"
                    defaultValue={filters.status ?? ""}
                    aria-label="Filter by development status"
                    className="h-9 rounded-lg border border-white/[0.07] bg-[#0c0c0f] px-2.5 text-[10px] text-zinc-400 outline-none"
                  >
                    <option value="">All statuses</option>
                    <option value="rumoured">Rumoured</option>
                    <option value="announced">Announced</option>
                    <option value="in_development">In development</option>
                    <option value="early_access">Early access</option>
                    <option value="released">Released</option>
                    <option value="cancelled">Cancelled</option>
                  </select>
                  <input
                    type="text"
                    name="platform"
                    defaultValue={filters.platform ?? ""}
                    placeholder="Platform key"
                    aria-label="Filter by platform key"
                    maxLength={80}
                    className="h-9 w-[110px] rounded-lg border border-white/[0.07] bg-[#0c0c0f] px-2.5 text-[10px] text-zinc-300 outline-none placeholder:text-zinc-700"
                  />
                </>
              ) : isIngestionActivity ? (
                <select
                  name="status"
                  defaultValue={filters.status ?? ""}
                  aria-label="Filter by ingestion status"
                  className="h-9 rounded-lg border border-white/[0.07] bg-[#0c0c0f] px-2.5 text-[10px] text-zinc-400 outline-none"
                >
                  <option value="">All run statuses</option>
                  <option value="queued">Queued</option>
                  <option value="running">Running</option>
                  <option value="succeeded">Succeeded</option>
                  <option value="partial">Partial</option>
                  <option value="failed">Failed</option>
                  <option value="cancelled">Cancelled</option>
                </select>
              ) : isReleaseCalendar ? (
                <select name="status" defaultValue={filters.status ?? ""} aria-label="Filter release status" className="h-9 rounded-lg border border-white/[0.07] bg-[#0c0c0f] px-2.5 text-[10px] text-zinc-400 outline-none">
                  <option value="">All release statuses</option>
                  <option value="announced">Announced</option>
                  <option value="confirmed">Confirmed</option>
                  <option value="early_access">Early access</option>
                  <option value="released">Released</option>
                  <option value="delayed">Delayed</option>
                  <option value="cancelled">Cancelled</option>
                </select>
              ) : isAwardResults ? (
                <select name="status" defaultValue={filters.status ?? ""} aria-label="Filter award outcome" className="h-9 rounded-lg border border-white/[0.07] bg-[#0c0c0f] px-2.5 text-[10px] text-zinc-400 outline-none">
                  <option value="">All outcomes</option>
                  <option value="winner">Winner</option>
                  <option value="nominee">Nominee</option>
                  <option value="runner_up">Runner-up</option>
                  <option value="shortlisted">Shortlisted</option>
                  <option value="honorable_mention">Honourable mention</option>
                </select>
              ) : isFinancialDirectory ? (
                <select name="status" defaultValue={filters.status ?? ""} aria-label="Filter measurement kind" className="h-9 rounded-lg border border-white/[0.07] bg-[#0c0c0f] px-2.5 text-[10px] text-zinc-400 outline-none">
                  <option value="">All measurement types</option>
                  <option value="actual">Actual</option>
                  <option value="estimate">Estimate</option>
                  <option value="forecast">Forecast</option>
                  <option value="range">Range</option>
                  <option value="not_disclosed">Not disclosed</option>
                </select>
              ) : isMarketDirectory ? (
                <select name="status" defaultValue={filters.status ?? ""} aria-label="Filter listing status" className="h-9 rounded-lg border border-white/[0.07] bg-[#0c0c0f] px-2.5 text-[10px] text-zinc-400 outline-none">
                  <option value="">All listing statuses</option>
                  <option value="active">Active</option>
                  <option value="suspended">Suspended</option>
                  <option value="delisted">Delisted</option>
                  <option value="unknown">Unknown</option>
                </select>
              ) : null}
              <button type="submit" className="h-9 rounded-lg border border-white/[0.08] px-3 text-[10px] font-medium text-zinc-300 transition hover:border-white/20 hover:bg-white/[0.04]">
                Apply filters
              </button>
            </form>
          ) : (
            <div className="flex h-9 max-w-full items-center gap-2 rounded-lg border border-white/[0.07] bg-[#0c0c0f] px-3 text-[10px] text-zinc-700 sm:w-fit">
              <Search className="size-3.5 shrink-0 text-zinc-600" />
              Search becomes available when the directory is connected
            </div>
          )}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[620px] border-collapse text-left">
            <thead>
              <tr className="border-b border-white/[0.05] bg-white/[0.015]">
                {config.columns.map((column) => (
                  <th key={column} className="px-5 py-3 text-[9px] font-semibold tracking-[0.12em] text-zinc-600">{column.toUpperCase()}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {records.length ? records.map((record) => (
                <tr key={record.id} className="border-b border-white/[0.04] last:border-0 transition hover:bg-white/[0.02]">
                  {config.columns.map((column, index) => (
                    <td key={column} className={`max-w-[280px] px-5 py-3.5 text-[10px] ${index === 0 ? "font-medium text-zinc-200" : "text-zinc-500"}`}>
                      {index === 0 && record.href ? (
                        <Link href={record.href} className="group inline-flex max-w-full items-center gap-1.5 hover:text-white">
                          <span className="block truncate">{record.cells[index] ?? "—"}</span>
                          <ArrowRight className="size-3 shrink-0 text-zinc-700 transition group-hover:translate-x-0.5 group-hover:text-[#e25a60]" />
                        </Link>
                      ) : (
                        <span className="block truncate">{record.cells[index] ?? "—"}</span>
                      )}
                    </td>
                  ))}
                </tr>
              )) : (
                <tr>
                  <td colSpan={config.columns.length} className="px-5 py-16 text-center">
                    <div className="mx-auto flex size-10 items-center justify-center rounded-xl border border-white/[0.07] bg-white/[0.025] text-zinc-600">
                      <Database className="size-4" />
                    </div>
                    <h3 className="mt-4 text-[12px] font-semibold text-zinc-300">
                      {dataState === "unavailable" ? "The directory could not be loaded" : connected ? "No records match this view" : config.emptyTitle}
                    </h3>
                    <p className="mx-auto mt-2 max-w-[450px] text-[10px] leading-relaxed text-zinc-600">
                      {dataState === "unavailable"
                        ? "The database did not respond. Previously approved records are not deleted; try again later."
                        : connected
                          ? "No verified records match the current filters. Clear the search or check back after approved imports."
                          : config.emptyDescription}
                    </p>
                    <div className="mt-4 inline-flex items-center gap-1.5 rounded-md border border-white/[0.07] bg-white/[0.025] px-2.5 py-1.5 text-[9px] text-zinc-600">
                      <Info className="size-3" />
                      No placeholder records are used
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        {connected && recordPage && totalPages > 1 ? (
          <div className="flex items-center justify-between border-t border-white/[0.06] px-4 py-3 sm:px-5">
            <span className="text-[10px] text-zinc-600">
              Page {currentPage.toLocaleString("en-US")} of {totalPages.toLocaleString("en-US")} · {total.toLocaleString("en-US")} records
            </span>
            <div className="flex items-center gap-2">
              {currentPage > 1 ? (
                <Link href={buildPageHref(currentPage - 1, filters)} className="inline-flex h-8 items-center gap-1 rounded-md border border-white/[0.08] px-2.5 text-[10px] text-zinc-400 hover:bg-white/[0.04]">
                  <ArrowLeft className="size-3" /> Previous
                </Link>
              ) : null}
              {currentPage < totalPages ? (
                <Link href={buildPageHref(currentPage + 1, filters)} className="inline-flex h-8 items-center gap-1 rounded-md border border-white/[0.08] px-2.5 text-[10px] text-zinc-400 hover:bg-white/[0.04]">
                  Next <ArrowRight className="size-3" />
                </Link>
              ) : null}
            </div>
          </div>
        ) : null}
      </section>

      <section className="flex flex-col gap-3 rounded-xl border border-white/[0.07] bg-[#101013] p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <div>
          <div className="text-[9px] font-semibold tracking-[0.15em] text-zinc-600">NEXT SETUP STEP</div>
          <div className="mt-1 text-[12px] font-medium text-zinc-300">Review the source registry before importing data</div>
          <p className="mt-1 text-[10px] text-zinc-600">Every connector needs a documented license, rate limit, attribution and freshness policy.</p>
        </div>
        <Link href="/data-sources" className="inline-flex h-9 shrink-0 items-center justify-center gap-2 rounded-lg border border-white/[0.08] px-3 text-[10px] font-medium text-zinc-400 transition hover:border-white/20 hover:bg-white/[0.035] hover:text-white">
          Open data sources <ArrowRight className="size-3.5" />
        </Link>
      </section>
    </div>
  );
}

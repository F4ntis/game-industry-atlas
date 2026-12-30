import Link from "next/link";
import {
  Activity,
  ArrowUpRight,
  Building2,
  CalendarClock,
  Database,
  Gamepad2,
  Globe2,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { GlobalIndustryMap } from "@/components/dashboard/global-industry-map";

type OverviewMetricValues = {
  organizationsIndexed: number;
  gamesInLibrary: number;
  countriesCovered: number;
  sourceBackedUpdates30d: number;
};

function buildMetrics(values?: OverviewMetricValues) {
  const format = (value?: number) => value === undefined ? "—" : value.toLocaleString("en-US");
  return [
    { label: "STUDIOS & PUBLISHERS", value: format(values?.organizationsIndexed), detail: values ? "Canonical directory records" : "Database not connected", icon: Building2 },
    { label: "GAMES IN LIBRARY", value: format(values?.gamesInLibrary), detail: values ? "Canonical game records" : "Database not connected", icon: Gamepad2 },
    { label: "COUNTRIES ON THE MAP", value: format(values?.countriesCovered), detail: values ? "Public, rights-cleared locations" : "Database not connected", icon: Globe2 },
    { label: "SOURCE-BACKED CHANGES · 30D", value: format(values?.sourceBackedUpdates30d), detail: values ? "Source-backed changes in the last 30 days" : "Database not connected", icon: Activity },
  ];
}

type SourceHealthItem = {
  id: string;
  sourceKey: string;
  displayName: string;
  sourceCategory: string;
  licenseName: string | null;
  redistributionStatus: string;
  enabled: boolean;
  latestRunStatus: string | null;
  latestRunAt: string | null;
};

function sourceState(source: SourceHealthItem) {
  if (!source.enabled) return { label: "Disabled", className: "bg-white/[0.035] text-zinc-600" };
  if (!source.latestRunStatus) return { label: "No run yet", className: "bg-amber-500/[0.07] text-amber-300/75" };
  if (source.latestRunStatus === "succeeded") return { label: "Succeeded", className: "bg-emerald-500/[0.07] text-emerald-300/75" };
  if (source.latestRunStatus === "running" || source.latestRunStatus === "queued") return { label: "Running", className: "bg-sky-500/[0.07] text-sky-300/75" };
  return { label: source.latestRunStatus.replaceAll("_", " "), className: "bg-red-500/[0.07] text-red-300/75" };
}

function PanelTitle({ eyebrow, title, action }: { eyebrow: string; title: string; action?: string }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <div>
        <div className="text-[11px] font-semibold tracking-[0.18em] text-zinc-600">{eyebrow}</div>
        <h2 className="mt-1 text-[14px] font-semibold tracking-tight text-zinc-200">{title}</h2>
      </div>
      {action ? <span className="text-[10px] text-zinc-600">{action}</span> : null}
    </div>
  );
}

export function OverviewDashboard({
  dataSources = [],
  metrics,
}: {
  dataSources?: SourceHealthItem[];
  metrics?: OverviewMetricValues;
}) {
  const metricCards = buildMetrics(metrics);
  return (
    <div className="space-y-7">
      <section className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
        <div>
          <div className="mb-2 flex items-center gap-2 text-[10px] font-semibold tracking-[0.18em] text-[#e25a60]">
            <span className="size-1.5 rounded-full bg-[#d92d32]" />
            GLOBAL GAMING INDUSTRY
          </div>
          <h1 className="text-[34px] font-semibold tracking-[-0.04em] text-white sm:text-[38px]">
            Industry overview
          </h1>
          <p className="mt-2 max-w-[650px] text-[15px] leading-relaxed text-zinc-400 sm:text-[15px]">
            A connected view of the companies, games, markets and people behind the global gaming industry.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex h-9 items-center gap-2 rounded-lg border border-white/[0.07] bg-[#111114] px-3 text-[10px] text-zinc-500">
            <CalendarClock className="size-3.5" />
            <span>Server-backed workspace</span>
          </div>
          <div className={"inline-flex h-9 items-center gap-2 rounded-lg border px-3 text-[10px] font-medium " + (metrics ? "border-emerald-500/15 bg-emerald-500/[0.06] text-emerald-300/80" : "border-amber-500/15 bg-amber-500/[0.06] text-amber-300/80")}>
            <span className={"size-1.5 rounded-full " + (metrics ? "bg-emerald-400" : "bg-amber-400")} />
            {metrics ? "Live database data" : "Database not connected"}
          </div>
        </div>
      </section>

      <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 2xl:grid-cols-4">
        {metricCards.map((metric, index) => {
          const Icon = metric.icon;
          return (
            <article key={metric.label} className="metric-card group relative overflow-hidden rounded-xl border border-white/[0.07] bg-[#101013] p-4 transition hover:border-white/[0.13]">
              <div className="flex items-start justify-between">
                <div className="text-[9px] font-semibold tracking-[0.14em] text-zinc-600">{metric.label}</div>
                <div className={`flex size-8 items-center justify-center rounded-lg border ${index === 0 ? "border-red-500/15 bg-red-500/[0.07] text-[#e25a60]" : "border-white/[0.07] bg-white/[0.025] text-zinc-500"}`}>
                  <Icon className="size-4" strokeWidth={1.7} />
                </div>
              </div>
              <div className="mt-4 text-[27px] font-semibold tracking-[-0.04em] text-zinc-300">{metric.value}</div>
              <div className="mt-1 text-[10px] text-zinc-600">{metric.detail}</div>
              <div className="pointer-events-none absolute -bottom-10 -right-7 size-24 rounded-full bg-white/[0.015] blur-2xl" />
            </article>
          );
        })}
      </section>

      <section className="grid grid-cols-1 gap-4 2xl:grid-cols-[minmax(0,1.65fr)_minmax(330px,0.85fr)]">
        <article className="min-w-0 rounded-xl border border-white/[0.07] bg-[#101013] p-4 sm:p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <PanelTitle eyebrow="GEOGRAPHIC DISCOVERY" title="Global atlas" action="WORLD VIEW" />
            <div className="text-[9px] text-zinc-600">POSTGIS · PUBLIC LOCATIONS</div>
          </div>
          <GlobalIndustryMap />
        </article>

        <article className="rounded-xl border border-white/[0.07] bg-[#101013] p-4 sm:p-5">
          <div className="mb-5 flex items-center justify-between">
            <PanelTitle eyebrow="INGESTION MONITOR" title="Data source health" />
            <span className="flex items-center gap-1.5 rounded-md bg-amber-500/[0.07] px-2 py-1 text-[9px] font-medium text-amber-300/80">
              <span className={`size-1.5 rounded-full ${dataSources.length ? "bg-emerald-400" : "bg-amber-400"}`} />
              {dataSources.length ? `${dataSources.length} REGISTERED` : "PENDING SETUP"}
            </span>
          </div>
          <div className="space-y-1">
            {dataSources.length ? dataSources.slice(0, 5).map((source) => {
              const state = sourceState(source);
              return (
                <div key={source.id} className="flex items-center gap-3 rounded-lg px-2 py-3 transition hover:bg-white/[0.025]">
                  <div className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-white/[0.06] bg-white/[0.025] text-zinc-600">
                    <Database className="size-3.5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-[11px] font-medium text-zinc-300">{source.displayName}</div>
                    <div className="mt-0.5 truncate text-[9px] text-zinc-600">{source.sourceCategory.replaceAll("_", " ")} · {source.licenseName ?? "Licence not specified"}</div>
                  </div>
                  <span className={`shrink-0 rounded-md px-2 py-1 text-[9px] ${state.className}`}>
                    {state.label}
                  </span>
                </div>
              );
            }) : (
              <div className="rounded-lg border border-dashed border-white/[0.07] px-4 py-8 text-center">
                <div className="text-[11px] font-medium text-zinc-400">Source registry not connected</div>
                <p className="mt-1 text-[10px] leading-relaxed text-zinc-600">Connect the PostgreSQL database to inspect configured connectors and their latest runs.</p>
              </div>
            )}
          </div>
          <div className="mt-4 rounded-lg border border-white/[0.06] bg-[#0c0c0f] p-3.5">
            <div className="flex items-center gap-2 text-[10px] font-medium text-zinc-400">
              <ShieldCheck className="size-3.5 text-zinc-600" />
              Last known good data is preserved
            </div>
            <p className="mt-1.5 text-[10px] leading-relaxed text-zinc-600">
              Source failures will not erase approved records. Freshness will be tracked separately for each connector.
            </p>
          </div>
          <Link href="/data-sources" className="mt-4 flex items-center justify-between rounded-lg border border-white/[0.07] px-3 py-2.5 text-[10px] font-medium text-zinc-400 transition hover:border-white/15 hover:bg-white/[0.025] hover:text-white">
            View source registry <ArrowUpRight className="size-3.5" />
          </Link>
        </article>
      </section>

      <section className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <article className="rounded-xl border border-white/[0.07] bg-[#101013] p-4 sm:p-5">
          <PanelTitle eyebrow="LATEST ACTIVITY" title="Industry feed" action="SOURCE-BACKED EVENTS" />
          <div className="mt-5 flex min-h-[154px] flex-col items-center justify-center rounded-lg border border-dashed border-white/[0.08] bg-[#0c0c0f]/70 px-5 text-center">
            <div className="mb-3 flex size-9 items-center justify-center rounded-full border border-white/[0.07] bg-white/[0.025] text-zinc-600">
              <Activity className="size-4" />
            </div>
            <div className="text-[11px] font-medium text-zinc-400">No verified events yet</div>
            <p className="mt-1 max-w-[310px] text-[10px] leading-relaxed text-zinc-600">
              Announcements, studio changes and game updates will appear here after source connectors are configured.
            </p>
          </div>
        </article>

        <article className="rounded-xl border border-white/[0.07] bg-[#101013] p-4 sm:p-5">
          <PanelTitle eyebrow="EDITORIAL & RESEARCH" title="Monthly industry reports" action="MONTHLY" />
          <div className="mt-5 flex min-h-[154px] flex-col items-center justify-center rounded-lg border border-dashed border-white/[0.08] bg-[#0c0c0f]/70 px-5 text-center">
            <div className="mb-3 flex size-9 items-center justify-center rounded-full border border-white/[0.07] bg-white/[0.025] text-zinc-600">
              <Sparkles className="size-4" />
            </div>
            <div className="text-[11px] font-medium text-zinc-400">Report pipeline not configured</div>
            <p className="mt-1 max-w-[310px] text-[10px] leading-relaxed text-zinc-600">
              Reports will use a documented data cutoff, visible methodology and editorial review before publication.
            </p>
          </div>
        </article>
      </section>

      <div className="flex flex-col gap-2 border-t border-white/[0.06] pt-4 text-[9px] text-zinc-700 sm:flex-row sm:items-center sm:justify-between">
        <span>GAME INDUSTRY ATLAS · OPEN INDUSTRY INTELLIGENCE</span>
        <span>Verified records only · server-backed data</span>
      </div>
    </div>
  );
}

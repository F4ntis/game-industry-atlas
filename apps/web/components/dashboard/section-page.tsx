import Link from "next/link";
import { ArrowRight, CheckCircle2, Database, Info, Search } from "lucide-react";
import type { SectionConfig } from "@/lib/sections";

export function SectionPage({ config }: { config: SectionConfig }) {
  const Icon = config.icon;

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
        <div className="inline-flex h-9 w-fit items-center gap-2 rounded-lg border border-amber-500/15 bg-amber-500/[0.06] px-3 text-[10px] font-medium text-amber-300/80">
          <span className="size-1.5 rounded-full bg-amber-400" />
          Data module not connected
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
        <div className="flex flex-col gap-3 border-b border-white/[0.06] p-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <div>
            <div className="text-[9px] font-semibold tracking-[0.16em] text-zinc-600">CANONICAL DIRECTORY</div>
            <h2 className="mt-1 text-[13px] font-semibold text-zinc-200">Records</h2>
          </div>
          <div className="flex h-9 max-w-full items-center gap-2 rounded-lg border border-white/[0.07] bg-[#0c0c0f] px-3 sm:w-[250px]">
            <Search className="size-3.5 shrink-0 text-zinc-600" />
            <span className="text-[10px] text-zinc-700">Search records when data is available</span>
          </div>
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
              <tr>
                <td colSpan={config.columns.length} className="px-5 py-16 text-center">
                  <div className="mx-auto flex size-10 items-center justify-center rounded-xl border border-white/[0.07] bg-white/[0.025] text-zinc-600">
                    <Database className="size-4" />
                  </div>
                  <h3 className="mt-4 text-[12px] font-semibold text-zinc-300">{config.emptyTitle}</h3>
                  <p className="mx-auto mt-2 max-w-[450px] text-[10px] leading-relaxed text-zinc-600">{config.emptyDescription}</p>
                  <div className="mt-4 inline-flex items-center gap-1.5 rounded-md border border-white/[0.07] bg-white/[0.025] px-2.5 py-1.5 text-[9px] text-zinc-600">
                    <Info className="size-3" />
                    No placeholder records are used
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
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

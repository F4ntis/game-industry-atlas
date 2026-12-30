"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Code2, X } from "lucide-react";
import { Brand } from "@/components/dashboard/brand";
import { navigationGroups } from "@/lib/navigation";

export function Sidebar({
  mobileOpen,
  onClose,
  isAdministrator,
}: {
  mobileOpen: boolean;
  onClose: () => void;
  isAdministrator: boolean;
}) {
  const pathname = usePathname();
  const visibleGroups = navigationGroups
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => item.href !== "/access-control" || isAdministrator),
    }))
    .filter((group) => group.items.length > 0);

  return (
    <>
      {mobileOpen ? (
        <button
          type="button"
          aria-label="Close navigation overlay"
          onClick={onClose}
          className="fixed inset-0 z-40 bg-black/65 backdrop-blur-sm lg:hidden"
        />
      ) : null}
      <aside
        className={`sidebar fixed inset-y-0 left-0 z-50 flex w-[264px] flex-col border-r border-white/[0.07] bg-[#0d0d10] transition-transform duration-200 lg:translate-x-0 ${mobileOpen ? "translate-x-0" : "-translate-x-full"}`}
        aria-label="Main navigation"
      >
        <div className="flex h-[76px] items-center justify-between border-b border-white/[0.07] px-5">
          <Brand />
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-2 text-zinc-500 hover:bg-white/5 hover:text-white lg:hidden"
            aria-label="Close navigation"
          >
            <X className="size-4" />
          </button>
        </div>

        <nav className="min-h-0 flex-1 space-y-6 overflow-y-auto px-3 py-5">
          {visibleGroups.map((group) => (
            <div key={group.label}>
              <div className="mb-2.5 px-3 text-[9px] font-semibold tracking-[0.19em] text-zinc-600">
                {group.label}
              </div>
              <ul className="space-y-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active = pathname === item.href || (item.href !== "/" && pathname.startsWith(`${item.href}/`));
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        onClick={onClose}
                        aria-current={active ? "page" : undefined}
                        className={`nav-link group relative flex h-10 items-center gap-3 rounded-lg px-3 text-[12px] font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500/60 ${active ? "is-active bg-[#d92d32]/[0.11] text-white" : "text-zinc-500 hover:bg-white/[0.035] hover:text-zinc-200"}`}
                      >
                        <Icon className={`size-[15px] shrink-0 ${active ? "text-[#ef6267]" : "text-zinc-600 group-hover:text-zinc-300"}`} strokeWidth={1.8} />
                        <span className="truncate">{item.label}</span>
                        {active ? <span className="ml-auto size-1.5 rounded-full bg-[#e14a50] shadow-[0_0_10px_rgba(217,45,50,0.7)]" /> : null}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>

        <div className="border-t border-white/[0.07] p-3">
          <div className="mb-3 rounded-lg border border-white/[0.06] bg-white/[0.025] p-3">
            <div className="flex items-center gap-2">
              <span className="size-1.5 rounded-full bg-amber-400" />
              <span className="text-[10px] font-semibold text-zinc-300">DEMO ENVIRONMENT</span>
            </div>
            <p className="mt-2 text-[10px] leading-relaxed text-zinc-600">
              Live data connectors are not configured. Unverified values stay hidden.
            </p>
          </div>
          <a
            href="https://github.com/F4ntis/game-industry-atlas"
            target="_blank"
            rel="noreferrer"
            className="flex h-9 items-center gap-2 rounded-lg px-3 text-[11px] text-zinc-600 transition hover:bg-white/[0.04] hover:text-zinc-300"
          >
            <Code2 className="size-3.5" />
            <span>Open-source repository</span>
            <span className="ml-auto text-[9px] text-zinc-700">↗</span>
          </a>
          <div className="px-3 pt-1 text-[9px] text-zinc-700">GIA · PREVIEW BUILD 0.1.0</div>
        </div>
      </aside>
    </>
  );
}

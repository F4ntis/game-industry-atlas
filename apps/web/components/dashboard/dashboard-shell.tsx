"use client";

import { useState, type ReactNode } from "react";
import { Bell, Menu, Radio } from "lucide-react";
import { CommandSearch } from "@/components/dashboard/command-search";
import { Sidebar } from "@/components/dashboard/sidebar";

export function DashboardShell({ children }: { children: ReactNode }) {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <div className="min-h-screen bg-[#09090b] text-zinc-100">
      <Sidebar mobileOpen={mobileOpen} onClose={() => setMobileOpen(false)} />
      <div className="min-h-screen lg:pl-[264px]">
        <header className="topbar sticky top-0 z-30 flex h-[68px] items-center gap-3 border-b border-white/[0.07] bg-[#09090b]/90 px-4 backdrop-blur-xl sm:px-6 lg:px-8">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="flex size-9 items-center justify-center rounded-lg border border-white/[0.08] text-zinc-400 hover:bg-white/[0.05] hover:text-white lg:hidden"
            aria-label="Open navigation"
          >
            <Menu className="size-4" />
          </button>
          <div className="hidden min-w-0 flex-1 sm:block">
            <CommandSearch />
          </div>
          <div className="ml-auto flex items-center gap-2 sm:ml-0">
            <div className="hidden h-9 items-center gap-2 rounded-lg border border-white/[0.07] bg-[#111114] px-3 text-[10px] text-zinc-500 md:flex">
              <Radio className="size-3.5 text-amber-400" />
              <span>Demo · no live sources</span>
            </div>
            <button
              type="button"
              disabled
              className="relative flex size-9 items-center justify-center rounded-lg border border-white/[0.07] bg-[#111114] text-zinc-700 opacity-70"
              aria-label="Notifications unavailable in preview"
              title="Notifications will be available after accounts are implemented"
            >
              <Bell className="size-4" />
              <span className="absolute right-2 top-2 size-1 rounded-full bg-zinc-700" />
            </button>
            <div className="ml-1 flex size-8 items-center justify-center rounded-full border border-white/10 bg-[#19191d] text-[10px] font-semibold tracking-wide text-zinc-400">
              GIA
            </div>
          </div>
        </header>
        <main className="mx-auto w-full max-w-[1680px] px-4 py-7 sm:px-6 lg:px-8 lg:py-9">
          <div className="mb-4 sm:hidden">
            <CommandSearch />
          </div>
          {children}
        </main>
      </div>
    </div>
  );
}

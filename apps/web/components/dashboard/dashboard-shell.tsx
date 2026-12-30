"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { Bell, LogIn, Menu, Radio, ShieldCheck, UserRound } from "lucide-react";
import { signOut } from "next-auth/react";
import type { Session } from "next-auth";
import { CommandSearch } from "@/components/dashboard/command-search";
import { Sidebar } from "@/components/dashboard/sidebar";

export function DashboardShell({ children, session }: { children: ReactNode; session: Session | null }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const isAdministrator = session?.user?.roles.includes("administrator") ?? false;

  return (
    <div className="min-h-screen bg-[#09090b] text-zinc-100">
      <Sidebar mobileOpen={mobileOpen} onClose={() => setMobileOpen(false)} isAdministrator={isAdministrator} />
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
              title="Notifications will be available in a later milestone"
            >
              <Bell className="size-4" />
              <span className="absolute right-2 top-2 size-1 rounded-full bg-zinc-700" />
            </button>
            {session?.user?.githubUserId ? (
              <div className="ml-1 flex items-center gap-2">
                <div className="hidden text-right sm:block">
                  <div className="text-[9px] font-semibold text-zinc-300">@{session.user.githubLogin}</div>
                  <div className="text-[8px] uppercase tracking-wider text-zinc-600">
                    {session.user.roles.length ? session.user.roles.join(" · ").replaceAll("_", " ") : session.user.accountStatus}
                  </div>
                </div>
                {isAdministrator && (
                  <Link href="/access-control" title="Account access control" aria-label="Account access control" className="flex size-9 items-center justify-center rounded-lg border border-white/[0.08] text-zinc-400 hover:bg-white/[0.05]">
                    <ShieldCheck className="size-4" />
                  </Link>
                )}
                <button type="button" onClick={() => void signOut({ redirectTo: "/login" })} className="flex size-9 items-center justify-center rounded-lg border border-white/[0.08] text-zinc-400 hover:bg-white/[0.05]" title="Sign out" aria-label="Sign out">
                  <UserRound className="size-4" />
                </button>
              </div>
            ) : (
              <Link href="/login" className="ml-1 inline-flex h-9 items-center gap-2 rounded-lg border border-white/[0.08] px-3 text-[10px] font-semibold text-zinc-300 hover:bg-white/[0.05]">
                <LogIn className="size-3.5" /> Sign in
              </Link>
            )}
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

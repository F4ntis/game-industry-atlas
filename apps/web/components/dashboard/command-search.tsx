"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, Command, Search, X } from "lucide-react";
import { allNavigationItems } from "@/lib/navigation";

export function CommandSearch() {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      const isShortcut = (event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k";
      if (isShortcut) {
        event.preventDefault();
        setQuery("");
        setOpen((current) => !current);
      }
      if (event.key === "Escape") setOpen(false);
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    if (open) {
      window.requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [open]);

  const results = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    if (!normalized) return allNavigationItems.slice(0, 8);
    return allNavigationItems.filter((item) =>
      `${item.label} ${item.description}`.toLowerCase().includes(normalized),
    );
  }, [query]);

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setQuery("");
          setOpen(true);
        }}
        className="search-trigger group flex h-10 w-full max-w-[390px] items-center gap-3 rounded-lg border border-white/[0.07] bg-[#111114] px-3 text-left text-sm text-zinc-500 transition hover:border-white/15 hover:bg-[#151519] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500/60"
        aria-label="Open global search"
      >
        <Search className="size-4 text-zinc-500 transition group-hover:text-zinc-300" />
        <span className="flex-1">Search games, studios, publishers…</span>
        <span className="hidden items-center gap-1 rounded border border-white/10 bg-white/[0.03] px-1.5 py-0.5 text-[10px] text-zinc-500 sm:inline-flex">
          <Command className="size-3" /> K
        </span>
      </button>

      {open ? (
        <div
          className="command-overlay fixed inset-0 z-[80] flex items-start justify-center bg-black/70 px-4 pt-[12vh] backdrop-blur-sm"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setOpen(false);
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-label="Global search"
            className="w-full max-w-[620px] overflow-hidden rounded-2xl border border-white/10 bg-[#111114] shadow-[0_30px_120px_rgba(0,0,0,0.65)]"
          >
            <div className="flex items-center gap-3 border-b border-white/[0.07] px-4">
              <Search className="size-4 shrink-0 text-zinc-500" />
              <input
                ref={inputRef}
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search atlas sections…"
                className="h-14 min-w-0 flex-1 bg-transparent text-sm text-white outline-none placeholder:text-zinc-600"
                aria-label="Search atlas sections"
              />
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-md p-1.5 text-zinc-500 transition hover:bg-white/5 hover:text-white"
                aria-label="Close search"
              >
                <X className="size-4" />
              </button>
            </div>
            <div className="px-3 py-3">
              <div className="mb-2 px-2 text-[10px] font-semibold tracking-[0.16em] text-zinc-600">
                {query.trim() ? "MATCHING SECTIONS" : "QUICK NAVIGATION"}
              </div>
              {results.length ? (
                <div className="max-h-[min(420px,55vh)] overflow-y-auto">
                  {results.map((item) => {
                    const Icon = item.icon;
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        onClick={() => setOpen(false)}
                        className="group flex items-center gap-3 rounded-lg px-2.5 py-2.5 transition hover:bg-white/[0.05] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500/60"
                      >
                        <span className="flex size-8 items-center justify-center rounded-md border border-white/[0.07] bg-white/[0.03] text-zinc-400 group-hover:text-white">
                          <Icon className="size-4" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-sm font-medium text-zinc-200">{item.label}</span>
                          <span className="mt-0.5 block truncate text-xs text-zinc-600">{item.description}</span>
                        </span>
                        <ArrowRight className="size-4 text-zinc-700 transition group-hover:translate-x-0.5 group-hover:text-zinc-300" />
                      </Link>
                    );
                  })}
                </div>
              ) : (
                <div className="px-3 py-10 text-center">
                  <div className="text-sm font-medium text-zinc-300">No matching sections</div>
                  <p className="mt-1 text-xs text-zinc-600">Try another keyword.</p>
                </div>
              )}
            </div>
            <div className="flex items-center justify-between border-t border-white/[0.07] px-4 py-2.5 text-[10px] text-zinc-600">
              <span>GAME INDUSTRY ATLAS</span>
              <span>Navigate with the links above · Esc to close</span>
            </div>
          </section>
        </div>
      ) : null}
    </>
  );
}

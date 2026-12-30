"use client";

import { useEffect, useState } from "react";

type HealthPayload = {
  status?: string;
  database?: { status?: string };
};

type RuntimeState = "checking" | "connected" | "not-configured" | "unavailable";

const states: Record<RuntimeState, { label: string; dot: string; text: string }> = {
  checking: { label: "Checking server", dot: "bg-zinc-500", text: "text-zinc-400" },
  connected: { label: "Live database connected", dot: "bg-emerald-400", text: "text-emerald-300" },
  "not-configured": { label: "Database not configured", dot: "bg-amber-400", text: "text-amber-300" },
  unavailable: { label: "Server unavailable", dot: "bg-red-400", text: "text-red-300" },
};

export function RuntimeStatus() {
  const [state, setState] = useState<RuntimeState>("checking");

  useEffect(() => {
    let active = true;
    let controller: AbortController | null = null;

    const refresh = async () => {
      controller?.abort();
      const request = new AbortController();
      controller = request;
      try {
        const response = await fetch("/api/health", {
          method: "GET",
          cache: "no-store",
          credentials: "same-origin",
          headers: { Accept: "application/json" },
          signal: request.signal,
        });
        const payload = await response.json() as HealthPayload;
        if (!active || request.signal.aborted) return;

        if (payload.database?.status === "not_configured") {
          setState("not-configured");
        } else if (response.ok && payload.status === "ok" && payload.database?.status === "connected") {
          setState("connected");
        } else {
          setState("unavailable");
        }
      } catch {
        if (active && !request.signal.aborted) setState("unavailable");
      }
    };

    const onVisibilityChange = () => {
      if (!document.hidden) void refresh();
    };

    void refresh();
    const timer = window.setInterval(() => {
      if (!document.hidden) void refresh();
    }, 30_000);
    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      active = false;
      controller?.abort();
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, []);

  const current = states[state];
  return (
    <div
      className="hidden h-9 items-center gap-2 rounded-lg border border-white/[0.07] bg-[#111114] px-3 text-[10px] md:inline-flex"
      role="status"
      aria-live="polite"
      title="Checks the live application server and database; refreshes every 30 seconds while visible."
    >
      <span className={"size-1.5 rounded-full " + current.dot} />
      <span className={current.text}>{current.label}</span>
    </div>
  );
}

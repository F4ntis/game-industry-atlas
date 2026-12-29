"use client";

import { AlertTriangle, RefreshCw } from "lucide-react";

export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  // Avoid rendering internal error details while still acknowledging the boundary prop.
  void error;

  return (
    <div className="flex min-h-[55vh] items-center justify-center px-6 text-center">
      <div className="max-w-md">
        <div className="mx-auto flex size-11 items-center justify-center rounded-xl border border-red-500/15 bg-red-500/[0.07] text-[#e25a60]">
          <AlertTriangle className="size-5" />
        </div>
        <h2 className="mt-5 text-lg font-semibold text-zinc-200">The view could not be loaded</h2>
        <p className="mt-2 text-xs leading-relaxed text-zinc-600">The application encountered an unexpected error. No imported data has been changed.</p>
        <button type="button" onClick={reset} className="mt-5 inline-flex h-9 items-center gap-2 rounded-lg border border-white/10 px-3 text-xs text-zinc-300 hover:bg-white/[0.04]">
          <RefreshCw className="size-3.5" /> Try again
        </button>
      </div>
    </div>
  );
}

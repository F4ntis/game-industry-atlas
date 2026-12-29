import Link from "next/link";
import { ArrowLeft, Compass } from "lucide-react";

export default function NotFound() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-[#09090b] px-6 text-center text-zinc-100">
      <div className="max-w-md">
        <div className="mx-auto flex size-12 items-center justify-center rounded-xl border border-white/[0.08] bg-white/[0.03] text-[#e25a60]">
          <Compass className="size-5" />
        </div>
        <div className="mt-6 text-[10px] font-semibold tracking-[0.2em] text-zinc-600">404 · NOT FOUND</div>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight">This atlas page does not exist</h1>
        <p className="mt-2 text-sm leading-relaxed text-zinc-500">The requested section is not part of the current application preview.</p>
        <Link href="/" className="mt-6 inline-flex h-10 items-center gap-2 rounded-lg border border-white/10 px-4 text-xs font-medium text-zinc-300 transition hover:border-white/20 hover:bg-white/[0.04] hover:text-white">
          <ArrowLeft className="size-3.5" /> Back to overview
        </Link>
      </div>
    </main>
  );
}

export default function Loading() {
  return (
    <div className="space-y-5" aria-label="Loading dashboard" role="status">
      <div className="h-7 w-56 animate-pulse rounded-md bg-white/[0.06]" />
      <div className="h-4 w-96 max-w-full animate-pulse rounded-md bg-white/[0.04]" />
      <div className="grid gap-3 sm:grid-cols-2 2xl:grid-cols-4">
        {Array.from({ length: 4 }, (_, index) => <div key={index} className="h-32 animate-pulse rounded-xl border border-white/[0.06] bg-[#101013]" />)}
      </div>
      <div className="h-[360px] animate-pulse rounded-xl border border-white/[0.06] bg-[#101013]" />
    </div>
  );
}

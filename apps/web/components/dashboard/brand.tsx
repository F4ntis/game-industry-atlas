import Image from "next/image";

export function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      <Image
        src="/brand/game-industry-atlas-logo.webp"
        alt="Game Industry Atlas logo"
        width={42}
        height={42}
        priority
        className="size-[42px] shrink-0 rounded-lg border border-white/10 object-cover"
      />
      {!compact ? (
        <div className="min-w-0">
          <div className="truncate text-[11px] font-semibold tracking-[0.16em] text-white">
            GAME INDUSTRY
          </div>
          <div className="truncate text-[11px] font-semibold tracking-[0.16em] text-white">
            ATLAS
          </div>
          <div className="mt-1 text-[9px] font-medium tracking-[0.16em] text-zinc-500">
            GLOBAL INDUSTRY DATABASE
          </div>
        </div>
      ) : null}
    </div>
  );
}

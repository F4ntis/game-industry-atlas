export function WorldMapPreview() {
  return (
    <div className="map-preview relative min-h-[300px] overflow-hidden rounded-xl border border-white/[0.06] bg-[#0b0c0f] sm:min-h-[360px]">
      <div className="map-grid absolute inset-0 opacity-60" />
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_55%_48%,rgba(217,45,50,0.08),transparent_58%)]" />
      <svg
        viewBox="0 0 900 440"
        role="img"
        aria-label="Illustrative world map silhouette. No company coordinates have been loaded."
        className="absolute inset-0 h-full w-full p-5 sm:p-8"
        preserveAspectRatio="xMidYMid meet"
      >
        <defs>
          <pattern id="mapDots" width="7" height="7" patternUnits="userSpaceOnUse">
            <circle cx="1" cy="1" r="0.75" fill="#62636b" opacity="0.26" />
          </pattern>
          <linearGradient id="landGradient" x1="0" x2="1" y1="0" y2="1">
            <stop offset="0" stopColor="#303138" />
            <stop offset="1" stopColor="#191a20" />
          </linearGradient>
        </defs>
        <g fill="url(#landGradient)" stroke="#494a52" strokeWidth="1.2" opacity="0.92">
          <path d="M77 91 113 68 159 61 188 42 233 55 252 78 285 86 301 111 282 130 260 132 248 155 223 165 212 190 185 198 174 224 145 236 126 222 109 197 91 177 81 144 64 125Z" />
          <path d="M216 218 237 225 249 252 241 282 255 308 242 341 225 370 209 355 201 326 188 296 192 267 181 246 196 226Z" />
          <path d="M366 104 389 91 420 95 442 111 432 127 409 130 400 148 376 143 358 124Z" />
          <path d="M413 151 444 151 472 169 485 202 474 234 458 258 449 292 429 318 410 304 402 271 384 246 390 216 374 190 383 169Z" />
          <path d="M440 89 472 72 520 66 561 77 592 67 633 83 665 76 709 93 744 112 774 127 781 150 756 164 727 154 704 170 670 170 653 193 627 199 605 183 581 196 557 181 530 188 507 168 482 163 461 145 440 136Z" />
          <path d="M689 267 715 250 747 260 768 280 758 307 733 322 708 312 689 289Z" />
          <path d="M336 62 350 52 365 57 361 76 346 82Z" />
          <path d="M782 204 798 197 811 209 803 225 788 227Z" />
        </g>
        <g fill="url(#mapDots)" opacity="0.42">
          <path d="M77 91 113 68 159 61 188 42 233 55 252 78 285 86 301 111 282 130 260 132 248 155 223 165 212 190 185 198 174 224 145 236 126 222 109 197 91 177 81 144 64 125Z" />
          <path d="M216 218 237 225 249 252 241 282 255 308 242 341 225 370 209 355 201 326 188 296 192 267 181 246 196 226Z" />
          <path d="M413 151 444 151 472 169 485 202 474 234 458 258 449 292 429 318 410 304 402 271 384 246 390 216 374 190 383 169Z" />
          <path d="M440 89 472 72 520 66 561 77 592 67 633 83 665 76 709 93 744 112 774 127 781 150 756 164 727 154 704 170 670 170 653 193 627 199 605 183 581 196 557 181 530 188 507 168 482 163 461 145 440 136Z" />
        </g>
        <g fill="#d5d5da" fontSize="10" letterSpacing="2.4" opacity="0.36">
          <text x="118" y="267">NORTH AMERICA</text>
          <text x="394" y="354">SOUTH AMERICA</text>
          <text x="385" y="82">EUROPE</text>
          <text x="431" y="332">AFRICA</text>
          <text x="608" y="225">ASIA</text>
          <text x="725" y="350">OCEANIA</text>
        </g>
        <g fill="none" stroke="#d84a50" strokeWidth="1" opacity="0.28">
          <path d="M420 117 C 468 105, 520 116, 573 131" strokeDasharray="3 7" />
          <path d="M420 117 C 360 128, 292 139, 232 155" strokeDasharray="3 7" />
        </g>
      </svg>
      <div className="absolute bottom-4 left-4 flex items-center gap-2 rounded-md border border-white/[0.07] bg-black/40 px-2.5 py-1.5 text-[9px] font-medium tracking-wide text-zinc-500 backdrop-blur">
        <span className="size-1.5 rounded-full bg-amber-400" />
        ILLUSTRATIVE PREVIEW · NO LIVE COORDINATES
      </div>
      <div className="absolute bottom-4 right-4 hidden items-center gap-3 text-[9px] text-zinc-600 sm:flex">
        <span>MAP ENGINE</span>
        <span className="text-zinc-400">NOT CONNECTED</span>
      </div>
    </div>
  );
}

import type { HudState } from "@/game/RacingGame";

interface Props {
  hud: HudState;
  onPause: () => void;
  onMute: () => void;
}

function Heart({ filled }: { filled: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className={`h-6 w-6 drop-shadow ${filled ? "text-red-500" : "text-white/20"}`} fill="currentColor">
      <path d="M12 21s-7.5-4.8-9.6-9.3C.9 8.5 2.6 4.9 6.2 4.3c2-.3 3.9.6 5.8 2.7 1.9-2.1 3.8-3 5.8-2.7 3.6.6 5.3 4.2 3.8 7.4C19.5 16.2 12 21 12 21z" />
    </svg>
  );
}

export default function HUD({ hud, onPause, onMute }: Props) {
  const speedPct = Math.min(100, (hud.speedKmh / Math.max(1, hud.maxKmh)) * 100);
  return (
    <div className="pointer-events-none absolute inset-0 select-none text-white">
      {/* top bar */}
      <div className="absolute inset-x-0 top-0 flex items-start justify-between p-3 sm:p-5">
        {/* score */}
        <div className="rounded-xl border border-white/10 bg-black/35 px-3 py-2 backdrop-blur-md sm:px-4 sm:py-3">
          <div className="text-[10px] font-bold uppercase tracking-[0.25em] text-orange-300/90 sm:text-xs">Score</div>
          <div className="tabular text-2xl font-black italic leading-none text-glow sm:text-4xl">{hud.score.toLocaleString()}</div>
          <div className="tabular mt-1 text-[10px] font-semibold text-white/60 sm:text-xs">BEST {hud.best.toLocaleString()}</div>
        </div>

        {/* level */}
        <div className="flex flex-col items-center">
          <div className="rounded-full border border-orange-400/40 bg-black/40 px-4 py-1.5 backdrop-blur-md">
            <span className="text-[10px] font-bold uppercase tracking-[0.3em] text-orange-300 sm:text-xs">Level</span>
            <span className="tabular ml-2 text-lg font-black italic sm:text-2xl">{hud.level}</span>
          </div>
          <div className="mt-2 h-1.5 w-28 overflow-hidden rounded-full bg-white/15 sm:w-44">
            <div className="h-full rounded-full bg-gradient-to-r from-orange-400 to-red-500 transition-[width] duration-200" style={{ width: `${hud.levelProgress * 100}%` }} />
          </div>
        </div>

        {/* lives + buttons */}
        <div className="flex flex-col items-end gap-2">
          <div className={`flex gap-1 rounded-xl border border-white/10 bg-black/35 px-3 py-2 backdrop-blur-md ${hud.invulnerable ? "pulse-soft" : ""}`}>
            {Array.from({ length: hud.maxLives }).map((_, i) => (
              <Heart key={i} filled={i < hud.lives} />
            ))}
          </div>
          <div className="pointer-events-auto flex gap-2">
            <button
              onClick={onMute}
              aria-label={hud.muted ? "Unmute" : "Mute"}
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 bg-black/40 text-sm backdrop-blur-md hover:bg-white/15"
            >
              {hud.muted ? (
                <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                  <path d="M11 5 6 9H2v6h4l5 4z" /><path d="m23 9-6 6M17 9l6 6" />
                </svg>
              ) : (
                <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                  <path d="M11 5 6 9H2v6h4l5 4z" /><path d="M15.5 8.5a5 5 0 0 1 0 7M19 5a9 9 0 0 1 0 14" />
                </svg>
              )}
            </button>
            {hud.phase === "playing" && (
              <button
                onClick={onPause}
                aria-label="Pause"
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 bg-black/40 backdrop-blur-md hover:bg-white/15"
              >
                <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor"><rect x="6" y="5" width="4" height="14" rx="1" /><rect x="14" y="5" width="4" height="14" rx="1" /></svg>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* combo */}
      {hud.combo > 1 && (
        <div className="absolute left-1/2 top-24 -translate-x-1/2 rounded-full border border-yellow-300/40 bg-black/40 px-4 py-1 text-sm font-black italic tracking-wider text-yellow-300 backdrop-blur-md sm:top-28">
          COMBO ×{hud.combo}
        </div>
      )}

      {/* speedometer */}
      <div className={`absolute bottom-4 left-1/2 flex -translate-x-1/2 flex-col items-center sm:bottom-6 ${hud.touch ? "" : "sm:left-auto sm:right-6 sm:translate-x-0 sm:items-end"}`}>
        <div className="flex items-end gap-1">
          <span className={`tabular text-5xl font-black italic leading-none text-shadow sm:text-6xl ${hud.boosting ? "text-orange-300" : hud.braking ? "text-red-300" : "text-white"}`}>
            {hud.speedKmh}
          </span>
          <span className="mb-1 text-xs font-bold tracking-widest text-white/70">KM/H</span>
        </div>
        <div className="mt-2 h-2 w-40 overflow-hidden rounded-full bg-white/15 sm:w-56">
          <div
            className={`h-full rounded-full transition-[width] duration-150 ${hud.boosting ? "bg-gradient-to-r from-orange-400 via-red-500 to-yellow-300" : "bg-gradient-to-r from-sky-400 to-orange-400"}`}
            style={{ width: `${speedPct}%` }}
          />
        </div>
        <div className="mt-1 flex gap-3 text-[10px] font-bold tracking-widest text-white/60">
          <span className="tabular">{(hud.distance / 1000).toFixed(2)} KM</span>
          {hud.boosting && <span className="text-orange-300">BOOST</span>}
        </div>
      </div>
    </div>
  );
}

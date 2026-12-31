import type { ReactNode } from "react";

function Key({ children }: { children: ReactNode }) {
  return <kbd className="inline-flex min-w-7 items-center justify-center rounded-md border border-white/25 bg-white/10 px-1.5 py-0.5 font-mono text-[11px] font-bold text-white shadow">{children}</kbd>;
}

function Panel({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <div className={`fade-in pointer-events-auto w-[min(92vw,34rem)] rounded-3xl border border-white/10 bg-black/55 p-6 text-white shadow-2xl backdrop-blur-xl sm:p-8 ${className}`}>
      {children}
    </div>
  );
}

function Title({ small }: { small?: boolean }) {
  return (
    <div className="text-center">
      <div className="text-[10px] font-bold uppercase tracking-[0.5em] text-orange-300">3D Highway Racer</div>
      <h1 className={`mt-1 font-black italic leading-none tracking-tight text-glow ${small ? "text-4xl" : "text-5xl sm:text-7xl"}`}>
        NITRO<span className="text-orange-400">HIGHWAY</span>
      </h1>
    </div>
  );
}

export function MenuOverlay({ best, touch, onStart }: { best: number; touch: boolean; onStart: () => void }) {
  return (
    <div className="absolute inset-0 flex items-center justify-center bg-gradient-to-b from-black/40 via-transparent to-black/60 p-4">
      <Panel>
        <Title />
        <p className="mt-4 text-center text-sm text-white/75 sm:text-base">
          Weave through traffic, chase near-misses, grab coins. Every level is faster, denser and closer to sunset.
        </p>

        <div className="mt-5 grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
          <div className="rounded-2xl border border-white/10 bg-white/5 p-3">
            <div className="mb-2 text-[10px] font-bold uppercase tracking-[0.25em] text-white/50">Keyboard</div>
            <ul className="space-y-1.5 text-white/85">
              <li className="flex items-center justify-between"><span>Steer</span><span className="flex gap-1"><Key>←</Key><Key>→</Key><span className="mx-1 text-white/40">or</span><Key>A</Key><Key>D</Key></span></li>
              <li className="flex items-center justify-between"><span>Boost</span><span className="flex gap-1"><Key>↑</Key><Key>W</Key><Key>Space</Key></span></li>
              <li className="flex items-center justify-between"><span>Brake</span><span className="flex gap-1"><Key>↓</Key><Key>S</Key></span></li>
              <li className="flex items-center justify-between"><span>Pause / Mute</span><span className="flex gap-1"><Key>P</Key><Key>M</Key></span></li>
            </ul>
          </div>
          <div className="rounded-2xl border border-white/10 bg-white/5 p-3">
            <div className="mb-2 text-[10px] font-bold uppercase tracking-[0.25em] text-white/50">Touch</div>
            <ul className="space-y-1.5 text-white/85">
              <li>◀ ▶ buttons steer</li>
              <li>▲ BOOST for extra speed &amp; points</li>
              <li>▼ BRAKE to slip behind traffic</li>
              <li className="text-white/60">Works in portrait and landscape</li>
            </ul>
          </div>
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-center gap-3 text-xs text-white/70">
          <span className="rounded-full bg-white/10 px-3 py-1"><span className="text-red-400">♥♥♥</span> 3 lives</span>
          <span className="rounded-full bg-white/10 px-3 py-1"><span className="text-yellow-300">»</span> Near miss = 100 × level × combo</span>
          <span className="rounded-full bg-white/10 px-3 py-1"><span className="text-amber-300">●</span> Coin = 50 × level</span>
        </div>

        <button onClick={onStart} className="btn-primary mt-6 w-full rounded-2xl py-4 text-lg font-black uppercase italic tracking-[0.2em] text-white transition">
          {touch ? "Tap to race" : "Start race"}
        </button>
        <div className="mt-3 text-center text-xs text-white/50">
          Best score: <span className="tabular font-bold text-white/80">{best.toLocaleString()}</span>
          {!touch && <span className="ml-3">· press <Key>Enter</Key></span>}
        </div>
      </Panel>
    </div>
  );
}

export function PauseOverlay({ onResume, onQuit }: { onResume: () => void; onQuit: () => void }) {
  return (
    <div className="absolute inset-0 flex items-center justify-center bg-black/40 p-4">
      <Panel className="text-center">
        <div className="text-[10px] font-bold uppercase tracking-[0.5em] text-orange-300">Race paused</div>
        <h2 className="mt-2 text-5xl font-black italic tracking-tight">PAUSED</h2>
        <div className="mt-6 flex flex-col gap-3 sm:flex-row">
          <button onClick={onResume} className="btn-primary flex-1 rounded-2xl py-3.5 font-black uppercase italic tracking-[0.2em]">Resume</button>
          <button onClick={onQuit} className="flex-1 rounded-2xl border border-white/20 bg-white/10 py-3.5 font-black uppercase italic tracking-[0.2em] hover:bg-white/20">Quit</button>
        </div>
      </Panel>
    </div>
  );
}

export interface GameOverStats {
  score: number;
  best: number;
  distance: number;
  level: number;
  newBest: boolean;
}

export function GameOverOverlay({ stats, onRestart, onMenu }: { stats: GameOverStats; onRestart: () => void; onMenu: () => void }) {
  return (
    <div className="absolute inset-0 flex items-center justify-center bg-gradient-to-b from-red-950/50 via-black/40 to-black/70 p-4">
      <Panel>
        <div className="text-center">
          <div className="text-[10px] font-bold uppercase tracking-[0.5em] text-red-300">Totalled</div>
          <h2 className="mt-1 text-5xl font-black italic tracking-tight sm:text-6xl">WRECKED</h2>
          {stats.newBest && <div className="mt-2 inline-block rounded-full bg-yellow-400/20 px-3 py-1 text-xs font-black tracking-widest text-yellow-300">★ NEW BEST SCORE ★</div>}
        </div>
        <div className="mt-6 grid grid-cols-2 gap-3 text-center sm:grid-cols-4">
          {[
            ["Score", stats.score.toLocaleString()],
            ["Distance", `${(stats.distance / 1000).toFixed(2)} km`],
            ["Level", String(stats.level)],
            ["Best", stats.best.toLocaleString()],
          ].map(([k, v]) => (
            <div key={k} className="rounded-2xl border border-white/10 bg-white/5 p-3">
              <div className="text-[10px] font-bold uppercase tracking-[0.25em] text-white/50">{k}</div>
              <div className="tabular mt-1 text-xl font-black italic">{v}</div>
            </div>
          ))}
        </div>
        <div className="mt-6 flex flex-col gap-3 sm:flex-row">
          <button onClick={onRestart} className="btn-primary flex-1 rounded-2xl py-3.5 font-black uppercase italic tracking-[0.2em]">Race again</button>
          <button onClick={onMenu} className="flex-1 rounded-2xl border border-white/20 bg-white/10 py-3.5 font-black uppercase italic tracking-[0.2em] hover:bg-white/20">Menu</button>
        </div>
      </Panel>
    </div>
  );
}

export interface Toast {
  id: number;
  text: string;
  sub?: string;
  kind: "nearmiss" | "coin" | "crash";
}

export function Toasts({ toasts }: { toasts: Toast[] }) {
  return (
    <div className="pointer-events-none absolute inset-0">
      {toasts.map((t, i) => (
        <div
          key={t.id}
          className="toast absolute left-1/2 text-center"
          style={{ top: `${38 + (i % 3) * 7}%` }}
        >
          <div
            className={`text-2xl font-black italic tracking-wider text-shadow sm:text-4xl ${
              t.kind === "nearmiss" ? "text-yellow-300" : t.kind === "coin" ? "text-amber-300" : "text-red-400"
            }`}
          >
            {t.text}
          </div>
          {t.sub && <div className="text-xs font-bold tracking-[0.3em] text-white/80">{t.sub}</div>}
        </div>
      ))}
    </div>
  );
}

const LEVEL_TAGLINES = ["", "Traffic thickens", "Drivers start switching lanes", "Trucks join the highway", "Golden hour", "Visibility dropping", "Sunset run", "Night is coming", "Maximum velocity"];

export function LevelBanner({ level, id }: { level: number; id: number }) {
  const tag = LEVEL_TAGLINES[Math.min(level, LEVEL_TAGLINES.length - 1)];
  return (
    <div key={id} className="banner pointer-events-none absolute left-1/2 top-[40%] -translate-x-1/2 -translate-y-1/2 whitespace-nowrap text-center">
      <div className="text-xs font-bold uppercase tracking-[0.5em] text-orange-300">Level up</div>
      <div className="text-6xl font-black italic text-glow sm:text-8xl">LEVEL {level}</div>
      <div className="mt-1 text-sm font-semibold uppercase tracking-[0.3em] text-white/80">{tag}</div>
    </div>
  );
}

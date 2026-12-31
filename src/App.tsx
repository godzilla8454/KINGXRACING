import { useCallback, useEffect, useRef, useState } from "react";
import { RacingGame, type HudState, type GameEvent } from "@/game/RacingGame";
import HUD from "@/components/HUD";
import TouchControls from "@/components/TouchControls";
import { GameOverOverlay, LevelBanner, MenuOverlay, PauseOverlay, Toasts, type GameOverStats, type Toast } from "@/components/Overlays";

const INITIAL_HUD: HudState = {
  phase: "menu",
  score: 0,
  best: 0,
  level: 1,
  levelProgress: 0,
  speedKmh: 0,
  maxKmh: 125,
  lives: 3,
  maxLives: 3,
  distance: 0,
  combo: 0,
  muted: false,
  boosting: false,
  braking: false,
  invulnerable: false,
  touch: false,
};

let toastId = 0;

export default function App() {
  const containerRef = useRef<HTMLDivElement>(null);
  const gameRef = useRef<RacingGame | null>(null);
  const [game, setGame] = useState<RacingGame | null>(null);
  const [hud, setHud] = useState<HudState>(INITIAL_HUD);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [banner, setBanner] = useState<{ level: number; id: number } | null>(null);
  const [flashId, setFlashId] = useState(0);
  const [gameOver, setGameOver] = useState<GameOverStats | null>(null);
  const [webglError, setWebglError] = useState<string | null>(null);

  const pushToast = useCallback((t: Omit<Toast, "id">) => {
    const id = ++toastId;
    setToasts((prev) => [...prev.slice(-4), { ...t, id }]);
    window.setTimeout(() => setToasts((prev) => prev.filter((x) => x.id !== id)), 1300);
  }, []);

  const handleEvent = useCallback(
    (e: GameEvent) => {
      switch (e.type) {
        case "nearmiss":
          pushToast({ kind: "nearmiss", text: `NEAR MISS +${e.points}`, sub: e.combo > 1 ? `COMBO ×${e.combo}` : undefined });
          break;
        case "coin":
          pushToast({ kind: "coin", text: `+${e.points}` });
          break;
        case "crash":
          setFlashId((v) => v + 1);
          pushToast({ kind: "crash", text: "CRASH!", sub: `${e.livesLeft} ${e.livesLeft === 1 ? "LIFE" : "LIVES"} LEFT` });
          break;
        case "levelup":
          setBanner({ level: e.level, id: Date.now() });
          break;
        case "gameover":
          setFlashId((v) => v + 1);
          setGameOver({ score: e.score, best: e.best, distance: e.distance, level: e.level, newBest: e.newBest });
          break;
      }
    },
    [pushToast],
  );

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    let instance: RacingGame | null = null;
    try {
      instance = new RacingGame(el, { onHud: setHud, onEvent: handleEvent });
    } catch (err) {
      console.error(err);
      setWebglError("WebGL could not be initialised. Please try a modern browser with hardware acceleration enabled.");
      return;
    }
    gameRef.current = instance;
    setGame(instance);
    return () => {
      instance?.dispose();
      gameRef.current = null;
      setGame(null);
    };
  }, [handleEvent]);

  const start = () => {
    setGameOver(null);
    setBanner(null);
    gameRef.current?.start();
  };

  const showMenu = hud.phase === "menu";
  const showPause = hud.phase === "paused";
  const showGameOver = hud.phase === "gameover" && gameOver;
  const showTouch = hud.touch && hud.phase === "playing";

  return (
    <div className="game-root relative h-full w-full overflow-hidden bg-[#05070b]" onPointerDown={() => gameRef.current?.unlockAudio()}>
      <div ref={containerRef} className="absolute inset-0" />
      <div className="vignette pointer-events-none absolute inset-0" />
      {flashId > 0 && <div key={flashId} className="flash-red pointer-events-none absolute inset-0" />}

      {!showMenu && <HUD hud={hud} onPause={() => gameRef.current?.pause()} onMute={() => gameRef.current?.toggleMute()} />}
      <Toasts toasts={toasts} />
      {banner && hud.phase === "playing" && <LevelBanner level={banner.level} id={banner.id} />}
      {showTouch && <TouchControls input={game?.input ?? null} />}

      {showMenu && <MenuOverlay best={hud.best} touch={hud.touch} onStart={start} />}
      {showPause && <PauseOverlay onResume={() => gameRef.current?.resume()} onQuit={() => gameRef.current?.quitToMenu()} />}
      {showGameOver && <GameOverOverlay stats={gameOver} onRestart={start} onMenu={() => gameRef.current?.quitToMenu()} />}

      {showMenu && (
        <button
          onClick={() => gameRef.current?.toggleMute()}
          className="absolute right-4 top-4 rounded-lg border border-white/15 bg-black/40 px-3 py-1.5 text-xs font-bold tracking-widest text-white backdrop-blur-md hover:bg-white/15"
        >
          {hud.muted ? "SOUND OFF" : "SOUND ON"}
        </button>
      )}

      {webglError && (
        <div className="absolute inset-0 flex items-center justify-center bg-black p-6 text-center text-white">
          <p className="max-w-md text-lg">{webglError}</p>
        </div>
      )}
    </div>
  );
}

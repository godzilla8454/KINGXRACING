import { useState, type PointerEvent, type ReactNode } from "react";
import type { InputManager, TouchState } from "@/game/input";

interface Props {
  input: InputManager | null;
}

function TouchButton({ id, input, children, className = "" }: { id: keyof TouchState; input: InputManager | null; children: ReactNode; className?: string }) {
  const [active, setActive] = useState(false);
  const set = (v: boolean) => {
    setActive(v);
    input?.setTouch(id, v);
  };
  const down = (e: PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    set(true);
  };
  const up = (e: PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    set(false);
  };
  return (
    <button
      type="button"
      onPointerDown={down}
      onPointerUp={up}
      onPointerCancel={up}
      onLostPointerCapture={() => set(false)}
      onContextMenu={(e) => e.preventDefault()}
      className={`touch-btn pointer-events-auto flex items-center justify-center rounded-2xl border border-white/25 bg-white/10 text-white shadow-lg ${active ? "active" : ""} ${className}`}
      style={{ touchAction: "none" }}
      aria-label={id}
    >
      {children}
    </button>
  );
}

export default function TouchControls({ input }: Props) {
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between p-4 pb-5 sm:p-6">
      <div className="flex gap-3">
        <TouchButton id="left" input={input} className="h-20 w-20 sm:h-24 sm:w-24">
          <svg viewBox="0 0 24 24" className="h-10 w-10" fill="currentColor"><path d="M15 4 7 12l8 8z" /></svg>
        </TouchButton>
        <TouchButton id="right" input={input} className="h-20 w-20 sm:h-24 sm:w-24">
          <svg viewBox="0 0 24 24" className="h-10 w-10" fill="currentColor"><path d="M9 4l8 8-8 8z" /></svg>
        </TouchButton>
      </div>
      <div className="flex gap-3">
        <TouchButton id="brake" input={input} className="h-20 w-20 border-red-300/40 bg-red-500/20 sm:h-24 sm:w-24">
          <div className="flex flex-col items-center">
            <svg viewBox="0 0 24 24" className="h-8 w-8" fill="currentColor"><path d="M4 9l8 8 8-8z" /></svg>
            <span className="text-[10px] font-black tracking-widest">BRAKE</span>
          </div>
        </TouchButton>
        <TouchButton id="gas" input={input} className="h-20 w-20 border-orange-300/40 bg-orange-500/25 sm:h-24 sm:w-24">
          <div className="flex flex-col items-center">
            <svg viewBox="0 0 24 24" className="h-8 w-8" fill="currentColor"><path d="M4 15l8-8 8 8z" /></svg>
            <span className="text-[10px] font-black tracking-widest">BOOST</span>
          </div>
        </TouchButton>
      </div>
    </div>
  );
}

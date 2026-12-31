export type InputAction = "pause" | "start" | "mute";

export interface TouchState {
  left: boolean;
  right: boolean;
  gas: boolean;
  brake: boolean;
}

/** Unified keyboard + touch input. */
export class InputManager {
  private keys = new Set<string>();
  touch: TouchState = { left: false, right: false, gas: false, brake: false };
  /** -1..1 analog steering (e.g. from drag). Overrides buttons when non-zero. */
  analogSteer = 0;
  onAction: ((a: InputAction) => void) | null = null;
  touchDetected = false;

  private onKeyDown = (e: KeyboardEvent) => {
    const k = e.key.toLowerCase();
    if (["arrowleft", "arrowright", "arrowup", "arrowdown", " "].includes(k)) e.preventDefault();
    if (e.repeat) return;
    this.keys.add(k);
    if (k === "p" || k === "escape") this.onAction?.("pause");
    if (k === "enter") this.onAction?.("start");
    if (k === "m") this.onAction?.("mute");
  };
  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.key.toLowerCase());
  };
  private onBlur = () => {
    this.keys.clear();
    this.touch = { left: false, right: false, gas: false, brake: false };
    this.analogSteer = 0;
  };
  private onTouchStart = () => {
    this.touchDetected = true;
  };

  constructor() {
    window.addEventListener("keydown", this.onKeyDown);
    window.addEventListener("keyup", this.onKeyUp);
    window.addEventListener("blur", this.onBlur);
    window.addEventListener("touchstart", this.onTouchStart, { passive: true, once: true });
  }

  private has(...ks: string[]) {
    return ks.some((k) => this.keys.has(k));
  }

  /** -1 (left) .. 1 (right) */
  get steer(): number {
    if (this.analogSteer !== 0) return Math.max(-1, Math.min(1, this.analogSteer));
    let s = 0;
    if (this.has("arrowleft", "a") || this.touch.left) s -= 1;
    if (this.has("arrowright", "d") || this.touch.right) s += 1;
    return s;
  }

  get throttle(): boolean {
    return this.has("arrowup", "w", " ") || this.touch.gas;
  }

  get brake(): boolean {
    return this.has("arrowdown", "s") || this.touch.brake;
  }

  setTouch(key: keyof TouchState, v: boolean) {
    this.touch[key] = v;
    this.touchDetected = true;
  }

  dispose() {
    window.removeEventListener("keydown", this.onKeyDown);
    window.removeEventListener("keyup", this.onKeyUp);
    window.removeEventListener("blur", this.onBlur);
    window.removeEventListener("touchstart", this.onTouchStart);
  }
}

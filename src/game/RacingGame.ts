import * as THREE from "three";
import { AudioEngine } from "./audio";
import { InputManager } from "./input";
import { type CarKind, type CarModel, createBarrier, createPlayerCar, createTrafficCar, TRAFFIC_COLORS } from "./cars";
import { CurvedRoad, Guardrail, RockWall, RoadPath, Scenery, SkyController, Valley, LANE_COUNT, LANE_X, ROAD_HALF, SHOULDER } from "./environment";

export type GamePhase = "menu" | "playing" | "paused" | "gameover";

export interface HudState {
  phase: GamePhase;
  score: number;
  best: number;
  level: number;
  levelProgress: number;
  speedKmh: number;
  maxKmh: number;
  lives: number;
  maxLives: number;
  distance: number;
  combo: number;
  muted: boolean;
  boosting: boolean;
  braking: boolean;
  invulnerable: boolean;
  touch: boolean;
}

export type GameEvent =
  | { type: "levelup"; level: number }
  | { type: "nearmiss"; points: number; combo: number }
  | { type: "coin"; points: number }
  | { type: "crash"; livesLeft: number }
  | { type: "gameover"; score: number; best: number; distance: number; level: number; newBest: boolean };

export interface GameCallbacks {
  onHud: (h: HudState) => void;
  onEvent: (e: GameEvent) => void;
}

const KMH = 3.6;
const MAX_LIVES = 3;
const SPAWN_Z = 300;
const BEST_KEY = "nitro-highway-best";
const MUTE_KEY = "nitro-highway-muted";

const rand = (a: number, b: number) => a + Math.random() * (b - a);
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

interface LevelParams {
  cruise: number;
  boost: number;
  minSpeed: number;
  trafficSpeed: number;
  spawnGap: number;
  maxBlocked: number;
  laneChangeChance: number;
  truckChance: number;
  barrierChance: number;
  levelLength: number;
}

export function levelParams(level: number): LevelParams {
  const cruiseKmh = Math.min(95 + (level - 1) * 14, 250);
  return {
    cruise: cruiseKmh / KMH,
    boost: Math.min(cruiseKmh * 1.32, 310) / KMH,
    minSpeed: (cruiseKmh * 0.4) / KMH,
    trafficSpeed: Math.min(52 + (level - 1) * 5, 110) / KMH,
    spawnGap: Math.max(36, 86 - (level - 1) * 6),
    maxBlocked: Math.min(3, 1 + Math.floor((level + 1) / 2)),
    laneChangeChance: level >= 3 ? Math.min(0.28, 0.07 + (level - 3) * 0.04) : 0,
    truckChance: level >= 2 ? Math.min(0.3, 0.1 + (level - 2) * 0.04) : 0,
    barrierChance: Math.min(0.55, 0.3 + (level - 1) * 0.05),
    levelLength: 1000 + (level - 1) * 250,
  };
}

interface Traffic {
  model: CarModel;
  lane: number;
  targetLane: number;
  x: number;
  z: number;
  speed: number;
  passed: boolean;
  changeTimer: number;
  hit: boolean;
  hitVx: number;
  spinDir: number;
  spinAngle: number;
}

interface Coin {
  x: number;
  z: number;
}

const MAX_COINS = 40;
const MAX_PARTICLES = 48;

export class RacingGame {
  readonly input = new InputManager();
  readonly audio = new AudioEngine();

  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private sky: SkyController;
  private sun: THREE.DirectionalLight;
  private hemi: THREE.HemisphereLight;
  private fog: THREE.FogExp2;
  private roadPath = new RoadPath();
  private road: CurvedRoad;
  private guardrail: Guardrail;
  private rockWall: RockWall;
  private valley: Valley;
  private scenery: Scenery;
  private player: CarModel;
  private traffic: Traffic[] = [];
  private coins: Coin[] = [];
  private coinMesh: THREE.InstancedMesh;
  private coinMat: THREE.MeshStandardMaterial;
  private particleMesh: THREE.InstancedMesh;
  private particles: { pos: THREE.Vector3; vel: THREE.Vector3; life: number }[] = [];
  private dummy = new THREE.Object3D();

  // state
  phase: GamePhase = "menu";
  private params = levelParams(1);
  private score = 0;
  private best = 0;
  private level = 1;
  private levelDist = 0;
  private distance = 0;
  private lives = MAX_LIVES;
  private combo = 0;
  private comboTimer = 0;
  private speed = 0;
  private px = 0;
  private vx = 0;
  private steerVis = 0;
  private accelVis = 0;
  private invuln = 0;
  private shake = 0;
  private rumble = 0;
  private spawnAcc = 0;
  private coinAcc = 0;
  private nextCoinGap = 120;
  private elapsed = 0;
  private hudTimer = 0;
  private lastTime = 0;
  private raf = 0;
  private running = false;
  private isTouch: boolean;
  private muted = false;
  private menuAngle = 0;

  private onResize = () => this.resize();
  private onVisibility = () => {
    if (document.hidden && this.phase === "playing") this.pause();
  };

  constructor(private container: HTMLElement, private callbacks: GameCallbacks) {
    this.isTouch = navigator.maxTouchPoints > 0 || "ontouchstart" in window;
    this.best = Number(localStorage.getItem(BEST_KEY) || 0);
    this.muted = localStorage.getItem(MUTE_KEY) === "1";
    this.audio.muted = this.muted;

    const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: "high-performance" });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, this.isTouch ? 1.25 : 1.5));
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.85;
    renderer.domElement.style.display = "block";
    container.appendChild(renderer.domElement);
    this.renderer = renderer;

    this.camera = new THREE.PerspectiveCamera(62, container.clientWidth / Math.max(1, container.clientHeight), 0.3, 4000);
    this.camera.position.set(0, 3, 7);

    this.fog = new THREE.FogExp2(0xc8d6e5, 0.0022);
    this.scene.fog = this.fog;

    // lights
    this.sun = new THREE.DirectionalLight(0xfff2dc, 4);
    this.sun.castShadow = true;
    const sm = this.isTouch ? 256 : 512;
    this.sun.shadow.mapSize.set(sm, sm);
    this.sun.shadow.camera.near = 20;
    this.sun.shadow.camera.far = 420;
    const S = 62;
    this.sun.shadow.camera.left = -S;
    this.sun.shadow.camera.right = S;
    this.sun.shadow.camera.top = S;
    this.sun.shadow.camera.bottom = -S;
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.04;
    this.sun.shadow.radius = 2.5;
    this.sun.target.position.set(0, 0, -35);
    this.scene.add(this.sun, this.sun.target);
    this.hemi = new THREE.HemisphereLight(0xbfd4ee, 0x5c5040, 0.3);
    this.scene.add(this.hemi);

    // world
    this.sky = new SkyController(this.scene);
    this.road = new CurvedRoad(this.roadPath);
    this.guardrail = new Guardrail(this.roadPath);
    this.rockWall = new RockWall(this.roadPath);
    this.valley = new Valley(this.roadPath);
    this.scenery = new Scenery(this.roadPath);
    this.scene.add(this.road.group, this.guardrail.group, this.rockWall.group, this.valley.group, this.scenery.group);

    this.player = createPlayerCar(0xd01f2e);
    this.scene.add(this.player.group);
    this.placeOnRoad(this.player.group, 0, 0);

    // coins
    const coinGeo = new THREE.CylinderGeometry(0.5, 0.5, 0.1, 24);
    coinGeo.rotateX(Math.PI / 2);
    this.coinMat = new THREE.MeshStandardMaterial({ color: 0xffc23a, metalness: 0.95, roughness: 0.28, emissive: 0x6a4500, emissiveIntensity: 0.5, envMapIntensity: 0.9 });
    this.coinMesh = new THREE.InstancedMesh(coinGeo, this.coinMat, MAX_COINS);
    this.coinMesh.frustumCulled = false;
    this.coinMesh.castShadow = true;
    this.coinMesh.count = 0;
    this.scene.add(this.coinMesh);

    // particles
    this.particleMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.14, 0.14, 0.14), new THREE.MeshBasicMaterial({ color: 0xffb347 }), MAX_PARTICLES);
    this.particleMesh.frustumCulled = false;
    this.particleMesh.count = 0;
    this.scene.add(this.particleMesh);

    this.setTimeOfDay(0);

    this.input.onAction = (a) => {
      if (a === "pause") {
        if (this.phase === "playing") this.pause();
        else if (this.phase === "paused") this.resume();
      } else if (a === "start") {
        if (this.phase === "menu" || this.phase === "gameover") this.start();
        else if (this.phase === "paused") this.resume();
      } else if (a === "mute") this.toggleMute();
    };

    window.addEventListener("resize", this.onResize);
    document.addEventListener("visibilitychange", this.onVisibility);

    this.running = true;
    this.lastTime = performance.now();
    this.raf = requestAnimationFrame(this.loop);
    this.emitHud();
    (window as unknown as { __game: unknown }).__game = this; // DEBUG
  }

  // ---------- public API ----------
  start() {
    this.audio.init();
    this.audio.playClick();
    this.level = 1;
    this.params = levelParams(1);
    this.score = 0;
    this.levelDist = 0;
    this.distance = 0;
    this.lives = MAX_LIVES;
    this.combo = 0;
    this.comboTimer = 0;
    this.speed = 8;
    this.px = 0;
    this.vx = 0;
    this.invuln = 0;
    this.shake = 0;
    this.spawnAcc = this.params.spawnGap * 0.5;
    this.coinAcc = 0;
    this.nextCoinGap = 80;
    for (const t of this.traffic) this.scene.remove(t.model.group);
    this.traffic = [];
    this.coins = [];
    this.particles = [];
    this.scenery.reset(0);
    this.advanceWorld();
    this.placeOnRoad(this.player.group, this.px, 0);
    this.setTimeOfDay(0);
    this.phase = "playing";
    this.emitHud();
  }

  pause() {
    if (this.phase !== "playing") return;
    this.phase = "paused";
    this.audio.setEngine(0, 0, false);
    this.emitHud();
  }

  resume() {
    if (this.phase !== "paused") return;
    this.audio.init();
    this.phase = "playing";
    this.lastTime = performance.now();
    this.emitHud();
  }

  quitToMenu() {
    this.phase = "menu";
    this.audio.setEngine(0, 0, false);
    for (const t of this.traffic) this.scene.remove(t.model.group);
    this.traffic = [];
    this.coins = [];
    this.emitHud();
  }

  toggleMute() {
    this.muted = !this.muted;
    this.audio.setMuted(this.muted);
    localStorage.setItem(MUTE_KEY, this.muted ? "1" : "0");
    this.emitHud();
  }

  unlockAudio() {
    this.audio.init();
  }

  dispose() {
    this.running = false;
    cancelAnimationFrame(this.raf);
    window.removeEventListener("resize", this.onResize);
    document.removeEventListener("visibilitychange", this.onVisibility);
    this.input.dispose();
    this.audio.dispose();
    this.sky.dispose();
    this.road.dispose();
    this.guardrail.dispose();
    this.rockWall.dispose();
    this.valley.dispose();
    this.scenery.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) this.container.removeChild(this.renderer.domElement);
  }

  // ---------- internals ----------
  private placeOnRoad(object: THREE.Object3D, lateral: number, z: number, y = 0, yawOffset = 0) {
    const s = this.distance - z;
    const frame = this.roadPath.frame(s);
    object.position.copy(this.roadPath.point(s, lateral, y));
    object.rotation.y = frame.yaw + yawOffset;
  }

  private resize() {
    const w = this.container.clientWidth;
    const h = Math.max(1, this.container.clientHeight);
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  private setTimeOfDay(t: number) {
    const elev = lerp(34, 4.5, t);
    this.sky.setSun(elev, 125);
    this.sky.updateEnvironment();

    const horizon = this.sky.horizonColor();
    this.fog.color.copy(horizon).multiplyScalar(0.72);
    this.fog.density = lerp(0.0021, 0.0031, t);

    const dir = this.sky.sunDir;
    this.sun.position.copy(dir).multiplyScalar(200).add(this.sun.target.position);
    this.sun.color.set(0xfff3de).lerp(new THREE.Color(0xff9a4a), t);
    this.sun.intensity = lerp(5.8, 3.8, t);
    const zenith = this.sky.zenithColor();
    const hemiSky = zenith.clone().lerp(horizon, 0.5);
    const maxC = Math.max(hemiSky.r, hemiSky.g, hemiSky.b, 1e-3);
    hemiSky.multiplyScalar(1 / Math.max(1, maxC));
    this.hemi.color.copy(hemiSky);
    this.hemi.intensity = lerp(0.55, 0.32, t);
  }

  private emitHud() {
    this.callbacks.onHud({
      phase: this.phase,
      score: Math.floor(this.score),
      best: Math.floor(this.best),
      level: this.level,
      levelProgress: clamp(this.levelDist / this.params.levelLength, 0, 1),
      speedKmh: Math.round(this.speed * KMH),
      maxKmh: Math.round(this.params.boost * KMH),
      lives: this.lives,
      maxLives: MAX_LIVES,
      distance: Math.floor(this.distance),
      combo: this.combo,
      muted: this.muted,
      boosting: this.phase === "playing" && this.input.throttle,
      braking: this.phase === "playing" && this.input.brake,
      invulnerable: this.invuln > 0,
      touch: this.isTouch || this.input.touchDetected,
    });
  }

  private loop = (now: number) => {
    if (!this.running) return;
    this.raf = requestAnimationFrame(this.loop);
    let dt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    if (!(dt > 0)) dt = 0.016;
    dt = Math.min(dt, 0.05);
    this.elapsed += dt;
    this.sky.setTime(this.elapsed);

    if (this.phase === "playing") {
      this.update(dt);
      this.updateChaseCamera(dt);
    } else if (this.phase === "menu") {
      this.updateMenu(dt);
    } else {
      // paused / gameover: subtle idle
      this.shake = Math.max(0, this.shake - dt);
    }

    this.renderer.render(this.scene, this.camera);

    this.hudTimer += dt;
    if (this.hudTimer > 0.1) {
      this.hudTimer = 0;
      this.emitHud();
    }
  };

  private updateMenu(dt: number) {
    const dz = 11 * dt;
    this.distance += dz;
    this.advanceWorld();
    this.speed = 11;
    this.spinWheels(dt);
    const playerFrame = this.roadPath.frame(this.distance);
    this.placeOnRoad(this.player.group, this.px, 0);
    this.player.group.rotation.set(0, playerFrame.yaw, 0);
    this.menuAngle += dt * 0.18;
    const r = 7.5;
    const center = this.roadPath.point(this.distance, this.px, 0.8);
    const target = center.clone().add(new THREE.Vector3(
      Math.sin(this.menuAngle) * r,
      1.4 + Math.sin(this.menuAngle * 0.7) * 0.5,
      Math.cos(this.menuAngle) * r,
    ));
    this.camera.position.lerp(target, 1 - Math.exp(-3 * dt));
    this.camera.lookAt(center);
    // slide sideways in camera space so the hero car shows beside the menu panel on wide screens
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(this.camera.quaternion);
    const wide = this.camera.aspect > 1.3 ? 1 : 0;
    this.camera.position.addScaledVector(right, 3.6 * wide);
    this.camera.lookAt(center.clone().addScaledVector(right, 3.6 * wide));
    this.camera.fov = 55;
    this.camera.updateProjectionMatrix();
  }

  private advanceWorld() {
    this.road.update(this.distance);
    this.guardrail.update(this.distance);
    this.rockWall.update(this.distance);
    this.valley.update(this.distance);
    this.scenery.update(this.distance);
    this.updateSunPosition();
  }

  private updateSunPosition() {
    const center = this.roadPath.point(this.distance, 0, 0);
    this.sun.target.position.copy(center);
    this.sun.target.updateMatrixWorld();
    this.sun.position.copy(this.sky.sunDir).multiplyScalar(200).add(this.sun.target.position);
  }

  private spinWheels(dt: number) {
    const spin = (this.speed * dt) / this.player.wheelRadius;
    for (const w of this.player.wheels) w.rotation.x -= spin;
  }

  private update(dt: number) {
    const p = this.params;
    const input = this.input;

    // --- longitudinal ---
    let target = p.cruise;
    let accel = 5.5;
    const braking = input.brake;
    const throttle = input.throttle && !braking;
    if (braking) {
      target = p.minSpeed;
      accel = 17;
    } else if (throttle) {
      target = p.boost;
      accel = 7.5;
    }
    const diff = target - this.speed;
    const rate = diff > 0 ? accel : braking ? 17 : 4.5;
    const dv = Math.sign(diff) * Math.min(Math.abs(diff), rate * dt);
    this.speed += dv;
    this.accelVis = lerp(this.accelVis, dv / Math.max(dt, 1e-4), Math.min(1, dt * 6));

    // --- lateral ---
    const steer = input.steer;
    const speedFactor = clamp(this.speed / 16, 0, 1);
    const targetVx = steer * 11.5 * speedFactor;
    this.vx += (targetVx - this.vx) * Math.min(1, dt * 7.5);
    this.px += this.vx * dt;
    this.steerVis = lerp(this.steerVis, steer, Math.min(1, dt * 8));
    const limit = ROAD_HALF - 0.25 - this.player.halfWidth;
    if (Math.abs(this.px) > limit) {
      this.px = Math.sign(this.px) * limit;
      if (Math.abs(this.vx) > 2.5) {
        this.shake = Math.max(this.shake, 0.5);
        this.audio.playBump();
      }
      this.vx *= -0.25;
      this.speed *= 0.992;
    }
    const laneEdge = ROAD_HALF - SHOULDER;
    const onShoulder = Math.abs(this.px) + this.player.halfWidth * 0.6 > laneEdge;
    this.rumble = onShoulder ? 1 : Math.max(0, this.rumble - dt * 4);
    if (onShoulder) this.speed -= this.speed * 0.35 * dt;

    // --- distance / score ---
    const dz = this.speed * dt;
    this.distance += dz;
    this.levelDist += dz;
    const speedBonus = this.speed > p.cruise * 1.05 ? 1.6 : 1;
    this.score += dz * 0.6 * (1 + 0.3 * (this.level - 1)) * speedBonus;
    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) this.combo = 0;
    }
    if (this.invuln > 0) this.invuln -= dt;

    this.advanceWorld();
    this.updateTraffic(dt, dz);
    this.updateCoins(dt, dz);
    this.updateParticles(dt, dz);

    // --- player visuals ---
    const g = this.player.group;
    const playerY = this.rumble > 0 ? Math.abs(Math.sin(this.elapsed * 60)) * 0.03 : 0;
    this.placeOnRoad(g, this.px, 0, playerY, -this.vx * 0.032);
    g.rotation.z = this.vx * 0.011;
    g.rotation.x = clamp(this.accelVis * 0.004, -0.05, 0.03);
    this.spinWheels(dt);
    for (const piv of this.player.steerPivots) piv.rotation.y = -this.steerVis * 0.32;
    if (this.player.tailMat) this.player.tailMat.emissiveIntensity = braking ? 6 : 1.1;
    g.visible = !(this.invuln > 0 && Math.floor(this.elapsed * 12) % 2 === 0);

    // --- audio ---
    const rpm = clamp(this.speed / p.boost, 0, 1);
    this.audio.setEngine(throttle ? Math.min(1, rpm + 0.15) : rpm, clamp(this.speed / 80, 0, 1), true);

    // --- level ---
    if (this.levelDist >= p.levelLength) this.levelUp();
  }

  private levelUp() {
    this.level++;
    this.levelDist = 0;
    this.params = levelParams(this.level);
    this.setTimeOfDay(clamp((this.level - 1) / 7, 0, 1));
    this.audio.playLevelUp();
    this.callbacks.onEvent({ type: "levelup", level: this.level });
    this.emitHud();
  }

  // ---------- traffic ----------
  private laneBlockedNear(lane: number, z: number, window: number, except?: Traffic) {
    for (const t of this.traffic) {
      if (t === except || t.hit || t.lane < 0) continue;
      if (Math.abs(t.z - z) < window && (t.lane === lane || t.targetLane === lane)) return true;
    }
    return false;
  }

  private blockedLanesNear(z: number, window: number, except?: Traffic): Set<number> {
    const s = new Set<number>();
    for (const t of this.traffic) {
      if (t === except || t.hit || t.lane < 0) continue;
      if (Math.abs(t.z - z) < window) {
        s.add(t.lane);
        s.add(t.targetLane);
      }
    }
    return s;
  }

  private addBarrier(side: number, z: number) {
    const model = createBarrier();
    const x = side * (ROAD_HALF - SHOULDER / 2 - 0.05);
    this.placeOnRoad(model.group, x, z);
    this.scene.add(model.group);
    this.traffic.push({ model, lane: -1, targetLane: -1, x, z, speed: 0, passed: false, changeTimer: 0, hit: false, hitVx: 0, spinDir: 1, spinAngle: 0 });
  }

  private addTraffic(kind: Exclude<CarKind, "player" | "barrier">, lane: number, z: number, speed: number) {
    const color = TRAFFIC_COLORS[Math.floor(Math.random() * TRAFFIC_COLORS.length)];
    const model = createTrafficCar(kind, color);
    const x = LANE_X[lane];
    this.placeOnRoad(model.group, x, z);
    this.scene.add(model.group);
    this.traffic.push({ model, lane, targetLane: lane, x, z, speed, passed: false, changeTimer: rand(2, 6), hit: false, hitVx: 0, spinDir: 1, spinAngle: 0 });
  }

  private spawnWave() {
    const p = this.params;
    const lanes = [...Array(LANE_COUNT).keys()].sort(() => Math.random() - 0.5);
    const count = 1 + Math.floor(Math.random() * p.maxBlocked);
    const base = p.trafficSpeed + rand(-0.4, 0.4);
    for (const lane of lanes.slice(0, count)) {
      const z = -SPAWN_Z - rand(0, 16);
      const blocked = this.blockedLanesNear(z, 34);
      if (blocked.has(lane)) continue;
      blocked.add(lane);
      if (blocked.size >= LANE_COUNT) continue; // never wall off the road
      const r = Math.random();
      const kind: Exclude<CarKind, "player" | "barrier"> = r < p.truckChance ? "truck" : r < p.truckChance + 0.32 ? "suv" : "sedan";
      this.addTraffic(kind, lane, z, base);
    }
    if (Math.random() < p.barrierChance) {
      this.addBarrier(Math.random() < 0.5 ? -1 : 1, -SPAWN_Z - rand(20, 70));
    }
  }

  private updateTraffic(dt: number, dz: number) {
    const p = this.params;
    this.spawnAcc += dz;
    if (this.spawnAcc >= p.spawnGap) {
      this.spawnAcc = 0;
      this.spawnWave();
    }

    for (let i = this.traffic.length - 1; i >= 0; i--) {
      const t = this.traffic[i];
      t.z += (this.speed - t.speed) * dt;
      const g = t.model.group;

      if (t.hit) {
        t.speed = Math.max(0, t.speed - 14 * dt);
        t.x += t.hitVx * dt;
        t.hitVx *= Math.pow(0.3, dt);
        const lim = ROAD_HALF - 0.2 - t.model.halfWidth;
        if (Math.abs(t.x) > lim) {
          t.x = Math.sign(t.x) * lim;
          t.hitVx = 0;
        }
        t.spinAngle += t.spinDir * 6 * dt;
        this.placeOnRoad(g, t.x, t.z, 0, t.spinAngle);
        if (t.z > 45) {
          this.scene.remove(g);
          this.traffic.splice(i, 1);
        }
        continue;
      }

      // lane-change AI
      t.changeTimer -= dt;
      if (t.lane >= 0 && p.laneChangeChance > 0 && t.changeTimer <= 0 && t.lane === t.targetLane && t.z < -35 && t.z > -240) {
        t.changeTimer = rand(1, 3);
        if (Math.random() < p.laneChangeChance) {
          const dir = Math.random() < 0.5 ? -1 : 1;
          const nl = t.lane + dir;
          if (nl >= 0 && nl < LANE_COUNT && !this.laneBlockedNear(nl, t.z, 30, t)) {
            const blocked = this.blockedLanesNear(t.z, 30, t);
            blocked.add(nl);
            if (blocked.size < LANE_COUNT) {
              t.targetLane = nl;
              t.changeTimer = 7;
            }
          }
        }
      }
      const tx = t.lane >= 0 ? LANE_X[t.targetLane] : t.x;
      if (t.x !== tx) {
        const d = tx - t.x;
        const step = 2.4 * dt;
        if (Math.abs(d) <= step) {
          t.x = tx;
          t.lane = t.targetLane;
        } else t.x += Math.sign(d) * step;
      }
      this.placeOnRoad(g, t.x, t.z, 0, clamp(-(tx - t.x) * 0.06, -0.12, 0.12));

      // collision / near-miss
      const dx = Math.abs(t.x - this.px);
      const dzAbs = Math.abs(t.z);
      const overlapX = dx < t.model.halfWidth + this.player.halfWidth - 0.18;
      const overlapZ = dzAbs < t.model.halfLength + this.player.halfLength - 0.25;
      if (overlapX && overlapZ) {
        if (this.invuln <= 0) this.crash(t);
      } else if (!t.passed && t.z > this.player.halfLength) {
        t.passed = true;
        const gap = dx - (t.model.halfWidth + this.player.halfWidth);
        if (gap < 0.8 && this.invuln <= 0) this.nearMiss();
      }

      if (t.z > 45) {
        this.scene.remove(g);
        this.traffic.splice(i, 1);
      }
    }
  }

  private nearMiss() {
    this.comboTimer = 3.5;
    this.combo = Math.min(this.combo + 1, 8);
    const pts = 100 * this.level * this.combo;
    this.score += pts;
    this.audio.playNearMiss();
    this.callbacks.onEvent({ type: "nearmiss", points: pts, combo: this.combo });
  }

  private crash(t: Traffic) {
    this.lives--;
    this.invuln = 2.6;
    this.shake = 1.2;
    this.combo = 0;
    this.comboTimer = 0;
    this.speed = Math.min(this.speed, this.params.cruise * 0.35);
    this.audio.playCrash();
    const side = Math.sign(t.x - this.px) || 1;
    t.hit = true;
    t.passed = true;
    t.hitVx = side * rand(4, 7);
    t.spinDir = -side;
    t.speed = Math.max(t.speed, this.speed * 0.9);
    this.vx = -side * 3;
    this.spawnParticles(t.x, 0.8, t.z);
    if (this.lives <= 0) {
      this.gameOver();
    } else {
      this.callbacks.onEvent({ type: "crash", livesLeft: this.lives });
    }
    this.emitHud();
  }

  private gameOver() {
    this.phase = "gameover";
    this.audio.setEngine(0, 0, false);
    this.audio.playGameOver();
    const score = Math.floor(this.score);
    const newBest = score > this.best;
    if (newBest) {
      this.best = score;
      localStorage.setItem(BEST_KEY, String(score));
    }
    this.callbacks.onEvent({ type: "gameover", score, best: this.best, distance: Math.floor(this.distance), level: this.level, newBest });
    this.emitHud();
  }

  // ---------- coins ----------
  private updateCoins(dt: number, dz: number) {
    this.coinAcc += dz;
    if (this.coinAcc >= this.nextCoinGap && this.coins.length < MAX_COINS - 6) {
      this.coinAcc = 0;
      this.nextCoinGap = rand(110, 200);
      const lane = Math.floor(Math.random() * LANE_COUNT);
      const z0 = -SPAWN_Z - 10;
      if (!this.laneBlockedNear(lane, z0 - 12, 36)) {
        for (let i = 0; i < 6; i++) this.coins.push({ x: LANE_X[lane], z: z0 - i * 4.5 });
      }
    }
    const spin = this.elapsed * 4;
    let n = 0;
    for (let i = this.coins.length - 1; i >= 0; i--) {
      const c = this.coins[i];
      c.z += dz;
      if (Math.abs(c.x - this.px) < 1.35 && Math.abs(c.z) < 2.3) {
        const pts = 50 * this.level;
        this.score += pts;
        this.audio.playCoin();
        this.callbacks.onEvent({ type: "coin", points: pts });
        this.coins.splice(i, 1);
        continue;
      }
      if (c.z > 20) {
        this.coins.splice(i, 1);
        continue;
      }
      const coinS = this.distance - c.z;
      const coinFrame = this.roadPath.frame(coinS);
      this.dummy.position.copy(this.roadPath.point(coinS, c.x, 1.0 + Math.sin(spin + i) * 0.08));
      this.dummy.rotation.set(0, coinFrame.yaw + spin + i * 0.5, 0);
      this.dummy.scale.set(1, 1, 1);
      this.dummy.updateMatrix();
      this.coinMesh.setMatrixAt(n++, this.dummy.matrix);
    }
    this.coinMesh.count = n;
    this.coinMesh.instanceMatrix.needsUpdate = true;
    void dt;
  }

  // ---------- particles ----------
  private spawnParticles(x: number, y: number, z: number) {
    for (let i = 0; i < 36; i++) {
      if (this.particles.length >= MAX_PARTICLES) this.particles.shift();
      this.particles.push({
        pos: new THREE.Vector3(x + rand(-0.6, 0.6), y + rand(0, 0.8), z + rand(-1, 1)),
        vel: new THREE.Vector3(rand(-7, 7), rand(2, 11), rand(-4, 10)),
        life: rand(0.5, 1.1),
      });
    }
  }

  private updateParticles(dt: number, dz: number) {
    let n = 0;
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life -= dt;
      if (pt.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      pt.vel.y -= 22 * dt;
      pt.pos.addScaledVector(pt.vel, dt);
      pt.pos.z += dz;
      if (pt.pos.y < 0.07) {
        pt.pos.y = 0.07;
        pt.vel.y *= -0.4;
        pt.vel.x *= 0.7;
      }
      const particleS = this.distance - pt.pos.z;
      const particleFrame = this.roadPath.frame(particleS);
      this.dummy.position.copy(this.roadPath.point(particleS, pt.pos.x, pt.pos.y));
      this.dummy.rotation.set(pt.life * 9, particleFrame.yaw + pt.life * 7, 0);
      const s = clamp(pt.life * 2, 0.2, 1);
      this.dummy.scale.set(s, s, s);
      this.dummy.updateMatrix();
      this.particleMesh.setMatrixAt(n++, this.dummy.matrix);
    }
    this.particleMesh.count = n;
    this.particleMesh.instanceMatrix.needsUpdate = true;
  }

  // ---------- camera ----------
  private updateChaseCamera(dt: number) {
    const s01 = clamp(this.speed / 80, 0, 1);
    const cameraZ = 6.3 + s01 * 1.8;
    const target = this.roadPath.relativePoint(this.distance, this.px * 0.55, cameraZ, 2.8 + s01 * 0.5);
    this.camera.position.lerp(target, 1 - Math.exp(-5 * dt));
    if (this.shake > 0) {
      this.camera.position.x += (Math.random() - 0.5) * 0.6 * this.shake;
      this.camera.position.y += (Math.random() - 0.5) * 0.45 * this.shake;
      this.shake = Math.max(0, this.shake - dt * 1.5);
    }
    if (this.rumble > 0) {
      this.camera.position.y += (Math.random() - 0.5) * 0.06 * this.rumble;
      this.camera.position.x += (Math.random() - 0.5) * 0.04 * this.rumble;
    }
    const hs = s01 * s01 * 0.02;
    this.camera.position.x += (Math.random() - 0.5) * hs;
    this.camera.position.y += (Math.random() - 0.5) * hs;
    this.camera.lookAt(this.roadPath.point(this.distance + 14, this.px * 0.85, 1.0));
    const fov = 60 + s01 * 20;
    if (Math.abs(this.camera.fov - fov) > 0.05) {
      this.camera.fov = lerp(this.camera.fov, fov, Math.min(1, dt * 4));
      this.camera.updateProjectionMatrix();
    }
  }
}

import * as THREE from "three";

function makeCanvas(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
}

function addNoise(ctx: CanvasRenderingContext2D, w: number, h: number, amount: number) {
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (Math.random() - 0.5) * amount;
    d[i] = Math.max(0, Math.min(255, d[i] + n));
    d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + n));
    d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + n));
  }
  ctx.putImageData(img, 0, 0);
}

export interface RoadSpec {
  roadWidth: number; // total asphalt width incl. shoulders
  laneCount: number;
  laneWidth: number;
  tileLength: number; // meters of road one texture tile covers (dash cycle)
}

/** Asphalt with lane markings; one tile = full road width × tileLength metres. */
export function createAsphaltTexture(spec: RoadSpec, anisotropy: number): THREE.CanvasTexture {
  const W = 1024;
  const H = 1024;
  const c = makeCanvas(W, H);
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#2a2c2f";
  ctx.fillRect(0, 0, W, H);
  addNoise(ctx, W, H, 34);

  // subtle big patches
  for (let i = 0; i < 40; i++) {
    ctx.fillStyle = `rgba(${Math.random() > 0.5 ? 255 : 0},${Math.random() > 0.5 ? 255 : 0},${Math.random() > 0.5 ? 255 : 0},0.025)`;
    const x = Math.random() * W;
    const y = Math.random() * H;
    ctx.beginPath();
    ctx.ellipse(x, y, 40 + Math.random() * 120, 80 + Math.random() * 300, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  const pxPerM = W / spec.roadWidth;
  const pxPerMz = H / spec.tileLength;
  const shoulder = (spec.roadWidth - spec.laneCount * spec.laneWidth) / 2;

  // tyre wear tracks
  for (let l = 0; l < spec.laneCount; l++) {
    const cx = shoulder + (l + 0.5) * spec.laneWidth;
    for (const off of [-0.85, 0.85]) {
      const x0 = (cx + off - 0.5) * pxPerM;
      const g = ctx.createLinearGradient(x0, 0, x0 + pxPerM, 0);
      g.addColorStop(0, "rgba(0,0,0,0)");
      g.addColorStop(0.5, "rgba(0,0,0,0.22)");
      g.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = g;
      ctx.fillRect(x0, 0, pxPerM, H);
    }
  }

  // cracks
  ctx.strokeStyle = "rgba(0,0,0,0.35)";
  ctx.lineWidth = 2;
  for (let i = 0; i < 14; i++) {
    let x = Math.random() * W;
    let y = Math.random() * H;
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let s = 0; s < 8; s++) {
      x += (Math.random() - 0.5) * 60;
      y += Math.random() * 40;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  const lineW = 0.15 * pxPerM;
  // solid edge lines
  ctx.fillStyle = "#e9e7df";
  ctx.fillRect(shoulder * pxPerM - lineW / 2, 0, lineW, H);
  ctx.fillRect((shoulder + spec.laneCount * spec.laneWidth) * pxPerM - lineW / 2, 0, lineW, H);
  // rumble strips on shoulders
  ctx.fillStyle = "rgba(255,255,255,0.08)";
  for (let y = 0; y < H; y += pxPerMz * 0.5) {
    ctx.fillRect((shoulder - 0.45) * pxPerM, y, 0.25 * pxPerM, pxPerMz * 0.2);
    ctx.fillRect((shoulder + spec.laneCount * spec.laneWidth + 0.2) * pxPerM, y, 0.25 * pxPerM, pxPerMz * 0.2);
  }
  // dashed lane lines (3 m dash, rest gap)
  ctx.fillStyle = "#f2f0e8";
  for (let l = 1; l < spec.laneCount; l++) {
    const x = (shoulder + l * spec.laneWidth) * pxPerM;
    ctx.fillRect(x - lineW / 2, H * 0.2, lineW, 3 * pxPerMz);
  }
  // wear the paint slightly
  ctx.globalCompositeOperation = "destination-out";
  for (let i = 0; i < 400; i++) {
    ctx.fillStyle = "rgba(0,0,0,0.5)";
    ctx.fillRect(Math.random() * W, Math.random() * H, 3, 3);
  }
  ctx.globalCompositeOperation = "source-over";

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

export function createGrassTexture(anisotropy: number): THREE.CanvasTexture {
  const S = 512;
  const c = makeCanvas(S, S);
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#4b6b2d";
  ctx.fillRect(0, 0, S, S);
  for (let i = 0; i < 2500; i++) {
    const g = 90 + Math.random() * 60;
    const r = 50 + Math.random() * 50;
    ctx.fillStyle = `rgba(${r},${g},${30 + Math.random() * 30},${0.25 + Math.random() * 0.4})`;
    ctx.beginPath();
    ctx.ellipse(Math.random() * S, Math.random() * S, 3 + Math.random() * 14, 2 + Math.random() * 6, Math.random() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
  // dry patches
  for (let i = 0; i < 25; i++) {
    ctx.fillStyle = `rgba(150,130,70,${0.08 + Math.random() * 0.12})`;
    ctx.beginPath();
    ctx.ellipse(Math.random() * S, Math.random() * S, 20 + Math.random() * 60, 15 + Math.random() * 40, Math.random() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
  addNoise(ctx, S, S, 30);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/** Soft radial blob used as fake contact shadow under vehicles. */
export function createBlobTexture(): THREE.CanvasTexture {
  const S = 128;
  const c = makeCanvas(S, S);
  const ctx = c.getContext("2d")!;
  const g = ctx.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  g.addColorStop(0, "rgba(0,0,0,0.85)");
  g.addColorStop(0.45, "rgba(0,0,0,0.55)");
  g.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Green highway gantry sign. */
export function createSignTexture(line1: string, line2: string): THREE.CanvasTexture {
  const W = 512;
  const H = 192;
  const c = makeCanvas(W, H);
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#0f6b3a";
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, W - 16, H - 16);
  ctx.fillStyle = "#ffffff";
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.font = "bold 58px 'Helvetica Neue', Arial, sans-serif";
  ctx.fillText(line1, 32, 66);
  ctx.font = "bold 44px 'Helvetica Neue', Arial, sans-serif";
  ctx.fillText(line2, 32, 134);
  // arrow
  ctx.beginPath();
  ctx.moveTo(W - 48, 96);
  ctx.lineTo(W - 100, 60);
  ctx.lineTo(W - 100, 84);
  ctx.lineTo(W - 150, 84);
  ctx.lineTo(W - 150, 108);
  ctx.lineTo(W - 100, 108);
  ctx.lineTo(W - 100, 132);
  ctx.closePath();
  ctx.fill();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Roadside billboard advert. */
export function createBillboardTexture(title: string, subtitle: string, colorA: string, colorB: string): THREE.CanvasTexture {
  const W = 512;
  const H = 256;
  const c = makeCanvas(W, H);
  const ctx = c.getContext("2d")!;
  const g = ctx.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, colorA);
  g.addColorStop(1, colorB);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  // decorative stripes
  ctx.fillStyle = "rgba(255,255,255,0.12)";
  for (let i = -2; i < 8; i++) {
    ctx.beginPath();
    ctx.moveTo(i * 90, H);
    ctx.lineTo(i * 90 + 60, H);
    ctx.lineTo(i * 90 + 200, 0);
    ctx.lineTo(i * 90 + 140, 0);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = "#ffffff";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = "italic 900 64px 'Helvetica Neue', Arial, sans-serif";
  ctx.fillText(title, W / 2, 100);
  ctx.font = "600 30px 'Helvetica Neue', Arial, sans-serif";
  ctx.fillStyle = "rgba(255,255,255,0.9)";
  ctx.fillText(subtitle, W / 2, 170);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

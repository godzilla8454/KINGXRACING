import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

export type CarKind = "player" | "sedan" | "suv" | "truck" | "barrier";

export interface CarModel {
  group: THREE.Group;
  kind: CarKind;
  halfWidth: number;
  halfLength: number;
  wheels: THREE.Object3D[];
  steerPivots: THREE.Object3D[];
  tailMat: THREE.MeshStandardMaterial | null;
  paintMat: THREE.MeshStandardMaterial;
  wheelRadius: number;
}

type VehicleKind = Exclude<CarKind, "barrier">;
type Vec3 = [number, number, number];

interface BodySection {
  z: number;
  halfWidth: number;
  bottom: number;
  top: number;
}

interface KindSpec {
  length: number;
  width: number;
  wheelRadius: number;
  wheelX: number;
  wheelWidth: number;
  axles: number[];
  roofHeight: number;
  sections: BodySection[];
  truck?: boolean;
}

// The hero car is dimensioned in metres. The body stations include the bumpers;
// the flared arches and tyres stay inside the 1.86 m overall width.
export const PLAYER_LENGTH = 4.1;
export const PLAYER_WIDTH = 1.86;

const SPECS: Record<VehicleKind, KindSpec> = {
  player: {
    length: PLAYER_LENGTH,
    width: PLAYER_WIDTH,
    wheelRadius: 0.36,
    wheelX: 0.78,
    wheelWidth: 0.27,
    axles: [-1.35, 1.35],
    roofHeight: 1.46,
    sections: [
      { z: -2.05, halfWidth: 0.72, bottom: 0.28, top: 0.58 },
      { z: -1.92, halfWidth: 0.82, bottom: 0.25, top: 0.76 },
      { z: -1.35, halfWidth: 0.84, bottom: 0.25, top: 0.88 },
      { z: -0.82, halfWidth: 0.82, bottom: 0.25, top: 1.0 },
      { z: -0.42, halfWidth: 0.76, bottom: 0.25, top: 1.43 },
      { z: 0.72, halfWidth: 0.76, bottom: 0.25, top: 1.46 },
      { z: 1.18, halfWidth: 0.8, bottom: 0.25, top: 1.18 },
      { z: 1.82, halfWidth: 0.82, bottom: 0.28, top: 0.94 },
      { z: 2.05, halfWidth: 0.72, bottom: 0.3, top: 0.76 },
    ],
  },
  sedan: {
    length: 4.6,
    width: 1.82,
    wheelRadius: 0.34,
    wheelX: 0.76,
    wheelWidth: 0.25,
    axles: [-1.42, 1.42],
    roofHeight: 1.42,
    sections: [
      { z: -2.3, halfWidth: 0.7, bottom: 0.28, top: 0.62 },
      { z: -2.12, halfWidth: 0.82, bottom: 0.25, top: 0.82 },
      { z: -1.42, halfWidth: 0.84, bottom: 0.25, top: 0.94 },
      { z: -0.82, halfWidth: 0.8, bottom: 0.25, top: 1.02 },
      { z: -0.35, halfWidth: 0.74, bottom: 0.25, top: 1.4 },
      { z: 0.72, halfWidth: 0.74, bottom: 0.25, top: 1.42 },
      { z: 1.35, halfWidth: 0.8, bottom: 0.25, top: 1.08 },
      { z: 2.12, halfWidth: 0.8, bottom: 0.28, top: 0.9 },
      { z: 2.3, halfWidth: 0.7, bottom: 0.3, top: 0.72 },
    ],
  },
  suv: {
    length: 4.9,
    width: 1.98,
    wheelRadius: 0.4,
    wheelX: 0.82,
    wheelWidth: 0.29,
    axles: [-1.5, 1.5],
    roofHeight: 1.78,
    sections: [
      { z: -2.45, halfWidth: 0.76, bottom: 0.32, top: 0.72 },
      { z: -2.25, halfWidth: 0.88, bottom: 0.28, top: 0.98 },
      { z: -1.5, halfWidth: 0.9, bottom: 0.28, top: 1.16 },
      { z: -0.95, halfWidth: 0.87, bottom: 0.28, top: 1.28 },
      { z: -0.5, halfWidth: 0.8, bottom: 0.28, top: 1.75 },
      { z: 0.85, halfWidth: 0.8, bottom: 0.28, top: 1.78 },
      { z: 1.55, halfWidth: 0.86, bottom: 0.28, top: 1.48 },
      { z: 2.25, halfWidth: 0.88, bottom: 0.3, top: 1.08 },
      { z: 2.45, halfWidth: 0.76, bottom: 0.32, top: 0.82 },
    ],
  },
  truck: {
    length: 8.8,
    width: 2.35,
    wheelRadius: 0.5,
    wheelX: 0.94,
    wheelWidth: 0.36,
    axles: [-3.25, 1.65, 3.45],
    roofHeight: 3.0,
    truck: true,
    sections: [
      { z: -4.4, halfWidth: 0.86, bottom: 0.42, top: 0.82 },
      { z: -4.18, halfWidth: 1.08, bottom: 0.38, top: 1.1 },
      { z: -3.1, halfWidth: 1.12, bottom: 0.38, top: 1.3 },
      { z: -2.1, halfWidth: 1.08, bottom: 0.38, top: 1.42 },
      { z: -1.65, halfWidth: 1.02, bottom: 0.38, top: 2.95 },
      { z: -0.95, halfWidth: 1.02, bottom: 0.38, top: 3.0 },
    ],
  },
};

const glassMat = new THREE.MeshStandardMaterial({
  color: 0x101c28,
  metalness: 0.15,
  roughness: 0.2,
  side: THREE.DoubleSide,
});
const rubberMat = new THREE.MeshStandardMaterial({ color: 0x171719, roughness: 0.96, metalness: 0 });
const treadMat = new THREE.MeshStandardMaterial({ color: 0x242427, roughness: 0.9, metalness: 0 });
const darkMat = new THREE.MeshStandardMaterial({ color: 0x202326, roughness: 0.62, metalness: 0.25 });
const chromeMat = new THREE.MeshStandardMaterial({ color: 0xc4c9cc, roughness: 0.28, metalness: 0.8 });
const headMat = new THREE.MeshStandardMaterial({ color: 0xfff4d6, emissive: 0xffe5a3, emissiveIntensity: 2.2, roughness: 0.25 });
const plateMat = new THREE.MeshStandardMaterial({ color: 0xe8e8e2, roughness: 0.65 });
const cargoMat = new THREE.MeshStandardMaterial({ color: 0xd8d8d2, roughness: 0.72, metalness: 0.08 });
const shadowMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.24, depthWrite: false, side: THREE.DoubleSide });
const orangeMat = new THREE.MeshStandardMaterial({ color: 0xe85d24, roughness: 0.65 });
const beaconMat = new THREE.MeshStandardMaterial({ color: 0xffd84a, emissive: 0xffb300, emissiveIntensity: 1.8, roughness: 0.3 });

function makeTailMat() {
  return new THREE.MeshStandardMaterial({ color: 0x6b1010, emissive: 0xff2418, emissiveIntensity: 1.1, roughness: 0.32 });
}

const paintCache = new Map<number, THREE.MeshStandardMaterial>();
export function getPaint(color: number): THREE.MeshStandardMaterial {
  let material = paintCache.get(color);
  if (!material) {
    material = new THREE.MeshStandardMaterial({
      color,
      metalness: 0.12,
      roughness: 0.4,
      side: THREE.DoubleSide,
    });
    paintCache.set(color, material);
  }
  return material;
}

/** Kept for callers that used the old lighting hook; materials are plain colours. */
export function getReflectiveMaterials(): THREE.MeshStandardMaterial[] {
  return [glassMat, chromeMat, ...paintCache.values()];
}

function rounded(width: number, height: number, depth: number, radius = 0.025): THREE.BufferGeometry {
  const r = Math.max(0.002, Math.min(radius, width * 0.45, height * 0.45, depth * 0.45));
  return new RoundedBoxGeometry(width, height, depth, 2, r);
}

/** Merge parts by material while keeping every part as real 3D geometry. */
class PartsBuilder {
  private parts = new Map<string, THREE.BufferGeometry[]>();

  add(key: string, geometry: THREE.BufferGeometry, position: Vec3 = [0, 0, 0], rotation: Vec3 = [0, 0, 0], scale: Vec3 = [1, 1, 1]) {
    const part = geometry.index ? geometry.toNonIndexed() : geometry.clone();
    if (!part.attributes.normal) part.computeVertexNormals();
    if (!part.attributes.uv) {
      part.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array(part.attributes.position.count * 2), 2));
    }
    for (const name of Object.keys(part.attributes)) {
      if (name !== "position" && name !== "normal" && name !== "uv") part.deleteAttribute(name);
    }
    const matrix = new THREE.Matrix4().compose(
      new THREE.Vector3(...position),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(...rotation)),
      new THREE.Vector3(...scale),
    );
    part.applyMatrix4(matrix);
    const list = this.parts.get(key) ?? [];
    list.push(part);
    this.parts.set(key, list);
  }

  build(): Map<string, THREE.BufferGeometry> {
    const result = new Map<string, THREE.BufferGeometry>();
    for (const [key, list] of this.parts) {
      const merged = mergeGeometries(list, false);
      if (merged) result.set(key, merged);
      list.forEach((part) => part.dispose());
    }
    return result;
  }
}

/** A lofted, capped body rather than a box or a flat side profile. */
function bodyGeometry(spec: KindSpec): THREE.BufferGeometry {
  const ringSize = 8;
  const positions: number[] = [];
  const indices: number[] = [];
  const rings: THREE.Vector3[][] = [];

  for (const section of spec.sections) {
    const w = section.halfWidth;
    const b = section.bottom;
    const t = section.top;
    const ring: [number, number][] = [
      [-w * 0.78, b],
      [w * 0.78, b],
      [w, b + 0.12],
      [w, t - 0.12],
      [w * 0.76, t],
      [-w * 0.76, t],
      [-w, t - 0.12],
      [-w, b + 0.12],
    ];
    const ringVertices: THREE.Vector3[] = [];
    for (const [x, y] of ring) {
      ringVertices.push(new THREE.Vector3(x, y, section.z));
      positions.push(x, y, section.z);
    }
    rings.push(ringVertices);
  }

  for (let i = 0; i < rings.length - 1; i++) {
    for (let j = 0; j < ringSize; j++) {
      const next = (j + 1) % ringSize;
      const a = i * ringSize + j;
      const b = i * ringSize + next;
      const c = (i + 1) * ringSize + j;
      const d = (i + 1) * ringSize + next;
      indices.push(a, b, c, b, d, c);
    }
  }

  // Cap the front and rear with triangle fans.
  const addCap = (ringIndex: number, reverse: boolean) => {
    const section = spec.sections[ringIndex];
    const centerIndex = positions.length / 3;
    positions.push(0, (section.bottom + section.top) / 2, section.z);
    for (let j = 0; j < ringSize; j++) {
      const next = (j + 1) % ringSize;
      const a = ringIndex * ringSize + j;
      const b = ringIndex * ringSize + next;
      if (reverse) indices.push(centerIndex, b, a);
      else indices.push(centerIndex, a, b);
    }
  };
  addCap(0, true);
  addCap(rings.length - 1, false);

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function panelGeometry(vertices: Vec3[]): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(vertices.flat(), 3));
  geometry.setIndex(vertices.length === 4 ? [0, 1, 2, 0, 2, 3] : [0, 1, 2]);
  geometry.computeVertexNormals();
  return geometry;
}

/** Curved, outward-flaring wheel arch with a visible lip. */
function fenderGeometry(spec: KindSpec, side: number, axleZ: number): THREE.BufferGeometry {
  const segments = 18;
  const positions: number[] = [];
  const indices: number[] = [];
  const innerX = side * (spec.width * 0.5 - 0.13);
  const outerX = side * (spec.width * 0.5);
  const innerRadius = spec.wheelRadius + 0.025;
  const outerRadius = spec.wheelRadius + 0.11;
  for (let i = 0; i <= segments; i++) {
    const angle = (i / segments) * Math.PI;
    const sin = Math.sin(angle);
    const cos = Math.cos(angle);
    positions.push(
      innerX, spec.wheelRadius + innerRadius * sin, axleZ + innerRadius * cos,
      outerX, spec.wheelRadius + outerRadius * sin, axleZ + outerRadius * cos,
    );
    if (i < segments) {
      const a = i * 2;
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function addWheelParts(builder: PartsBuilder, x: number, y: number, z: number, spec: KindSpec) {
  const r = spec.wheelRadius;
  const w = spec.wheelWidth;
  const tire = new THREE.CylinderGeometry(r - 0.025, r - 0.025, w, 24, 1);
  tire.rotateZ(Math.PI / 2);
  builder.add("rubber", tire, [x, y, z]);

  const rim = new THREE.CylinderGeometry(r * 0.57, r * 0.57, w + 0.025, 18, 1);
  rim.rotateZ(Math.PI / 2);
  builder.add("chrome", rim, [x, y, z]);
  const hub = new THREE.CylinderGeometry(r * 0.18, r * 0.18, w + 0.02, 12, 1);
  hub.rotateZ(Math.PI / 2);
  builder.add("dark", hub, [x, y, z]);

  const ring = new THREE.TorusGeometry(r * 0.59, 0.025, 6, 20);
  ring.rotateY(Math.PI / 2);
  builder.add("chrome", ring, [x, y, z]);

  // Individual tread blocks around the tyre circumference, not a texture.
  const treadCount = 18;
  for (let i = 0; i < treadCount; i++) {
    const angle = (i / treadCount) * Math.PI * 2;
    const block = new THREE.BoxGeometry(w * 0.94, 0.052, 0.105);
    builder.add(
      i % 2 === 0 ? "rubber" : "tread",
      block,
      [x, y + (r - 0.025) * Math.cos(angle), z + (r - 0.025) * Math.sin(angle)],
      [angle, 0, 0],
    );
  }

  // Five spokes and a brake disc make the wheel readable from the chase camera.
  for (let i = 0; i < 5; i++) {
    const angle = (i / 5) * Math.PI * 2;
    builder.add("chrome", new THREE.BoxGeometry(w * 0.52, r * 1.02, 0.055), [x, y, z], [angle, 0, 0]);
  }
  const disc = new THREE.CylinderGeometry(r * 0.43, r * 0.43, w * 0.22, 18, 1);
  disc.rotateZ(Math.PI / 2);
  builder.add("dark", disc, [x, y, z]);
}

function addWindows(builder: PartsBuilder, spec: KindSpec) {
  const length = spec.length;
  const roof = spec.roofHeight;
  const belt = spec.truck ? 1.55 : roof * 0.68;
  const sideX = spec.width * 0.43 + 0.018;
  const frontBase = -length * 0.18;
  const roofFront = -length * 0.1;
  const roofRear = length * 0.16;
  const rearBase = length * 0.29;

  for (const side of [-1, 1]) {
    const x = side * sideX;
    const frontWindow: Vec3[] = [
      [x, belt, frontBase],
      [x, roof - 0.055, roofFront],
      [x, roof - 0.055, length * 0.03],
      [x, belt, length * 0.03],
    ];
    const rearWindow: Vec3[] = [
      [x, belt, length * 0.08],
      [x, roof - 0.055, length * 0.08],
      [x, roof - 0.055, roofRear],
      [x, belt, rearBase],
    ];
    builder.add("glass", panelGeometry(frontWindow));
    builder.add("glass", panelGeometry(rearWindow));
  }

  const windshield: Vec3[] = [
    [-spec.width * 0.34, belt, frontBase - 0.025],
    [spec.width * 0.34, belt, frontBase - 0.025],
    [spec.width * 0.29, roof - 0.045, roofFront],
    [-spec.width * 0.29, roof - 0.045, roofFront],
  ];
  const rearGlassTop = length * 0.17;
  const rearGlassBottom = length * 0.44;
  const rearGlass: Vec3[] = [
    [-spec.width * 0.29, roof + 0.015, rearGlassTop],
    [spec.width * 0.29, roof + 0.015, rearGlassTop],
    [spec.width * 0.34, roof * 0.68 + 0.04, rearGlassBottom],
    [-spec.width * 0.34, roof * 0.68 + 0.04, rearGlassBottom],
  ];
  builder.add("glass", panelGeometry(windshield));
  if (!spec.truck) builder.add("glass", panelGeometry(rearGlass));
}

function addLightsAndTrim(builder: PartsBuilder, spec: KindSpec, player: boolean) {
  const hl = spec.length / 2;
  const hw = spec.width / 2;
  const frontZ = -hl + 0.08;
  const rearZ = hl - 0.08;
  const lightY = spec.truck ? 1.0 : spec.roofHeight * 0.47;
  const lightX = spec.truck ? hw * 0.65 : hw * 0.58;

  builder.add("dark", rounded(spec.width * 0.58, 0.18, 0.065, 0.018), [0, lightY - 0.18, frontZ]);
  for (const side of [-1, 1]) {
    builder.add("head", rounded(spec.truck ? 0.34 : 0.38, 0.15, 0.07, 0.025), [side * lightX, lightY, frontZ - 0.012]);
    builder.add("tail", rounded(spec.truck ? 0.28 : 0.36, 0.14, 0.065, 0.02), [side * lightX, lightY + 0.05, rearZ + 0.012]);
  }

  builder.add("dark", rounded(spec.width * 0.88, 0.15, 0.1, 0.025), [0, 0.35, -hl + 0.06]);
  builder.add("dark", rounded(spec.width * 0.88, 0.15, 0.1, 0.025), [0, 0.35, hl - 0.06]);
  builder.add("plate", rounded(0.46, 0.12, 0.035, 0.01), [0, lightY - 0.12, rearZ + 0.04]);

  if (!spec.truck) {
    for (const side of [-1, 1]) {
      builder.add("paint", rounded(0.13, 0.09, 0.18, 0.025), [side * (hw * 0.88), spec.roofHeight * 0.72, -spec.length * 0.17]);
      builder.add("dark", rounded(0.075, 0.12, spec.length * 0.48, 0.018), [side * (hw - 0.04), 0.27, 0]);
    }
  }

  if (player) {
    // Rally wing: two supports, an airfoil-like blade and end plates.
    for (const side of [-1, 1]) {
      builder.add("dark", rounded(0.07, 0.38, 0.1, 0.015), [side * 0.55, 1.13, 1.72]);
      builder.add("paint", rounded(0.055, 0.24, 0.46, 0.015), [side * 0.86, 1.32, 1.72]);
    }
    builder.add("paint", rounded(1.72, 0.075, 0.43, 0.025), [0, 1.34, 1.72], [-0.12, 0, 0]);

    // Roof-mounted rally light bar and four separate lamps.
    builder.add("dark", rounded(1.28, 0.11, 0.18, 0.025), [0, 1.54, -0.3]);
    for (const x of [-0.48, -0.16, 0.16, 0.48]) {
      const lamp = new THREE.CylinderGeometry(0.085, 0.085, 0.12, 12, 1);
      lamp.rotateX(Math.PI / 2);
      builder.add("dark", lamp, [x, 1.54, -0.41]);
      const lens = new THREE.CylinderGeometry(0.07, 0.07, 0.025, 12, 1);
      lens.rotateX(Math.PI / 2);
      builder.add("head", lens, [x, 1.54, -0.48]);
    }

    // Skid plate and mud flaps reinforce the rally silhouette.
    builder.add("chrome", rounded(1.0, 0.055, 0.28, 0.015), [0, 0.22, -1.88]);
    for (const side of [-1, 1]) {
      builder.add("dark", rounded(0.28, 0.28, 0.035, 0.01), [side * spec.wheelX, 0.25, 1.77]);
    }
  }
}

function buildKindGeometry(kind: VehicleKind, withWheels: boolean): Map<string, THREE.BufferGeometry> {
  const spec = SPECS[kind];
  const builder = new PartsBuilder();
  builder.add("paint", bodyGeometry(spec));

  if (spec.truck) {
    builder.add("cargo", rounded(spec.width, 2.55, 5.65, 0.08), [0, 1.72, 1.45]);
    builder.add("dark", rounded(spec.width * 0.92, 0.35, 6.0, 0.04), [0, 0.48, 1.25]);
    for (const side of [-1, 1]) {
      const exhaust = new THREE.CylinderGeometry(0.09, 0.09, 1.4, 10);
      builder.add("chrome", exhaust, [side * (spec.width * 0.5 - 0.25), 1.8, -2.25]);
    }
  }

  addWindows(builder, spec);
  addLightsAndTrim(builder, spec, kind === "player");

  for (const side of [-1, 1]) {
    for (const axle of spec.axles) builder.add("paint", fenderGeometry(spec, side, axle));
  }
  if (withWheels) {
    for (const axle of spec.axles) {
      for (const side of [-1, 1]) addWheelParts(builder, side * spec.wheelX, spec.wheelRadius, axle, spec);
    }
  }
  return builder.build();
}

function materialFor(key: string, paint: THREE.MeshStandardMaterial, tail: THREE.MeshStandardMaterial | null): THREE.Material {
  switch (key) {
    case "paint": return paint;
    case "glass": return glassMat;
    case "rubber": return rubberMat;
    case "tread": return treadMat;
    case "dark": return darkMat;
    case "chrome": return chromeMat;
    case "head": return headMat;
    case "tail": return tail ?? darkMat;
    case "plate": return plateMat;
    case "cargo": return cargoMat;
    case "orange": return orangeMat;
    case "beacon": return beaconMat;
    default: return darkMat;
  }
}

const kindGeoCache = new Map<VehicleKind, Map<string, THREE.BufferGeometry>>();
let sharedTail: THREE.MeshStandardMaterial | null = null;

function addMeshes(group: THREE.Group, geometries: Map<string, THREE.BufferGeometry>, paint: THREE.MeshStandardMaterial, tail: THREE.MeshStandardMaterial | null) {
  for (const [key, geometry] of geometries) {
    const mesh = new THREE.Mesh(geometry, materialFor(key, paint, tail));
    mesh.castShadow = key === "paint" || key === "cargo" || key === "dark" || key === "rubber";
    mesh.receiveShadow = key === "paint" || key === "cargo";
    group.add(mesh);
  }
}

function makeShadow(width: number, length: number): THREE.Mesh {
  const geometry = new THREE.CircleGeometry(1, 32);
  geometry.rotateX(-Math.PI / 2);
  geometry.scale(width * 0.5, 1, length * 0.5);
  const shadow = new THREE.Mesh(geometry, shadowMat);
  shadow.position.y = 0.012;
  shadow.renderOrder = 1;
  return shadow;
}

function makePlayerWheel(spec: KindSpec): THREE.Group {
  const builder = new PartsBuilder();
  addWheelParts(builder, 0, 0, 0, spec);
  const group = new THREE.Group();
  addMeshes(group, builder.build(), getPaint(0xd01f2e), null);
  return group;
}

export function createPlayerCar(color: number): CarModel {
  const spec = SPECS.player;
  const paint = getPaint(color);
  const tail = makeTailMat();
  const group = new THREE.Group();
  const geometries = buildKindGeometry("player", false);
  addMeshes(group, geometries, paint, tail);

  const wheels: THREE.Object3D[] = [];
  const steerPivots: THREE.Object3D[] = [];
  spec.axles.forEach((z, axleIndex) => {
    for (const side of [-1, 1]) {
      const pivot = new THREE.Group();
      pivot.position.set(side * spec.wheelX, spec.wheelRadius, z);
      const wheel = makePlayerWheel(spec);
      pivot.add(wheel);
      group.add(pivot);
      wheels.push(wheel);
      if (axleIndex === 0) steerPivots.push(pivot);
    }
  });
  group.add(makeShadow(spec.width, spec.length));
  return {
    group,
    kind: "player",
    halfWidth: spec.width / 2,
    halfLength: spec.length / 2,
    wheels,
    steerPivots,
    tailMat: tail,
    paintMat: paint,
    wheelRadius: spec.wheelRadius,
  };
}

export function createTrafficCar(kind: Exclude<VehicleKind, "player">, color: number): CarModel {
  let geometries = kindGeoCache.get(kind);
  if (!geometries) {
    geometries = buildKindGeometry(kind, true);
    kindGeoCache.set(kind, geometries);
  }
  if (!sharedTail) sharedTail = makeTailMat();
  const paint = getPaint(color);
  const group = new THREE.Group();
  addMeshes(group, geometries, paint, sharedTail);
  const spec = SPECS[kind];
  group.add(makeShadow(spec.width, spec.length));
  return {
    group,
    kind,
    halfWidth: spec.width / 2,
    halfLength: spec.length / 2,
    wheels: [],
    steerPivots: [],
    tailMat: null,
    paintMat: paint,
    wheelRadius: spec.wheelRadius,
  };
}

export const TRAFFIC_COLORS = [0xe8e8e2, 0xaeb5ba, 0x24272b, 0x485059, 0x9a2828, 0x234b82, 0x3e6b46, 0xc9bda4, 0x71517e, 0xc66a2c];

let barrierGeometries: Map<string, THREE.BufferGeometry> | null = null;

export function createBarrier(): CarModel {
  if (!barrierGeometries) {
    const builder = new PartsBuilder();
    const stripeWidth = 2 / 6;
    for (let i = 0; i < 6; i++) {
      builder.add(i % 2 === 0 ? "orange" : "plate", rounded(stripeWidth, 0.72, 0.12, 0.015), [-1 + stripeWidth * (i + 0.5), 0.75, 0]);
    }
    for (const x of [-0.9, 0.9]) builder.add("dark", rounded(0.12, 1.05, 0.5, 0.015), [x, 0.52, 0]);
    builder.add("dark", rounded(2.1, 0.08, 0.08, 0.01), [0, 1.12, 0]);
    const beacon = new THREE.CylinderGeometry(0.12, 0.14, 0.22, 10);
    builder.add("beacon", beacon, [0, 1.26, 0]);
    for (const [x, z] of [[-0.6, -1.5], [0.6, -1.5], [0, -2.8]]) {
      builder.add("orange", new THREE.ConeGeometry(0.22, 0.6, 10), [x, 0.3, z]);
      builder.add("dark", rounded(0.5, 0.04, 0.5, 0.01), [x, 0.02, z]);
    }
    barrierGeometries = builder.build();
  }
  const group = new THREE.Group();
  addMeshes(group, barrierGeometries, getPaint(0xe85d24), null);
  group.add(makeShadow(1.6, 3.4));
  return {
    group,
    kind: "barrier",
    halfWidth: 1,
    halfLength: 0.6,
    wheels: [],
    steerPivots: [],
    tailMat: null,
    paintMat: getPaint(0xe85d24),
    wheelRadius: 0.3,
  };
}

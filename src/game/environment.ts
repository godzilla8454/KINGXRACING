import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

// ---------- road constants (gameplay remains in road-local coordinates) ----------
export const LANE_COUNT = 4;
export const LANE_WIDTH = 3.6;
export const SHOULDER = 1.6;
export const ROAD_WIDTH = LANE_COUNT * LANE_WIDTH + SHOULDER * 2;
export const ROAD_HALF = ROAD_WIDTH / 2;
export const TILE_LENGTH = 12;
export const LANE_X = Array.from({ length: LANE_COUNT }, (_, i) => (i - (LANE_COUNT - 1) / 2) * LANE_WIDTH);
export const CHUNK_LEN = 100;
export const CHUNK_COUNT = 6;
export const ROAD_LENGTH = 760;

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const rand = (a: number, b: number) => a + Math.random() * (b - a);

// ---------- a continuous, curved road centreline ----------
export interface RoadFrame {
  position: THREE.Vector3;
  tangent: THREE.Vector3;
  right: THREE.Vector3;
  yaw: number;
}

/**
 * s is distance along the road. The game keeps its existing relative z values;
 * s = playerDistance - z, so negative z is always ahead of the player.
 */
export class RoadPath {
  frame(s: number): RoadFrame {
    const position = new THREE.Vector3(
      38 * Math.sin(s / 135) + 14 * Math.sin(s / 57),
      0,
      -s,
    );
    const dx = (38 / 135) * Math.cos(s / 135) + (14 / 57) * Math.cos(s / 57);
    const tangent = new THREE.Vector3(dx, 0, -1).normalize();
    const right = new THREE.Vector3(-tangent.z, 0, tangent.x).normalize();
    // Car models face local -Z. This yaw aligns them with the road tangent.
    const yaw = Math.atan2(-tangent.x, -tangent.z);
    return { position, tangent, right, yaw };
  }

  point(s: number, lateral: number, y = 0): THREE.Vector3 {
    const frame = this.frame(s);
    const point = frame.position.addScaledVector(frame.right, lateral);
    point.y += y;
    return point;
  }

  relativePoint(distance: number, lateral: number, z: number, y = 0): THREE.Vector3 {
    return this.point(distance - z, lateral, y);
  }
}

// ---------- plain-colour sky and lighting ----------
export class SkyController {
  readonly sunDir = new THREE.Vector3(0, 1, 0);
  private background = new THREE.Color(0x8eb9d9);
  private horizon = new THREE.Color(0xd5e0e5);
  private zenith = new THREE.Color(0x8eb9d9);

  constructor(private scene: THREE.Scene) {
    this.scene.background = this.background;
  }

  setSun(elevationDeg: number, azimuthDeg: number) {
    const phi = THREE.MathUtils.degToRad(90 - elevationDeg);
    const theta = THREE.MathUtils.degToRad(azimuthDeg);
    this.sunDir.setFromSphericalCoords(1, phi, theta);

    const day = clamp((elevationDeg + 4) / 38, 0, 1);
    const dusk = clamp(1 - Math.abs(elevationDeg - 8) / 18, 0, 1);
    this.background.copy(new THREE.Color(0x111b2d)).lerp(new THREE.Color(0x8eb9d9), day);
    this.background.lerp(new THREE.Color(0xd18a68), dusk * 0.42);
    this.horizon.copy(new THREE.Color(0x26344a)).lerp(new THREE.Color(0xd5e0e5), day);
    this.horizon.lerp(new THREE.Color(0xe2a06f), dusk * 0.5);
    this.zenith.copy(new THREE.Color(0x111b2d)).lerp(new THREE.Color(0x8eb9d9), day);
    this.scene.background = this.background;
  }

  updateEnvironment() {
    // There are deliberately no image textures or environment-map bakes yet.
    this.scene.background = this.background;
  }

  horizonColor(): THREE.Color {
    return this.horizon.clone();
  }

  zenithColor(): THREE.Color {
    return this.zenith.clone();
  }

  setTime(_time: number) {}

  dispose() {}
}

// ---------- ribbon geometry helpers ----------
function ribbonGeometry(segments: number): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(new Float32Array((segments + 1) * 2 * 3), 3));
  const indices: number[] = [];
  for (let i = 0; i < segments; i++) {
    const a = i * 2;
    indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  geometry.setIndex(indices);
  return geometry;
}

function updateRibbon(
  geometry: THREE.BufferGeometry,
  path: RoadPath,
  start: number,
  end: number,
  segments: number,
  lateral: number,
  halfWidth: number,
  y: number,
) {
  const attribute = geometry.getAttribute("position") as THREE.BufferAttribute;
  for (let i = 0; i <= segments; i++) {
    const s = THREE.MathUtils.lerp(start, end, i / segments);
    const left = path.point(s, lateral - halfWidth, y);
    const right = path.point(s, lateral + halfWidth, y);
    attribute.setXYZ(i * 2, left.x, left.y, left.z);
    attribute.setXYZ(i * 2 + 1, right.x, right.y, right.z);
  }
  attribute.needsUpdate = true;
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
}

function updateDashedRibbon(
  geometry: THREE.BufferGeometry,
  path: RoadPath,
  start: number,
  end: number,
  lateral: number,
) {
  const positions: number[] = [];
  const indices: number[] = [];
  for (let s = start; s < end; s += 12) {
    const dashEnd = Math.min(s + 5, end);
    const a = path.point(s, lateral - 0.055, 0.035);
    const b = path.point(s, lateral + 0.055, 0.035);
    const c = path.point(dashEnd, lateral - 0.055, 0.035);
    const d = path.point(dashEnd, lateral + 0.055, 0.035);
    const base = positions.length / 3;
    positions.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z, d.x, d.y, d.z);
    indices.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
  }
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
}

function disposeGroup(group: THREE.Group) {
  group.traverse((object) => {
    if (object instanceof THREE.Mesh) object.geometry.dispose();
    if (object instanceof THREE.InstancedMesh) object.dispose();
  });
}

// ---------- curved asphalt, shoulders and lane markings ----------
export class CurvedRoad {
  readonly group = new THREE.Group();
  private surface: THREE.Mesh;
  private shoulders: THREE.Mesh[] = [];
  private edgeLines: THREE.Mesh[] = [];
  private laneLines: THREE.Mesh[] = [];

  constructor(private path: RoadPath) {
    const asphalt = new THREE.MeshStandardMaterial({ color: 0x42484c, roughness: 0.96, metalness: 0 });
    const shoulder = new THREE.MeshStandardMaterial({ color: 0x625f54, roughness: 1, metalness: 0 });
    const line = new THREE.MeshStandardMaterial({ color: 0xd9d9c9, roughness: 0.8, metalness: 0 });

    this.surface = new THREE.Mesh(ribbonGeometry(120), asphalt);
    this.surface.receiveShadow = true;
    this.surface.frustumCulled = false;
    this.group.add(this.surface);

    for (let i = 0; i < 2; i++) {
      const mesh = new THREE.Mesh(ribbonGeometry(120), shoulder);
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      this.shoulders.push(mesh);
      this.group.add(mesh);
    }
    for (let i = 0; i < 2; i++) {
      const mesh = new THREE.Mesh(ribbonGeometry(120), line);
      mesh.frustumCulled = false;
      this.edgeLines.push(mesh);
      this.group.add(mesh);
    }
    for (let i = 0; i < 3; i++) {
      const mesh = new THREE.Mesh(new THREE.BufferGeometry(), line);
      mesh.frustumCulled = false;
      this.laneLines.push(mesh);
      this.group.add(mesh);
    }
    this.update(0);
  }

  update(distance: number) {
    const start = distance - 100;
    const end = distance + 700;
    updateRibbon(this.surface.geometry, this.path, start, end, 120, 0, ROAD_HALF, 0.02);
    this.shoulders.forEach((mesh, index) => {
      const side = index === 0 ? -1 : 1;
      updateRibbon(mesh.geometry, this.path, start, end, 120, side * (ROAD_HALF + 0.8), 0.8, -0.015);
    });
    this.edgeLines.forEach((mesh, index) => {
      updateRibbon(mesh.geometry, this.path, start, end, 120, index === 0 ? -7.2 : 7.2, 0.065, 0.04);
    });
    this.laneLines.forEach((mesh, index) => {
      updateDashedRibbon(mesh.geometry, this.path, start, end, [-3.6, 0, 3.6][index]);
    });
  }

  dispose() {
    disposeGroup(this.group);
  }
}

// ---------- valley-side guardrail ----------
const RAIL_LATERAL = ROAD_HALF + 0.72;

export class Guardrail {
  readonly group = new THREE.Group();
  private rail: THREE.InstancedMesh;
  private posts: THREE.InstancedMesh;
  private dummy = new THREE.Object3D();
  private readonly maxRails = 180;
  private readonly maxPosts = 100;

  constructor(private path: RoadPath) {
    const metal = new THREE.MeshStandardMaterial({ color: 0xaeb5b8, roughness: 0.38, metalness: 0.72 });
    const postMetal = new THREE.MeshStandardMaterial({ color: 0x858d91, roughness: 0.5, metalness: 0.65 });
    this.rail = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), metal, this.maxRails);
    this.posts = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), postMetal, this.maxPosts);
    this.rail.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.posts.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.rail.castShadow = true;
    this.posts.castShadow = true;
    this.rail.frustumCulled = false;
    this.posts.frustumCulled = false;
    this.group.add(this.rail, this.posts);
    this.update(0);
  }

  update(distance: number) {
    const start = distance - 80;
    const end = distance + 600;
    const step = 4;
    const count = Math.min(this.maxRails, Math.ceil((end - start) / step));
    for (let i = 0; i < count; i++) {
      const s0 = start + i * step;
      const s1 = Math.min(s0 + step, end);
      const a = this.path.point(s0, RAIL_LATERAL, 0.72);
      const b = this.path.point(s1, RAIL_LATERAL, 0.72);
      const midpoint = a.clone().add(b).multiplyScalar(0.5);
      this.dummy.position.copy(midpoint);
      this.dummy.rotation.set(0, this.path.frame((s0 + s1) * 0.5).yaw, 0);
      this.dummy.scale.set(0.09, 0.22, Math.max(0.1, a.distanceTo(b) + 0.08));
      this.dummy.updateMatrix();
      this.rail.setMatrixAt(i, this.dummy.matrix);
    }
    this.rail.count = count;
    this.rail.instanceMatrix.needsUpdate = true;

    let postCount = 0;
    for (let i = 0; i < count && postCount < this.maxPosts; i += 2) {
      const s = start + i * step;
      const point = this.path.point(s, RAIL_LATERAL, 0.4);
      this.dummy.position.copy(point);
      this.dummy.rotation.set(0, this.path.frame(s).yaw, 0);
      this.dummy.scale.set(0.13, 0.8, 0.13);
      this.dummy.updateMatrix();
      this.posts.setMatrixAt(postCount++, this.dummy.matrix);
    }
    this.posts.count = postCount;
    this.posts.instanceMatrix.needsUpdate = true;
  }

  dispose() {
    disposeGroup(this.group);
  }
}

// ---------- jagged rock wall on the uphill side ----------
export class RockWall {
  readonly group = new THREE.Group();
  private mesh: THREE.Mesh;
  private readonly segments = 240;
  private readonly rows = 6;

  constructor(private path: RoadPath) {
    const positions = new Float32Array((this.segments + 1) * (this.rows + 1) * 3);
    const indices: number[] = [];
    for (let i = 0; i < this.segments; i++) {
      for (let row = 0; row < this.rows; row++) {
        const a = i * (this.rows + 1) + row;
        const b = (i + 1) * (this.rows + 1) + row;
        indices.push(a, b, a + 1, b, b + 1, a + 1);
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geometry.setIndex(indices);
    const material = new THREE.MeshStandardMaterial({ color: 0x686d70, roughness: 1, metalness: 0, flatShading: true, side: THREE.DoubleSide });
    this.mesh = new THREE.Mesh(geometry, material);
    this.mesh.castShadow = false;
    this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    this.group.add(this.mesh);
    this.update(0);
  }

  update(distance: number) {
    const start = distance - 100;
    const end = distance + 700;
    const attribute = this.mesh.geometry.getAttribute("position") as THREE.BufferAttribute;
    for (let i = 0; i <= this.segments; i++) {
      const s = THREE.MathUtils.lerp(start, end, i / this.segments);
      const height = Math.max(1.8, 3.2 + Math.sin(s * 0.11) * 1.25 + Math.sin(s * 0.37) * 0.65);
      for (let row = 0; row <= this.rows; row++) {
        const t = row / this.rows;
        const lateral = -(ROAD_HALF + 1.6) - t * 0.18 + Math.sin(s * 0.23 + row) * 0.2 + Math.sin(s * 0.71 + row * 1.7) * 0.08;
        const point = this.path.point(s, lateral, t * height);
        attribute.setXYZ(i * (this.rows + 1) + row, point.x, point.y, point.z);
      }
    }
    attribute.needsUpdate = true;
    this.mesh.geometry.computeVertexNormals();
    this.mesh.geometry.computeBoundingSphere();
  }

  dispose() {
    disposeGroup(this.group);
  }
}

// ---------- terrain: a descending valley and an uphill slope ----------
function terrainHeight(lateral: number, s: number): number {
  const distanceFromRoad = Math.max(0, Math.abs(lateral) - (ROAD_HALF + 1.1));
  if (lateral > 0) {
    const ripple = Math.sin(s * 0.025 + lateral * 0.05) * Math.min(3, distanceFromRoad * 0.03);
    const riverCut = Math.max(0, 1 - Math.abs(lateral - (ROAD_HALF + 48)) / 12) * 1.4;
    if (distanceFromRoad < 12) return -0.25 - distanceFromRoad * 0.22 + ripple * 0.25 - riverCut;
    const middleDrop = Math.min(Math.max(distanceFromRoad - 12, 0), 33) * 0.24;
    const lowerDrop = Math.max(0, distanceFromRoad - 45) * 0.12;
    return -0.25 - 12 * 0.22 - middleDrop - lowerDrop + ripple - riverCut;
  }
  return 0.15 + distanceFromRoad * 0.12 + Math.sin(s * 0.03 + lateral * 0.04) * Math.min(2, distanceFromRoad * 0.025);
}

function terrainGeometry(longitudinalSegments: number, lateralSegments: number): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry();
  const count = (longitudinalSegments + 1) * (lateralSegments + 1);
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(new Float32Array(count * 3), 3));
  const indices: number[] = [];
  for (let i = 0; i < longitudinalSegments; i++) {
    for (let j = 0; j < lateralSegments; j++) {
      const a = i * (lateralSegments + 1) + j;
      const b = (i + 1) * (lateralSegments + 1) + j;
      indices.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  geometry.setIndex(indices);
  return geometry;
}

function updateTerrain(
  geometry: THREE.BufferGeometry,
  path: RoadPath,
  start: number,
  end: number,
  side: number,
  longitudinalSegments: number,
  lateralSegments: number,
  lateralStart = ROAD_HALF + 1.1,
  lateralSpan = 150,
) {
  const attribute = geometry.getAttribute("position") as THREE.BufferAttribute;
  for (let i = 0; i <= longitudinalSegments; i++) {
    const s = THREE.MathUtils.lerp(start, end, i / longitudinalSegments);
    for (let j = 0; j <= lateralSegments; j++) {
      const t = j / lateralSegments;
      const lateral = side * (lateralStart + t * lateralSpan);
      const point = path.point(s, lateral, terrainHeight(lateral, s));
      attribute.setXYZ(i * (lateralSegments + 1) + j, point.x, point.y, point.z);
    }
  }
  attribute.needsUpdate = true;
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
}

export class Valley {
  readonly group = new THREE.Group();
  private valleyMesh: THREE.Mesh;
  private cliffMesh: THREE.Mesh;
  private slopeMesh: THREE.Mesh;
  private river: THREE.Mesh;
  private ground: THREE.Mesh;
  private readonly longitudinalSegments = 100;
  private readonly lateralSegments = 8;

  constructor(private path: RoadPath) {
    const valleyMaterial = new THREE.MeshStandardMaterial({ color: 0x3f5b3d, roughness: 1, metalness: 0, flatShading: true, side: THREE.DoubleSide });
    const cliffMaterial = new THREE.MeshStandardMaterial({ color: 0x6b6d68, roughness: 1, metalness: 0, flatShading: true, side: THREE.DoubleSide });
    const slopeMaterial = new THREE.MeshStandardMaterial({ color: 0x596b48, roughness: 1, metalness: 0, flatShading: true, side: THREE.DoubleSide });
    this.valleyMesh = new THREE.Mesh(terrainGeometry(this.longitudinalSegments, this.lateralSegments), valleyMaterial);
    this.cliffMesh = new THREE.Mesh(terrainGeometry(this.longitudinalSegments, this.lateralSegments), cliffMaterial);
    this.slopeMesh = new THREE.Mesh(terrainGeometry(this.longitudinalSegments, this.lateralSegments), slopeMaterial);
    for (const mesh of [this.valleyMesh, this.cliffMesh, this.slopeMesh]) {
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      this.group.add(mesh);
    }
    this.river = new THREE.Mesh(ribbonGeometry(120), new THREE.MeshStandardMaterial({ color: 0x527f8a, roughness: 0.38, metalness: 0.08, side: THREE.DoubleSide }));
    this.river.frustumCulled = false;
    this.group.add(this.river);
    const groundGeometry = new THREE.PlaneGeometry(6000, 6000);
    groundGeometry.rotateX(-Math.PI / 2);
    this.ground = new THREE.Mesh(groundGeometry, new THREE.MeshStandardMaterial({ color: 0x2f4538, roughness: 1, metalness: 0 }));
    this.ground.position.y = -34;
    this.ground.frustumCulled = false;
    this.group.add(this.ground);
    this.update(0);
  }

  update(distance: number) {
    const start = distance - 100;
    const end = distance + 700;
    updateTerrain(this.valleyMesh.geometry, this.path, start, end, 1, this.longitudinalSegments, this.lateralSegments, ROAD_HALF + 13.1, 136.8);
    updateTerrain(this.cliffMesh.geometry, this.path, start, end, 1, this.longitudinalSegments, this.lateralSegments, ROAD_HALF + 1.1, 12);
    updateTerrain(this.slopeMesh.geometry, this.path, start, end, -1, this.longitudinalSegments, this.lateralSegments);
    this.updateRiver(start, end);
    this.ground.position.z = -distance;
  }

  private updateRiver(start: number, end: number) {
    const attribute = this.river.geometry.getAttribute("position") as THREE.BufferAttribute;
    const lateral = ROAD_HALF + 48;
    for (let i = 0; i <= 120; i++) {
      const s = THREE.MathUtils.lerp(start, end, i / 120);
      const leftLateral = lateral - 4;
      const rightLateral = lateral + 4;
      const left = this.path.point(s, leftLateral, terrainHeight(leftLateral, s) + 0.12);
      const right = this.path.point(s, rightLateral, terrainHeight(rightLateral, s) + 0.12);
      attribute.setXYZ(i * 2, left.x, left.y, left.z);
      attribute.setXYZ(i * 2 + 1, right.x, right.y, right.z);
    }
    attribute.needsUpdate = true;
    this.river.geometry.computeVertexNormals();
    this.river.geometry.computeBoundingSphere();
  }

  dispose() {
    disposeGroup(this.group);
  }
}

// ---------- pine forests ----------
function pineCrownGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const tiers: [number, number, number][] = [
    [1.55, 2.4, 2.0],
    [1.2, 2.1, 3.2],
    [0.82, 1.8, 4.3],
  ];
  for (const [radius, height, y] of tiers) {
    const cone = new THREE.ConeGeometry(radius, height, 10, 1);
    const positions = cone.getAttribute("position") as THREE.BufferAttribute;
    for (let i = 0; i < positions.count; i++) {
      const x = positions.getX(i);
      const yPosition = positions.getY(i);
      const z = positions.getZ(i);
      const angle = Math.atan2(z, x);
      const irregularity = 1 + Math.sin(angle * 3 + yPosition * 1.7 + radius * 4) * 0.12;
      positions.setXYZ(i, x * irregularity, yPosition, z * irregularity);
    }
    positions.needsUpdate = true;
    cone.computeVertexNormals();
    cone.translate(0, y, 0);
    parts.push(cone.index ? cone.toNonIndexed() : cone);
  }
  const merged = mergeGeometries(parts, false)!;
  parts.forEach((part) => part.dispose());
  return merged;
}

interface TreeData {
  s: number;
  lateral: number;
  scale: number;
  heightScale: number;
  rotation: number;
}

const MAX_TREES = 120;

export class Scenery {
  readonly group = new THREE.Group();
  private trunks: THREE.InstancedMesh;
  private crowns: THREE.InstancedMesh;
  private trees: TreeData[] = [];
  private dummy = new THREE.Object3D();

  constructor(private path: RoadPath) {
    const trunkGeometry = new THREE.CylinderGeometry(0.12, 0.22, 1.9, 7);
    trunkGeometry.translate(0, 0.95, 0);
    const trunkMaterial = new THREE.MeshStandardMaterial({ color: 0x5a4030, roughness: 1, metalness: 0, flatShading: true });
    const crownMaterial = new THREE.MeshStandardMaterial({ color: 0x315b3b, roughness: 1, metalness: 0, flatShading: true });
    this.trunks = new THREE.InstancedMesh(trunkGeometry, trunkMaterial, MAX_TREES);
    this.crowns = new THREE.InstancedMesh(pineCrownGeometry(), crownMaterial, MAX_TREES);
    for (const mesh of [this.trunks, this.crowns]) {
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      this.group.add(mesh);
    }
    this.reset(0);
  }

  private randomizeTree(tree: TreeData, s: number) {
    tree.s = s;
    const left = Math.random() < 0.58;
    tree.lateral = left ? -rand(ROAD_HALF + 5, ROAD_HALF + 85) : rand(ROAD_HALF + 8, ROAD_HALF + 120);
    tree.scale = rand(0.75, 1.45);
    tree.heightScale = rand(0.85, 1.25);
    tree.rotation = rand(0, Math.PI * 2);
  }

  reset(distance: number) {
    this.trees = [];
    for (let i = 0; i < MAX_TREES; i++) {
      const tree: TreeData = { s: 0, lateral: 0, scale: 1, heightScale: 1, rotation: 0 };
      this.randomizeTree(tree, distance - 70 + (i / MAX_TREES) * 760 + rand(-8, 8));
      this.trees.push(tree);
    }
    this.rebuild();
  }

  update(distance: number) {
    let changed = false;
    let furthest = distance + 690;
    for (const tree of this.trees) furthest = Math.max(furthest, tree.s);
    for (const tree of this.trees) {
      if (tree.s < distance - 80) {
        furthest += rand(7, 18);
        this.randomizeTree(tree, furthest);
        changed = true;
      }
    }
    if (changed) this.rebuild();
  }

  private rebuild() {
    this.trees.forEach((tree, index) => {
      const point = this.path.point(tree.s, tree.lateral, terrainHeight(tree.lateral, tree.s));
      this.dummy.position.copy(point);
      this.dummy.rotation.set(0, tree.rotation, 0);
      this.dummy.scale.set(tree.scale, tree.scale * tree.heightScale, tree.scale);
      this.dummy.updateMatrix();
      this.trunks.setMatrixAt(index, this.dummy.matrix);
      this.crowns.setMatrixAt(index, this.dummy.matrix);
    });
    this.trunks.instanceMatrix.needsUpdate = true;
    this.crowns.instanceMatrix.needsUpdate = true;
  }

  setLampsLit(_intensity: number) {}

  dispose() {
    disposeGroup(this.group);
  }
}

// Copied from Parc Fermé (client/src/race/trackside/horizon.ts, commit 9cfa374). Only the television tower and the city.
import * as THREE from 'three';
import { FlatBuilder, hash2, type V3 } from '../build.ts';
import type { Look } from './look.ts';

const SUN = new THREE.Vector3(-0.55, 0.75, 0.4).normalize();
const TURN = Math.PI * 2;
/** Feet of the city lie this far under the ground, and are hidden in the haze (m). */
const FOOT = -60;

/** `bearing` in degrees from north, clockwise. North is -z. */
const towards = (bearing: number, distance: number): [x: number, z: number] => {
  const a = (bearing / 360) * TURN;
  return [Math.sin(a) * distance, -Math.cos(a) * distance];
};

export function buildHorizon({ palette, horizon }: Look): THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial> {
  const faces = new FlatBuilder();
  tvTower(faces, towards(horizon.tvTower, 2300));
  city(faces, horizon.city);
  const geometry = faces.build();
  bake(geometry, new THREE.Color(palette.sky), SUN);
  // Lit and hazed already: it has to end up in exactly the colour of the sky.
  const material = new THREE.MeshBasicMaterial({
    vertexColors: true,
    fog: false,
    toneMapped: false,
    transparent: true,
    side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'Horizon';
  // Before anything else that is see-through, such as the clouds when it rains.
  mesh.renderOrder = -4;
  mesh.frustumCulled = false;
  return mesh;
}

/** Works out the light on every face, and lets it fade into the sky towards the ground. */
function bake(geometry: THREE.BufferGeometry, sky: THREE.Color, sun: THREE.Vector3): void {
  const { position, normal, color } = geometry.attributes as Record<string, THREE.BufferAttribute>;
  const c = new THREE.Color();
  const n = new THREE.Vector3();
  for (let i = 0; i < position!.count; i++) {
    n.fromBufferAttribute(normal!, i);
    if (n.y < 0) n.negate();
    c.fromBufferAttribute(color!, i).multiplyScalar(0.72 + 0.42 * Math.max(0, n.dot(sun)));
    const angle = position!.getY(i) / Math.hypot(position!.getX(i), position!.getZ(i));
    c.lerp(sky, THREE.MathUtils.lerp(0.95, 0.3, THREE.MathUtils.smoothstep(angle, 0, 0.1)));
    color!.setXYZ(i, c.r, c.g, c.b);
  }
}

/** As high as it looks from 4.8 km away: a thin concrete shaft, a steel ball, and a red and white mast. */
function tvTower(faces: FlatBuilder, [cx, cz]: [number, number]): void {
  const H = (368 * 2300) / 4800;
  const N = 8;
  const profile = [[0.044, -0.3, '#a9adad'], [0.02, 0.2, '#a9adad'], [0.013, 0.54, '#b4b8b8'], [0.045, 0.565, '#8d979d'], [0.045, 0.6, '#aab4b9'], [0.012, 0.63, '#8d979d'], [0.009, 0.7, '#c95a4c'], [0.007, 0.8, '#e6e6e2'], [0.005, 0.9, '#c95a4c'], [0.002, 1, '#e6e6e2']] as const;
  const at = (k: number, r: number, y: number): V3 => [cx + Math.cos((k / N) * TURN) * r * H, y * H, cz + Math.sin((k / N) * TURN) * r * H];
  profile.slice(1).forEach(([r1, y1, colour], i) => {
    const [r0, y0] = profile[i]!;
    for (let k = 0; k < N; k++) faces.quad(at(k + 1, r0, y0), at(k, r0, y0), at(k, r1, y1), at(k + 1, r1, y1), colour);
  });
}

function city(
  faces: FlatBuilder,
  { bearing, spread, towers, height }: { bearing: number; spread: number; towers: number; height: number },
): void {
  const paints = ['#8f9aa6', '#a7afb6', '#7f8c99', '#b3b1aa', '#6f8296', '#9a948c'];
  for (let i = 0; i < towers; i++) {
    // Most of them, and the highest, near the middle.
    const off = (hash2(i, 1) + hash2(i, 2) - 1) * spread;
    const [x, z] = towards(bearing + off, 2300 + hash2(i, 3) * 500);
    const tall = height * (0.3 + 0.7 * hash2(i, 4)) * (1 - 0.6 * Math.abs(off / spread));
    const [w, d] = [28 + hash2(i, 5) * 34, 28 + hash2(i, 6) * 34];
    const colour = paints[i % paints.length]!;
    const block = (from: number, to: number, share: number) =>
      faces.box([x, from, z], hash2(i, 7) * 3, [w * share, to - from, d * share], colour, '#c4c8ca');
    block(FOOT, tall * 0.8, 1);
    if (hash2(i, 8) > 0.4) block(tall * 0.8, tall, 0.7);
    if (hash2(i, 9) > 0.8) block(tall, tall * 1.18, 0.08);
  }
}

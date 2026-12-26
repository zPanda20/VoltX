/**
 * Stand-ins, so the skeleton has something to run. None of this is game content:
 * - the page races on Monaco; only the rules' tests still use the loop, because it is flat and short.
 *   It goes when the Tracks lane delivers a test track (docs/requests/core.md);
 * - the boxes go when the Cars lane delivers a model;
 * - the field goes when data/ has teams and drivers.
 */
import { dmath, type RaceSetup, type TrackDef } from 'race-manager-3d-engine';
import { liveryLayout, type CarSpec } from 'race-manager-3d-engine/render';
import * as THREE from 'three';

export const GRID = 24;
/** One pair of colors per two-car team. */
export const COLORS: [string, string][] = [
  ['#d8232a', '#f4f4f1'], ['#2f6fb0', '#f2b705'], ['#0f7b6c', '#e8f0ee'], ['#f28c28', '#1f2328'],
  ['#6a2c91', '#d6c9e0'], ['#f2d21f', '#1f2328'], ['#66707f', '#35d0ba'], ['#f4f4f1', '#d8232a'],
  ['#e56aa0', '#26304a'], ['#7fb93c', '#f4f4f1'], ['#4cc3ea', '#26304a'], ['#8d9299', '#f28c28'],
];

/** A rounded rectangle, starting in the middle of a long side. dmath gives the same points in every browser. */
function loop(halfLength: number, halfWidth: number, radius: number): [number, number][] {
  const points: [number, number][] = [];
  const line = (x0: number, z0: number, x1: number, z1: number) => {
    const n = Math.round(dmath.hypot(x1 - x0, z1 - z0) / 8);
    for (let i = 0; i < n; i++) points.push([x0 + ((x1 - x0) * i) / n, z0 + ((z1 - z0) * i) / n]);
  };
  const arc = (cx: number, cz: number, from: number) => {
    const n = Math.round((radius * Math.PI) / 2 / 8);
    for (let i = 0; i < n; i++) {
      const a = from + ((Math.PI / 2) * i) / n;
      points.push([cx + radius * dmath.cos(a), cz + radius * dmath.sin(a)]);
    }
  };
  const [L, W, r] = [halfLength, halfWidth, radius];
  line(0, -W, L - r, -W);
  arc(L - r, -W + r, -Math.PI / 2);
  line(L, -W + r, L, W - r);
  arc(L - r, W - r, 0);
  line(L - r, W, -L + r, W);
  arc(-L + r, W - r, Math.PI / 2);
  line(-L, W - r, -L, -W + r);
  arc(-L + r, -W + r, Math.PI);
  line(-L + r, -W, 0, -W);
  return points;
}

export const standInTrack: TrackDef = {
  id: 'stand-in',
  name: 'Stand-in loop',
  paths: { main: { closed: true, width: 12, points: loop(330, 120, 35) } },
  surfaces: {},
  elevation: { plane: { h0: 0, dhdx: 0, dhdz: 0 }, bumps: [] },
  grid: { path: 'main', frontRowGap: 6, rowSpacing: 9, perRow: 2, lateralSpacing: 4.5, stagger: 4, poleSide: 'right', slots: GRID },
};

/** Cars 1 to 24 in teams of two, of about the same ability. */
export const standInSetup = (seed: number, laps: number): RaceSetup => ({
  seed,
  laps,
  entries: Array.from({ length: GRID }, (_, i) => ({
    driver: {
      id: `car-${i + 1}`,
      team: `team-${(i >> 1) + 1}`,
      name: `Car ${i + 1}`,
      code: `C${String(i + 1).padStart(2, '0')}`,
      number: i + 1,
      ratings: { pace: 85 - (i % 8), racecraft: 75, aggression: 60 + (i % 4) * 8, consistency: 80 - (i % 3) * 5, starts: 75 },
    },
    calls: {},
  })),
});

export const BOX_CAR: CarSpec = {
  livery: { Paint: 1, Paint2: 2 },
  layout: liveryLayout({ length: 4.8, width: 1.75, height: 1.1 }),
  plates: [{ name: 'top', center: [0, 0.601, 1.1], normal: [0, 1, 0], up: [0, 0, -1], width: 0.7 }],
};

/** Plain boxes on wheels, with the node names the engine expects. */
export function buildBoxCar(): THREE.Group {
  const material = (name: string, color: string) =>
    Object.assign(new THREE.MeshStandardMaterial({ color, roughness: 0.6, flatShading: true }), { name });
  const paint = material('Paint', '#cccccc');
  const paint2 = material('Paint2', '#666666');
  const trim = material('Trim', '#1b1d21');
  const tire = material('Tire', '#17181a');

  const scene = new THREE.Group();
  const car = new THREE.Group();
  car.name = 'BoxCar';
  scene.add(car);
  const body = new THREE.Group();
  body.name = 'Body';
  car.add(body);
  const box = (m: THREE.Material, w: number, h: number, l: number, y: number, z: number) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, l), m);
    // The livery is projected in body space, so bake each part's place in.
    mesh.geometry.translate(0, y, z);
    body.add(mesh);
  };
  box(paint, 1, 0.45, 4.8, 0.375, 0);
  box(trim, 0.6, 0.3, 0.9, 0.75, 0);
  box(paint2, 1.75, 0.1, 0.5, 1.05, -2.15);
  box(paint2, 0.1, 0.4, 0.4, 0.8, -2.15);

  for (const [name, x, z] of [['FL', 0.72, 1.55], ['FR', -0.72, 1.55], ['RL', 0.72, -1.55], ['RR', -0.72, -1.55]] as const) {
    const wheel = new THREE.Group();
    wheel.name = `Wheel_${name}`;
    wheel.position.set(x, 0.33, z);
    wheel.add(new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.33, 0.3, 14).rotateZ(Math.PI / 2), tire));
    car.add(wheel);
  }
  return scene;
}

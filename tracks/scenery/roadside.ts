/**
 * What lies along the lap: the walls, the pavement behind them, kerbs, the chequered line and the start lights.
 * Adapted from Parc Fermé (client/src/race/scenery.ts and trackside/trackside.ts). One thing differs: VoltX has no
 * run-off yet, so the engine stops cars at the road's edge. The walls stand there, not 1.5 m out, and the kerbs lie
 * inside them.
 */
import { barriersOf, roadLift, type Barriers, type Track } from 'race-manager-3d-engine';
import * as THREE from 'three';
import { FlatBuilder, Site } from './build.ts';
import { startGantry } from './gantry.ts';

/** Metres. */
const WALL = { gap: 0.1, thick: 0.4, height: 0.95 };
/** The pavement reaches this far from the road's edge: the land starts about here. */
const PAVED = 3.2;
const KERB = { width: 0.9, length: 3 };
/** Stretches tighter than this radius on average, over this far either way, get kerbs (m). */
const KERB_RADIUS = 130;
const KERB_REACH = 16;
const KERBS = ['#c8262c', '#f4f3ee'];
const CONCRETE = ['#b9bdc0', '#a4a9ad'];
const PAVEMENT = '#8f8c86';
/** A wall is drawn up to this near another road (m). */
const WALL_CLEAR = 0.5;
/** The legs of the start lights keep this far from every road. */
const LEG_CLEAR = 0.25;
const ROAD = roadLift('main');

/** An edge of a strip: metres right of the centreline, and metres above the road. */
type Edge = [lateral: number, up: number];

/** Where a circuit's walls differ from Monaco's, which stand at the road's edge. */
export interface RoadsideStyle {
  /** Where the walls stand, in metres from the middle of the road: `barriersOf(track, …)`. Paved up to them. */
  barriers?: Barriers;
  /** The two colours of the walls in turn. */
  wall?: readonly string[];
  /** In corners the walls take the kerbs' colours, and the kerbs lie outside the road as far as there is room. */
  kerbsOut?: readonly string[];
  pavement?: string;
  /** Is something else standing in place of the wall here, such as tyres? */
  gap?: (s: number, side: -1 | 1) => boolean;
}

export function buildRoadside(track: Track, style: RoadsideStyle = {}): THREE.Mesh[] {
  const { main } = track.paths;
  const half = (s: number) => main.halfAt(main.wrap(s));
  const others = track.routes.filter((id) => id !== 'main').map((id) => track.paths[id]!);
  /** Does another road, such as the pit lane, run over this place, or near it? */
  const crossed = (s: number, lateral: number, near = 1) => {
    const [x, z] = main.pointAt(main.wrap(s), lateral);
    return others.some((road) => road.project(x, z).dist < road.width / 2 + near);
  };
  // Stops short of other parts of the lap, so the pavement never lies over one.
  const reach = barriersOf(track, () => PAVED);
  const kerb = (s: number) => {
    let turn = 0;
    for (let d = -KERB_REACH; d <= KERB_REACH; d += 2) turn += main.ks[main.indexAt(main.wrap(s + d))]!;
    if (Math.abs(turn) / (KERB_REACH + 1) < 1 / KERB_RADIUS) return null;
    return (style.kerbsOut ?? KERBS)[Math.floor(s / KERB.length) % 2]!;
  };
  const colours = style.wall ?? CONCRETE;
  const meshes = ([-1, 1] as const).flatMap((side) => {
    const at = style.barriers && (side > 0 ? style.barriers.right : style.barriers.left);
    const wall = (s: number) => (at ? at[main.indexAt(main.wrap(s))]! : half(s) + WALL.gap);
    const paved = (s: number) => (at ? wall(s) : Math.max(wall(s), (side > 0 ? reach.right : reach.left)[main.indexAt(main.wrap(s))]!));
    return [
      band(
        track,
        // In strips where the walls stand far out, or a wide one would cut through the kerb where the ground isn't flat.
        (s) => (at ? [0, 0.1, 0.3, 0.6, 1] : [0, 1]).map((t): Edge => [side * (half(s) + (paved(s) - half(s)) * t), ROAD - 0.02]),
        (s) => (crossed(s, side * (half(s) + 1)) ? null : (style.pavement ?? PAVEMENT)),
      ),
      band(
        track,
        (s) => {
          const from = style.kerbsOut ? half(s) : half(s) - KERB.width;
          return [
            [side * from, ROAD + 0.03],
            [side * (from + (style.kerbsOut ? Math.min(1.4, Math.max(0, wall(s) - half(s))) : KERB.width)), ROAD + 0.03],
          ];
        },
        (s) => (crossed(s, side * half(s)) ? null : kerb(s)),
      ),
      band(
        track,
        (s) => {
          const [front, back] = [side * wall(s), side * (wall(s) + WALL.thick)];
          return [
            [front, -0.5],
            [front, WALL.height],
            [back, WALL.height],
            [back, -0.5],
          ];
        },
        (s) =>
          crossed(s, side * wall(s), WALL_CLEAR) || style.gap?.(s, side)
            ? null
            : ((style.kerbsOut ? kerb(s) : null) ?? colours[Math.floor(s / KERB.length) % 2]!),
      ),
    ];
  });
  return [...meshes, chequers(track), startLights(track, style.barriers)];
}

/** Bands along the lap, side by side: `edges` gives the lines between them, always as many. `colour` null leaves a gap. */
function band(track: Track, edges: (s: number) => Edge[], colour: (s: number) => string | null): THREE.Mesh {
  const { main } = track.paths;
  const steps = Math.round(main.length / KERB.length);
  const faces = new FlatBuilder();
  for (let i = 0; i < steps; i++) {
    const [a, b] = [(i * main.length) / steps, ((i + 1) * main.length) / steps];
    const hex = colour(a);
    if (!hex) continue;
    const from = edges(a).map((edge) => onLap(track, a, edge));
    const to = edges(b).map((edge) => onLap(track, b, edge));
    for (let k = 0; k + 1 < from.length; k++) faces.quad(from[k]!, from[k + 1]!, to[k + 1]!, to[k]!, hex);
  }
  return meshOf(faces);
}

function onLap(track: Track, s: number, [lateral, up]: Edge): [number, number, number] {
  const { main } = track.paths;
  const at = main.wrap(s);
  const [x, z] = main.pointAt(at, lateral);
  return [x, track.heightOn('main', at, x, z) + up, z];
}

function chequers(track: Track): THREE.Mesh {
  const squares = Math.round(track.paths.main.halfAt(0) * 2);
  const faces = new FlatBuilder();
  for (let row = 0; row < 2; row++)
    for (let i = 0; i < squares; i++) {
      const left = i - squares / 2;
      const at = (s: number, d: number) => onLap(track, s, [d, ROAD + 0.04]);
      faces.quad(at(row, left), at(row, left + 1), at(row + 1, left + 1), at(row + 1, left), (i + row) % 2 ? '#17181a' : '#f4f3ee');
    }
  return meshOf(faces);
}

/**
 * Where the two legs of the start lights stand, in metres right of the lap's middle just ahead of the grid: behind the
 * walls, and further out where another road runs there. On the pit lane's side they stand beyond it.
 */
export function startLightLegs(track: Track, barriers?: Barriers): { s: number; left: number; right: number } {
  const { main } = track.paths;
  // Just ahead of the front row, which isn't always at the finish line (Bern's is 489 m before it).
  const s = main.wrap(main.length + 4.5 - track.def.grid.frontRowGap);
  const roads = track.routes.map((id) => track.paths[id]!);
  const onARoad = (lateral: number) => {
    const [x, z] = main.pointAt(s, lateral);
    return roads.some((road) => {
      const at = road.project(x, z);
      return at.dist < road.halfAt(at.s) + LEG_CLEAR;
    });
  };
  const out = (side: -1 | 1) => {
    const wall = barriers && (side > 0 ? barriers.right : barriers.left)[main.indexAt(s)]!;
    let reach = (wall ?? main.halfAt(s) + WALL.gap) + 0.2;
    while (onARoad(side * reach)) reach += 0.1;
    return side * reach;
  };
  return { s, left: out(-1), right: out(1) };
}

/** On a beam from leg to leg, with the lamps over the middle of the lap. */
function startLights(track: Track, barriers?: Barriers): THREE.Mesh {
  const { main } = track.paths;
  const { s, left, right } = startLightLegs(track, barriers);
  const { tx, tz } = main.sample(s);
  const [x, z] = main.pointAt(s, left);
  const faces = new FlatBuilder();
  const site = new Site({ x, z, dirX: -tz, dirZ: tx }, faces, (px, pz) => track.heightAt(px, pz));
  startGantry(site, right - left, track.heightOn('main', s, ...main.pointAt(s, 0)), -left);
  return meshOf(faces);
}

function meshOf(faces: FlatBuilder): THREE.Mesh {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide, shadowSide: THREE.BackSide });
  const mesh = new THREE.Mesh(faces.build(), material);
  mesh.name = 'Roadside';
  mesh.receiveShadow = true;
  return mesh;
}

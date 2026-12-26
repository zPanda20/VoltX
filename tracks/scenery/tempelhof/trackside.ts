// Copied from Parc Fermé (client/src/race/trackside/trackside.ts, commit 9cfa374): what Berlin uses of it.
/**
 * Everything around the lap that isn't built by name in paddock.ts: open stands, trucks, tents, parked cars, people,
 * flags, fences, boards and tyre walls. It all stands behind the walls, so no car ever gets to it.
 */
import { type Barriers, type Side, type Track, type TrackPath } from 'race-manager-3d-engine';
import type { Solid } from 'race-manager-3d-engine/director';
import * as THREE from 'three';
import { FlatBuilder, hash2, Site, type Frame, type V3 } from '../build.ts';
import type { Room } from '../room.ts';
import { createRng } from '../rng.ts';
import * as around from './around.ts';
import { BERLIN as look, type OwnPits } from './look.ts';
import * as stands from './stands.ts';
import { buildStreet, type Watched } from './street.ts';

/** Pieces that stand this near each other share a mesh (m). */
const BLOCK = 400;
/** Corners tighter than this have tyres in front of the outside wall (m). */
const TYRE_RADIUS = 110;
/** Tyres stand on ground no further above or below that in front of the wall than this (m). */
const TYRE_STEP = 1.5;
/** How far past the corner the tyres go on (m). */
const TYRES_AFTER = 24;
const TYRE_LENGTH = 6;
const TRUCKS = ['#f1f1ee', '#e3e5e7', '#c8262c', '#1f5fae', '#2d2f33', '#f2c230', '#f1f1ee'];

/** The colour of the tyre wall that stands in place of the plain wall at `s`, or null if there is none. */
export type TyreWalls = (s: number, side: Side) => string | null;

/** @param piece the plain wall is drawn in pieces about this long (m) */
export function tyreWalls(track: Track, room: Room, barriers: Barriers, piece: number): TyreWalls {
  const { main } = track.paths;
  const count = Math.round(main.length / piece);
  const long = main.length / count;
  const walls = ([-1, 1] as const).map((side) => {
    const limits = side > 0 ? barriers.right : barriers.left;
    /** Room for two rows. */
    const deep = (s: number) => {
      const at = main.wrap(s);
      return room.free(...main.pointAt(at, side * (limits[main.indexAt(at)]! + 1.3)), 0.2);
    };
    return Array.from({ length: count }, (_, i) => {
      const s = i * long;
      if (!deep(s) || !deep(s + long / 2) || !deep(s + long)) return false;
      for (let d = 0; d <= TYRES_AFTER; d += long)
        if (main.ks[main.indexAt(main.wrap(s - d))]! * -side > 1 / TYRE_RADIUS) return true;
      return false;
    });
  });
  return (s, side) => {
    const at = main.wrap(s);
    const tyres = walls[side > 0 ? 1 : 0]![Math.min(count - 1, Math.floor(at / long + 1e-6))];
    return tyres ? look.kerbs[Math.floor(at / TYRE_LENGTH) % 2]! : null;
  };
}

export function buildTrackside(track: Track, room: Room, barriers: Barriers, tyres: TyreWalls, own: OwnPits): { meshes: THREE.Mesh[]; solids: Solid[] } {
  const heightAt = (x: number, z: number) => track.heightAt(x, z);
  const { main } = track.paths;
  const turns = (track.def.data?.turns ?? []) as { s: number }[];
  const rng = createRng(4100);
  /** Where people sit or stand along the walls. */
  const watched: Watched[] = [];

  const blocks = new Map<string, { faces: FlatBuilder; people: V3[] }>();
  const blockAt = (x: number, z: number) => {
    const key = `${Math.floor(x / BLOCK)},${Math.floor(z / BLOCK)}`;
    let block = blocks.get(key);
    if (!block) blocks.set(key, (block = { faces: new FlatBuilder(), people: [] }));
    return block;
  };
  const siteOf = (frame: Frame) => {
    const { faces, people } = blockAt(frame.x, frame.z);
    return { site: new Site(frame, faces, heightAt), people };
  };
  const watch = (s: number, length: number, side: Side) =>
    watched.push({ from: main.wrap(s - length / 2 - 4), to: main.wrap(s - length / 2 - 4) + length + 8, side });

  for (const { frame, long, deep } of own.taken) room.takeRect(frame, long, deep);
  for (const { frame, long, rows } of own.stands) room.takeRect(frame, long, stands.bleacherDepth(rows));
  for (const { frame, long, rows, seats } of own.stands) {
    const { site, people } = siteOf(frame);
    stands.bleachers(site, long, rows, people, rng, seats);
    // The part of the lap it looks at: the nearest wall in front of its middle.
    const { s, lateral } = main.project(...site.at(long / 2, 0));
    watch(s, long, lateral > 0 ? 1 : -1);
  }
  for (const { frame, long } of own.trucks) if (fitted(frame, long, 14)) around.trucks(siteOf(frame).site, long, TRUCKS, rng);
  for (const { frame, long } of own.tents) if (fitted(frame, long, 13)) around.tents(siteOf(frame).site, long, 13);
  for (const { frame, long } of own.cars) if (fitted(frame, long, 5)) around.parked(siteOf(frame).site, long, rng);
  for (const line of own.crowds) standing(line);

  // People on the outside of the corners, the tightest first.
  const corners = turns.map(({ s }) => ({ s, k: tightest(main, s) })).sort((a, b) => Math.abs(b.k) - Math.abs(a.k));
  for (const { s, k } of corners) {
    const outside: Side = k > 0 ? -1 : 1;
    crowd(s - 25, s + 40, outside);
    watch(s + 8, 65, outside);
  }

  /** Takes the place, if it is free. */
  function fitted(frame: Frame, length: number, depth: number): boolean {
    if (!room.fits(frame, length, depth)) return false;
    room.takeRect(frame, length, depth);
    return true;
  }

  /** People standing behind the wall, packed at the front and thinning out behind. */
  function crowd(from: number, to: number, side: Side, gap = 2.4, deep = 7): void {
    const at = side > 0 ? barriers.right : barriers.left;
    for (let s = from; s < to; s += 1.1)
      for (let d = 0; d < deep; d++) {
        if (rng() < 0.45 + 0.5 * (d / deep)) continue;
        const along = main.wrap(s + (rng() - 0.5) * 0.6);
        const [x, z] = main.pointAt(along, side * (at[main.indexAt(along)]! + gap + d + (rng() - 0.5) * 0.5));
        if (room.free(x, z, 1)) blockAt(x, z).people.push([x, heightAt(x, z), z]);
      }
  }

  /** People along a line, in twos and threes. */
  function standing(line: readonly [number, number][]): void {
    line.slice(1).forEach(([x1, z1], i) => {
      const [x0, z0] = line[i]!;
      const long = Math.hypot(x1 - x0, z1 - z0);
      for (let u = 0; u < long; u += 0.9) {
        if (hash2(Math.floor(u / 7), i) < 0.35 || rng() < 0.35) continue;
        const off = (rng() - 0.5) * 7;
        const [x, z] = [x0 + ((x1 - x0) * u) / long - ((z1 - z0) / long) * off, z0 + ((z1 - z0) * u) / long + ((x1 - x0) / long) * off];
        if (room.free(x, z, 1)) blockAt(x, z).people.push([x, heightAt(x, z), z]);
      }
    });
  }

  const material = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.92,
    side: THREE.DoubleSide,
    // Or the roofs would throw stripes of shadow on themselves.
    shadowSide: THREE.BackSide,
  });
  const buildings = [...blocks.values()]
    .filter(({ faces }) => faces.positions.length > 0)
    .map(({ faces }) => {
      const mesh = new THREE.Mesh(faces.build(), material);
      mesh.name = 'Trackside';
      mesh.castShadow = mesh.receiveShadow = true;
      return mesh;
    });
  const solids = buildings.map(({ geometry }) => ({ positions: geometry.attributes.position!.array, index: null }));
  const crowds = [...blocks.values()].filter(({ people }) => people.length > 0).map(({ people }) => drawPeople(people));
  return { meshes: [...buildings, ...crowds, ...buildStreet(track, barriers, tyres, watched), ...drawTyres(track, barriers, tyres)], solids };
}

/** The most the road bends within 30 m of a place. */
function tightest(main: TrackPath, s: number): number {
  let k = 0;
  for (let d = -30; d <= 30; d += 3) {
    const here = main.ks[main.indexAt(main.wrap(s + d))]!;
    if (Math.abs(here) > Math.abs(k)) k = here;
  }
  return k;
}

const SHIRTS = ['#d33b32', '#2e5aa8', '#f2c230', '#f4f4f0', '#2d2f33', '#3c8d4a', '#e2772b', '#7a3fa0', '#1f7fb8'].map(
  (c) => new THREE.Color(c),
);

function drawPeople(people: readonly V3[]): THREE.InstancedMesh {
  const person = new THREE.BoxGeometry(0.5, 0.95, 0.4).translate(0, 0.47, 0).toNonIndexed();
  // Nobody sees the soles of their feet.
  for (const name of ['position', 'normal', 'uv']) {
    const a = person.getAttribute(name) as THREE.BufferAttribute;
    const kept = [...a.array].filter((_, i) => Math.floor(i / a.itemSize / 6) !== 3);
    person.setAttribute(name, new THREE.Float32BufferAttribute(kept, a.itemSize));
  }
  const mesh = new THREE.InstancedMesh(person, new THREE.MeshLambertMaterial(), people.length);
  const m = new THREE.Matrix4();
  people.forEach(([x, y, z], i) => {
    m.makeScale(1, 0.9 + hash2(i, 1) * 0.25, 1).setPosition(x, y, z);
    mesh.setMatrixAt(i, m);
    mesh.setColorAt(i, SHIRTS[Math.floor(hash2(i, 2) * SHIRTS.length)]!);
  });
  mesh.name = 'Crowd';
  mesh.computeBoundingSphere();
  return mesh;
}

/** Stacks two deep where tyreWalls() says so. The front of them is where the barrier's would be. */
function drawTyres(track: Track, barriers: Barriers, colourAt: TyreWalls): THREE.InstancedMesh[] {
  const { main } = track.paths;
  const WIDE = 0.8;
  const stack = (profile: [r: number, y: number][]) =>
    new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), 6);
  const rows = [
    stack([[0.4, 0], [0.33, 0.36], [0.41, 0.72], [0.35, 1.08], [0.12, 1.0]]),
    // The row behind is plainer: mostly its top shows.
    stack([[0.4, 0], [0.36, 1.08], [0.12, 1.0]]),
  ];
  const material = new THREE.MeshStandardMaterial({ flatShading: true, roughness: 0.92, side: THREE.DoubleSide });
  const groups = new Map<string, { row: number; stacks: { at: V3; colour: string }[] }>();
  for (const side of [-1, 1] as const) {
    const limits = side > 0 ? barriers.right : barriers.left;
    for (const row of [0, 1]) {
      let last: [number, number] | null = null;
      for (let s = row * 0.4; s < main.length; s += 0.1) {
        const colour = colourAt(s, side);
        if (!colour) continue;
        const lateral = side * (limits[main.indexAt(s)]! + WIDE / 2 + row * 0.7);
        const [x, z] = main.pointAt(s, lateral);
        const y = track.heightAt(x, z);
        // Not up the wall to another part of the lap.
        if (Math.abs(y - track.heightAt(...main.pointAt(s, side * (limits[main.indexAt(s)]! - 1)))) > TYRE_STEP) continue;
        // Side by side by real distance, whichever way the road bends.
        if (last && Math.hypot(x - last[0], z - last[1]) < WIDE) continue;
        last = [x, z];
        const key = `${Math.floor(x / BLOCK)},${Math.floor(z / BLOCK)},${row}`;
        const group = groups.get(key) ?? { row, stacks: [] };
        groups.set(key, group);
        group.stacks.push({ at: [x, y - 0.06, z], colour });
      }
    }
  }
  const m = new THREE.Matrix4();
  return [...groups.values()].map(({ row, stacks }) => {
    const mesh = new THREE.InstancedMesh(rows[row]!, material, stacks.length);
    stacks.forEach(({ at, colour }, i) => {
      mesh.setMatrixAt(i, m.makeTranslation(...at));
      mesh.setColorAt(i, new THREE.Color(colour).offsetHSL(0, 0, (hash2(i, 41) - 0.5) * 0.05));
    });
    mesh.name = 'TyreWalls';
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.computeBoundingSphere();
    return mesh;
  });
}

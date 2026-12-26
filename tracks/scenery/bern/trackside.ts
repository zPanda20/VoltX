// Copied from Parc Fermé (client/src/race/trackside/trackside.ts, commit 13e6e62): what Bern uses of it.
/**
 * Everything around the lap: the guests' hall by the Bear Pit, grandstands, open stands, footbridges, trucks and tents
 * behind the pits, flags, people and tyre walls. It all stands behind the walls, so no car ever gets to it.
 */
import { type Barriers, type Side, type Track, type TrackPath } from 'race-manager-3d-engine';
import type { Solid } from 'race-manager-3d-engine/director';
import * as THREE from 'three';
import { FlatBuilder, hash2, Site, type Frame, type V3 } from '../build.ts';
import type { Room } from '../room.ts';
import { createRng } from '../rng.ts';
import * as around from '../tempelhof/around.ts';
import { bleacherDepth, bleachers, screen } from '../tempelhof/stands.ts';
import type { Watched } from '../tempelhof/street.ts';
import { drawPeople, drawTyres, type TyreWalls } from '../tempelhof/trackside.ts';
import { BERN as look, type Extra } from './look.ts';
import { bridgeTent, CORNER_STAND, PODIUM, podium, VIP_HALL, vipHall } from './race.ts';
import { footbridge, grandstand, STAIRS, standDepth } from './stands.ts';

/** Pieces that stand this near each other share a mesh (m). */
const BLOCK = 400;
/** The garages of pitLane.ts, from the middle of the lane: how far their backs are, and their middle. */
const GARAGES = { back: 17, middle: 9 };
const TRUCKS = ['#f1f1ee', '#e3e5e7', '#c8262c', '#1f5fae', '#2d2f33', '#f2c230', '#f1f1ee'];

interface PitBoxes {
  from: number;
  spacing: number;
  side: number;
  count: number;
}

export function buildTrackside(track: Track, room: Room, barriers: Barriers, tyres: TyreWalls): { meshes: THREE.Mesh[]; solids: Solid[]; watched: readonly Watched[] } {
  const heightAt = (x: number, z: number) => track.heightAt(x, z);
  const { main } = track.paths;
  const lane = track.paths.pit!;
  const { turns, pitBoxes: boxes } = track.def.data as unknown as { turns: { s: number }[]; pitBoxes: PitBoxes };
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
  /** Which side of the lap the pit lane is on. */
  const pitSide = Math.sign(main.project(...lane.pointAt(boxes.from)).lateral) as Side;

  for (let i = 0; i < boxes.count; i++) {
    const s = boxes.from + i * boxes.spacing;
    const r = boxes.spacing / 2 + 1;
    const [x, z] = lane.pointAt(s, Math.sign(boxes.side) * (lane.halfAt(s) + GARAGES.middle));
    room.take(x, z, Math.max(r, GARAGES.back - GARAGES.middle + 1));
  }

  // What has one right place comes first, then what fits in around it.
  for (const extra of look.extras) if (typeof extra.at === 'number') hall(extra, extra.at);
  for (const s of look.bridges) bridge(s);
  paddock(lane, boxes);
  const stretches = look.extras.filter((extra) => typeof extra.at !== 'number');
  /** Stands with a place of their own go before those at the corners. */
  for (const extra of stretches) if (extra.what === 'bleachers') alongside(extra, extra.at as [number, number]);
  seats();
  for (const extra of stretches) if (extra.what !== 'bleachers') alongside(extra, extra.at as [number, number]);

  function hall({ side: name, size }: Extra, s: number): void {
    const side: Side = name === 'right' ? 1 : -1;
    const { frame, long, deep } = VIP_HALL;
    room.takeRect(frame, long, deep, 1);
    const { site, people } = siteOf(frame);
    vipHall(site, people, rng);
    room.takeRect(PODIUM.frame, PODIUM.long, PODIUM.deep);
    podium(siteOf(PODIUM.frame).site);
    room.takeRect(CORNER_STAND.frame, CORNER_STAND.long, bleacherDepth(CORNER_STAND.rows));
    const corner = siteOf(CORNER_STAND.frame);
    bleachers(corner.site, CORNER_STAND.long, CORNER_STAND.rows, corner.people, rng, look.colours[0]!);
    bridgeTent((at) => siteOf(at).site);
    watch(s, size, side);
  }

  /** Open stands, flags and crowds along a stretch of the lap. */
  function alongside({ what, side: name, gap, size }: Extra, [from, to]: [number, number]): void {
    const side: Side = name === 'right' ? 1 : -1;
    if (what === 'crowd') {
      watched.push({ from: main.wrap(from), to: main.wrap(from) + to - from, side });
      return crowd(from, to, side, gap, size);
    }
    const rows = 9;
    for (let s = from + size / 2, k = 0; s + size / 2 <= to + 1; s += size + 3, k++) {
      const frame = room.beside(s, side, size, what === 'flags' ? 1 : bleacherDepth(rows), gap, 8);
      if (!frame) continue;
      const { site, people } = siteOf(frame);
      if (what === 'flags') around.flags(site, size, look.colours);
      else {
        bleachers(site, size, rows, people, rng, look.colours[k % look.colours.length]!);
        watch(s, size, side);
      }
    }
  }

  function watch(s: number, length: number, side: Side): void {
    watched.push({ from: main.wrap(s - length / 2 - 4), to: main.wrap(s - length / 2 - 4) + length + 8, side });
  }

  /** From barrier to barrier at `s`, the left one first. `out` is how far behind their front it stands on each side. */
  function across(s: number, out: { left: number; right: number }): { site: Site; length: number; road: number } {
    const at = main.wrap(s);
    const i = main.indexAt(at);
    const [left, right] = [barriers.left[i]! + out.left, barriers.right[i]! + out.right];
    const { tx, tz } = main.sample(at);
    const [x, z] = main.pointAt(at, -left);
    let road = -Infinity;
    for (let lateral = -left; lateral <= right; lateral += 1) {
      // Over a bank beside the road, a little less room will do.
      const bank = Math.abs(lateral) > main.halfAt(at) ? 1.2 : 0;
      road = Math.max(road, track.heightAt(...main.pointAt(at, lateral)) - bank);
    }
    return { site: siteOf({ x, z, dirX: -tz, dirZ: tx }).site, length: left + right, road };
  }

  /** At `s`, or as near to it as there is room for the stairs on both sides. */
  function bridge(s: number): void {
    const out = { left: 2.4, right: 2.4 };
    for (let off = 0; off <= 200; off += 10)
      for (const way of off ? [1, -1] : [1]) {
        const { site, length, road } = across(s + way * off, out);
        const stairs = STAIRS;
        const end = (u: number): Frame => {
          const [x, z] = site.at(u, -1.8);
          return { ...site.frame, x, z };
        };
        const [near, far] = [end(-stairs), end(length - 0.8)];
        if (!room.fits(near, stairs + 0.8, 3.6, 0) || !room.fits(far, stairs + 0.8, 3.6, 0)) continue;
        room.takeRect(near, stairs, 3.6);
        room.takeRect(far, stairs, 3.6);
        return footbridge(site, length, road, look.colours[0]!);
      }
  }

  function paddock(pit: TrackPath, { from, spacing, side, count }: PitBoxes): void {
    const way = Math.sign(side);
    const LENGTH = 40;
    const end = from + (count - 1) * spacing;
    for (let s = from, k = 0; s + LENGTH / 2 < end; s += LENGTH + 3, k++) {
      const { tx, tz } = pit.sample(s + LENGTH / 2);
      for (const [depth, out] of [
        [14, GARAGES.back + 3],
        [13, GARAGES.back + 20],
      ] as const) {
        const [x, z] = pit.pointAt(s + LENGTH / 2, way * (pit.halfAt(s) + out));
        const [dirX, dirZ] = [tx * way, tz * way];
        const frame = { x: x - (dirX * LENGTH) / 2, z: z - (dirZ * LENGTH) / 2, dirX, dirZ };
        if (!room.fits(frame, LENGTH, depth)) continue;
        room.takeRect(frame, LENGTH, depth);
        const { site } = siteOf(frame);
        if (out === GARAGES.back + 3) around.trucks(site, LENGTH, TRUCKS, rng);
        else around.tents(site, LENGTH, depth);
      }
    }
  }

  function seats(): void {
    // Opposite the pits, along the start straight.
    for (const s of [-170, -105, -40, 25, 90]) {
      const rows = 15;
      const frame = room.beside(s, -pitSide as Side, 60, standDepth(rows), 3, 6);
      if (!frame) continue;
      const { site, people } = siteOf(frame);
      grandstand(site, 60, rows, people, rng, look.colours);
      watch(s, 60, -pitSide as Side);
    }
    // Then on the outside of the corners, the tightest first.
    const corners = turns
      .map(({ s }) => ({ s, k: tightest(main, s) }))
      .sort((a, b) => Math.abs(b.k) - Math.abs(a.k));
    const [all, big] = look.stands;
    let built = 0;
    for (const { s, k } of corners) {
      const outside: Side = k > 0 ? -1 : 1;
      // Screens stand on the inside, where the crowd can see them.
      if (built < all) {
        const roofed = built < big;
        const rows = roofed ? 13 : 9;
        const depth = roofed ? standDepth(rows) : bleacherDepth(rows);
        const length = roofed ? 48 : 36;
        const frame =
          room.beside(s + 10, outside, length, depth, 3) ?? room.beside(s + 45, outside, length, depth, 3);
        if (frame) {
          const { site, people } = siteOf(frame);
          if (roofed) grandstand(site, length, rows, people, rng, look.colours);
          else bleachers(site, length, rows, people, rng, look.colours[built % look.colours.length]!);
          watch(s + 28, length + 35, outside);
          const across = built % 2 === 0 ? room.beside(s, -outside as Side, 11, 2, 3, 20) : null;
          if (across) screen(siteOf(across).site, 11, 2);
          built++;
        }
      }
      // Where people can stand on the grass, and flags on the way out.
      crowd(s - 25, s + 40, outside);
      watch(s + 8, 65, outside);
      const row = built % 2 ? room.beside(s - 45, outside, 28, 1, 1.5) : null;
      if (row) around.flags(siteOf(row).site, 28, look.colours);
    }
  }

  /** People standing behind the barrier, packed at the front and thinning out behind. On a deep bank they sit in groups. */
  function crowd(from: number, to: number, side: Side, gap = 2.4, deep = 7): void {
    const at = side > 0 ? barriers.right : barriers.left;
    const bank = deep > 10;
    for (let s = from; s < to; s += bank ? 1.6 : 1.1)
      for (let d = 0; d < deep; d += bank ? 1.8 : 1) {
        if (rng() < 0.45 + 0.5 * (d / deep)) continue;
        if (bank && hash2(Math.floor(s / 6), Math.floor(d / 5)) < 0.45) continue;
        const along = main.wrap(s + (rng() - 0.5) * 0.6);
        const [x, z] = main.pointAt(along, side * (at[main.indexAt(along)]! + gap + d + (rng() - 0.5) * 0.5));
        if (room.free(x, z, 1)) blockAt(x, z).people.push([x, heightAt(x, z), z]);
      }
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
  return { meshes: [...buildings, ...crowds, ...drawTyres(track, barriers, tyres)], solids, watched };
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

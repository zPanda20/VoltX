// Copied from Parc Fermé (client/src/race/trackside/town.ts, commit 13e6e62). Bern's part.
/**
 * The town around Bern, from tracks/town/bern.json (made by Parc Fermé's tracks/source/town.py): terraces in the bend of
 * the river, villas on the hills around it, their streets and trees, and the landmarks of landmarks.ts.
 */
import type { Track } from 'race-manager-3d-engine';
import type { Solid } from 'race-manager-3d-engine/director';
import * as THREE from 'three';
import bernMap from '../../town/bern.json';
import { FlatBuilder, hash2, type V3 } from '../build.ts';
import type { Room } from '../room.ts';
import { drawTrees } from '../tempelhof/trees.ts';
import { besideAny, drawBuildings, type Paints, type Roof } from './buildings.ts';
import { bern, gardens, type Bridge } from './landmarks.ts';
import type { Palette } from '../tempelhof/look.ts';

interface TownMap {
  /** Outlines, as x, z of each corner. */
  landmarks: Record<string, number[][]>;
  /** As in buildings.ts. */
  buildings: number[][];
  streets: number[][];
  trees: number[];
  /** For each building in turn: 1 for one of the terraces of the old town, and its roof. */
  terraces: number[];
  roofs: Roof[];
  bridges: Bridge[];
}

/** Bern's old town is all of one grey-green sandstone, under brown tiles. */
const SANDSTONE: Paints = {
  walls: ['#d3cbb1', '#dad1b6', '#c9c4ab', '#d8cba8', '#c4c0a6'],
  roofs: ['#a29d90', '#969286'],
  tiles: ['#8c6756', '#96705d', '#815e4f', '#7c6256'],
  houses: 99,
  shops: ['#b5ae96', '#aaa48d'],
  windows: [2.7, 1.5],
};
/** And around it stand villas in gardens. */
const VILLAS: Paints = {
  walls: ['#efe9da', '#e6decb', '#dcd6c6', '#ebdcbb', '#d5d9d0', '#e9d2bd'],
  roofs: ['#b3aea2', '#a7a296'],
  tiles: ['#9b6e5a', '#8b6353', '#77665f', '#a87c67', '#6e6c6a'],
  houses: 99,
  shops: ['#cfc8b8', '#c2bcab'],
  windows: [3.4, 2],
};
const ASPHALT = '#7f7e7d';
/** Streets lie this far above the land (m), which bends under them. */
const STREET = 0.35;

export interface Town {
  meshes: THREE.Object3D[];
  /** What cameras can't see through. */
  solids: Solid[];
  /** Is there a building within `margin` metres? Stands go up between the houses. */
  closed: (x: number, z: number, margin: number) => boolean;
  /** Its trees, where there is still room for them. */
  plant: (room: Room) => { meshes: THREE.Mesh[]; solids: Solid[] };
}

const solidOf = ({ geometry }: THREE.Mesh): Solid => ({ positions: geometry.attributes.position!.array, index: null });

/** Bern: terraces in the bend of the river, villas on the hills around it, and the landmarks of landmarks.ts. */
export function buildBernTown(track: Track, room: Room, palette: Palette): Town {
  const map = bernMap as unknown as TownMap;
  const heightAt = (x: number, z: number) => track.heightAt(x, z);
  const bridges = map.bridges;
  const [terraces, roofs] = [map.terraces, map.roofs];
  const quarter = (which: number, paints: Paints) => {
    const mine = <T>(all: readonly T[]) => all.filter((_, i) => terraces[i] === which);
    return drawBuildings({ buildings: mine(map.buildings) }, heightAt, paints, mine(roofs));
  };
  const buildings = [...quarter(1, SANDSTONE), ...quarter(0, VILLAS)];
  const details = new FlatBuilder();
  bern(details, map.landmarks, bridges, heightAt);
  const landmarks = plain(details);
  return {
    meshes: [...buildings, landmarks, drawStreets(map, room, heightAt)],
    solids: [...buildings, landmarks].map(solidOf),
    closed: besideAny([...map.buildings.map((b) => b.slice(3)), ...gardens()]),
    plant: (left) => {
      const trees = plant(map, heightAt, left, palette, 0.93);
      return { meshes: trees, solids: trees.map(solidOf) };
    },
  };
}

function plant(map: TownMap, heightAt: (x: number, z: number) => number, room: Room, palette: Palette, round: number): THREE.Mesh[] {
  const parks = [];
  for (let i = 0; i < map.trees.length; i += 2) {
    const [x, z] = [map.trees[i]!, map.trees[i + 1]!];
    if (room.free(x, z, 3)) parks.push({ x, z, size: 0.7 + hash2(i, 3) * 0.5, round: hash2(i, 4) < round });
  }
  return drawTrees({ heightAt }, parks, palette);
}

function plain(faces: FlatBuilder) {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(faces.build(), material);
  mesh.name = 'City';
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

function drawStreets(map: TownMap, room: Room, heightAt: (x: number, z: number) => number): THREE.Mesh {
  const faces = new FlatBuilder();
  const STEP = 7;
  for (const [width, ...line] of map.streets) {
    const points = Array.from({ length: line.length / 2 }, (_, i) => new THREE.Vector2(line[2 * i], line[2 * i + 1]));
    let last: [V3, V3] | null = null;
    points.forEach((p, i) => {
      const next = points[i + 1];
      const way = (next ?? p).clone().sub(points[i - 1] ?? p).normalize();
      const steps = next ? Math.ceil(p.distanceTo(next) / STEP) : 1;
      for (let k = 0; k < steps; k++) {
        const at = next ? p.clone().lerp(next, k / steps) : p;
        const here = k === 0 ? way : next!.clone().sub(p).normalize();
        const side = (d: number): V3 => {
          const [x, z] = [at.x - here.y * d, at.y + here.x * d];
          return [x, heightAt(x, z) + STREET, z];
        };
        const now: [V3, V3] | null = room.free(at.x, at.y, width! / 2 + 1) ? [side(-width! / 2), side(width! / 2)] : null;
        // Not over the edge of a cliff.
        if (last && now && Math.abs(last[0][1] - now[0][1]) < STEP / 2 && Math.abs(now[0][1] - now[1][1]) < width! / 3)
          faces.quad(last[0], last[1], now[1], now[0], ASPHALT);
        last = now;
      }
    });
  }
  const mesh = new THREE.Mesh(faces.build(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide }));
  mesh.name = 'Streets';
  mesh.receiveShadow = true;
  return mesh;
}

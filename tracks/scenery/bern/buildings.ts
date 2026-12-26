// Copied from Parc Fermé (client/src/race/trackside/city.ts, commit 13e6e62). Only the buildings, and what keeps stands off them.
// Apart from ../buildings.ts, which is the older copy that Monaco uses: these have pitched roofs.
import * as THREE from 'three';
import { hash2, type V3 } from '../build.ts';
import { ringOf } from '../landmarks.ts';

/** Buildings that stand this near each other share a mesh (m). */
const BLOCK = 400;
/** A tower at least this high has machinery on its roof (m). */
const TOWER = 25;
const SHOP = 4;
const PAINTS = ['#f1ede4', '#e6e3dc', '#efe4d0', '#dde4e6', '#e8d5c2'];
const ROOFS = ['#bdbab2', '#c8c4ba', '#b3a99c'];
/** On houses. */
const TILES = ['#b98f78', '#a8a39b', '#a3785f', '#9da3a6'];
const SHOPS = ['#a3b0b4', '#aeb2ae', '#b8aa9c'];

/** Faces with a place on the wall they belong to: metres along it, metres up, and how much there is to see (0 to 1). */
export class Facades {
  readonly positions: number[] = [];
  readonly colours: number[] = [];
  readonly places: number[] = [];
  private readonly c = new THREE.Color();

  tri(points: readonly V3[], places: readonly V3[] | null, colour: THREE.ColorRepresentation): void {
    this.c.set(colour);
    for (let i = 0; i < 3; i++) {
      this.positions.push(...points[i]!);
      this.colours.push(this.c.r, this.c.g, this.c.b);
      this.places.push(...(places?.[i] ?? [0, 0, 0]));
    }
  }
}

export interface Paints {
  walls: readonly string[];
  roofs: readonly string[];
  /** On houses, and how high those are at most (m). */
  tiles: readonly string[];
  houses: number;
  /** At the foot of what stands beside the track. */
  shops?: readonly string[];
  /** From one window to the next, and how much of that is wall (m). */
  windows?: readonly [every: number, wall: number];
}

const PALE: Paints = { walls: PAINTS, roofs: ROOFS, tiles: TILES, houses: 9 };

/** How high a pitched roof is, and for each part of its top the outline and those of the yards inside it. 0 for a flat roof. */
export type Roof = readonly [high: number, ...tops: number[][][]] | 0;

/** @param roofs pitched ones, for each building in turn, if they have any */
export function drawBuildings(map: { buildings: number[][] }, heightAt: (x: number, z: number) => number, paints = PALE, roofs: readonly Roof[] = []): THREE.Mesh[] {
  const blocks = new Map<string, Facades>();
  const shopfronts = paints.shops ?? SHOPS;
  map.buildings.forEach(([bottom, top, detail, ...ring], k) => {
    const corners = Array.from({ length: ring.length / 2 }, (_, i) => new THREE.Vector2(ring[2 * i], ring[2 * i + 1]));
    const middle = corners.reduce((sum, p) => sum.add(p), new THREE.Vector2()).divideScalar(corners.length);
    // Only low buildings beside the track cast shadows. A tower's would darken long stretches of the road, and the
    // sun's shadows reach only 90 m from the picture's subject: it would come and go.
    const shade = detail === 2 && top! < TOWER;
    const key = `${Math.floor(middle.x / BLOCK)},${Math.floor(middle.y / BLOCK)},${shade}`;
    let faces = blocks.get(key);
    if (!faces) blocks.set(key, (faces = new Facades()));
    const heights = corners.map((p) => heightAt(p.x, p.y));
    const base = Math.max(...heights);
    const foot = bottom! > 0 ? base + bottom! : Math.min(...heights) - 0.5;
    const roof = base + top!;
    const paint = paints.walls[Math.floor(hash2(k, 1) * paints.walls.length)]!;
    const tint = (hex: string) => new THREE.Color(hex).offsetHSL(0, 0, (hash2(k, 2) - 0.5) * 0.04);

    const walls = (ring: readonly THREE.Vector2[], from: number, to: number, colour: THREE.Color, seen: number) => {
      let along = 0;
      ring.forEach((p, i) => {
        const q = ring[(i + 1) % ring.length]!;
        const long = p.distanceTo(q);
        const [a, b, c, d]: [V3, V3, V3, V3] = [[p.x, from, p.y], [q.x, from, q.y], [q.x, to, q.y], [p.x, to, p.y]];
        const [ua, ub] = [along, along + long];
        const [low, high] = [from - base, to - base];
        faces.tri([a, c, b], [[ua, low, seen], [ub, high, seen], [ub, low, seen]], colour);
        faces.tri([a, d, c], [[ua, low, seen], [ua, high, seen], [ub, high, seen]], colour);
        along += long;
      });
    };
    /** @param holes what it slopes to, at the height `inner` */
    const lid = (ring: readonly THREE.Vector2[], y: number, colour: THREE.Color, holes: THREE.Vector2[][] = [], inner = y) => {
      const all = [...ring, ...holes.flat()];
      for (const [i, j, l] of THREE.ShapeUtils.triangulateShape([...ring], holes)) {
        const at = (n: number): V3 => [all[n]!.x, n < ring.length ? y : inner, all[n]!.y];
        faces.tri([at(i!), at(l!), at(j!)], null, colour);
      }
    };

    // Shops, or an entrance, at the foot of what stands beside the track.
    const shops = detail === 2 && foot < base && top! > 2 * SHOP;
    if (shops) walls(corners, foot, base + SHOP, tint(shopfronts[k % shopfronts.length]!), 0);
    walls(corners, shops ? base + SHOP : foot, roof, tint(paint), detail === 2 ? 1 : detail! * 0.5);
    const covers = top! < paints.houses ? paints.tiles : paints.roofs;
    const cover = tint(covers[k % covers.length]!);
    const pitched = roofs[k];
    if (pitched) {
      const [high, ...tops] = pitched;
      const parts = tops.map((rings) => rings.map(ringOf));
      lid(corners, roof, cover, parts.map(([top]) => top!), roof + high);
      for (const [top, ...yards] of parts) {
        lid(top!, roof + high, cover, yards, roof);
        for (const yard of yards) lid(yard, roof, tint(paints.roofs[k % paints.roofs.length]!));
      }
    } else lid(corners, roof, cover);
    if (detail! > 0 && top! >= TOWER) {
      const small = corners.map((p) => p.clone().lerp(middle, 0.6));
      walls(small, roof, roof + 3.5, tint(ROOFS[(k + 1) % ROOFS.length]!), 0);
      lid(small, roof + 3.5, tint(ROOFS[k % ROOFS.length]!));
    }
  });

  const material = facadeMaterial(paints.windows);
  return [...blocks].map(([key, { positions, colours, places }]) => {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
    geometry.setAttribute('place', new THREE.Float32BufferAttribute(places, 3));
    geometry.computeVertexNormals();
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = 'City';
    mesh.castShadow = key.endsWith('true');
    mesh.receiveShadow = true;
    return mesh;
  });
}

/** Rows of windows between pale floors, by default in long bands. From far away they run into one even shade, so they never flicker. */
export function facadeMaterial([every, wall]: readonly [every: number, wall: number] = [7, 0.7]): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 });
  // One program for each kind of window.
  material.customProgramCacheKey = () => `facade ${every} ${wall}`;
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 place;\nvarying vec3 vPlace;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPlace = place;');
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        /* glsl */ `#include <common>
        varying vec3 vPlace;
        /** Share of this pixel that is in the part of each step from 'from' to 1. */
        float opening(float at, float from) {
          float w = max(fwidth(at), 1e-4);
          float f = fract(at);
          float sharp = clamp((f - from) / w + 0.5, 0.0, 1.0) * clamp((1.0 - f) / w + 0.5, 0.0, 1.0);
          return mix(sharp, 1.0 - from, smoothstep(0.25, 0.6, w));
        }`,
      )
      .replace(
        '#include <color_fragment>',
        /* glsl */ `#include <color_fragment>
        if (vPlace.z > 0.0) {
          float glass = opening(vPlace.y / 3.2, 0.42) * opening(vPlace.x / ${every.toFixed(3)}, ${(wall / every).toFixed(3)});
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.20, 0.29, 0.36), glass * 0.5 * vPlace.z);
        }`,
      );
  };
  return material;
}

/** Is a place in one of these outlines (x, z of each corner), or within `margin` metres of it? Finds them by map square. */
export function besideAny(rings: readonly number[][]): (x: number, z: number, margin: number) => boolean {
  const CELL = 24;
  /** Nothing is asked for with more room than this (m). */
  const MOST = 6;
  const cells = new Map<string, number[][]>();
  for (const ring of rings) {
    const [xs, zs] = [0, 1].map((k) => ring.filter((_, i) => i % 2 === k)) as [number[], number[]];
    const from = [Math.min(...xs) - MOST, Math.min(...zs) - MOST].map((v) => Math.floor(v / CELL)) as [number, number];
    const to = [Math.max(...xs) + MOST, Math.max(...zs) + MOST].map((v) => Math.floor(v / CELL)) as [number, number];
    for (let i = from[0]; i <= to[0]; i++)
      for (let j = from[1]; j <= to[1]; j++) {
        const cell = cells.get(`${i},${j}`);
        if (cell) cell.push(ring);
        else cells.set(`${i},${j}`, [ring]);
      }
  }
  const near = (ring: readonly number[], x: number, z: number, margin: number): boolean => {
    let inside = false;
    for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
      const [ax, az, bx, bz] = [ring[i]!, ring[i + 1]!, ring[j]!, ring[j + 1]!];
      if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) inside = !inside;
      const t = THREE.MathUtils.clamp(((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2), 0, 1);
      if (Math.hypot(x - ax - (bx - ax) * t, z - az - (bz - az) * t) < margin) return true;
    }
    return inside;
  };
  return (x, z, margin) =>
    (cells.get(`${Math.floor(x / CELL)},${Math.floor(z / CELL)}`)?.some((ring) => near(ring, x, z, Math.min(MOST, margin + 0.5))) ?? false);
}

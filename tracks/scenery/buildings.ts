// Copied from Parc Fermé (client/src/race/trackside/city.ts, commit 6984684). Only the buildings.
import * as THREE from 'three';
import { hash2, type V3 } from './build.ts';

const BLOCK = 400;
const TOWER = 25;
const SHOP = 4;
const PAINTS = ['#f1ede4', '#e6e3dc', '#efe4d0', '#dde4e6', '#e8d5c2'];
const ROOFS = ['#bdbab2', '#c8c4ba', '#b3a99c'];
const TILES = ['#b98f78', '#a8a39b', '#a3785f', '#9da3a6'];
const SHOPS = ['#a3b0b4', '#aeb2ae', '#b8aa9c'];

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
}

const PALE: Paints = { walls: PAINTS, roofs: ROOFS, tiles: TILES, houses: 9 };

export function drawBuildings(map: { buildings: number[][] }, heightAt: (x: number, z: number) => number, paints = PALE): THREE.Mesh[] {
  const blocks = new Map<string, Facades>();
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
    const lid = (ring: readonly THREE.Vector2[], y: number, colour: THREE.Color) => {
      for (const [i, j, l] of THREE.ShapeUtils.triangulateShape([...ring], [])) {
        const at = (n: number): V3 => [ring[n]!.x, y, ring[n]!.y];
        faces.tri([at(i!), at(l!), at(j!)], null, colour);
      }
    };

    // Shops, or an entrance, at the foot of what stands beside the track.
    const shops = detail === 2 && foot < base && top! > 2 * SHOP;
    if (shops) walls(corners, foot, base + SHOP, tint(SHOPS[k % SHOPS.length]!), 0);
    walls(corners, shops ? base + SHOP : foot, roof, tint(paint), detail === 2 ? 1 : detail! * 0.5);
    const covers = top! < paints.houses ? paints.tiles : paints.roofs;
    lid(corners, roof, tint(covers[k % covers.length]!));
    if (detail! > 0 && top! >= TOWER) {
      const small = corners.map((p) => p.clone().lerp(middle, 0.6));
      walls(small, roof, roof + 3.5, tint(ROOFS[(k + 1) % ROOFS.length]!), 0);
      lid(small, roof + 3.5, tint(ROOFS[k % ROOFS.length]!));
    }
  });

  const material = facadeMaterial();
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

/** Rows of windows between pale floors. From far away they run into one even shade, so they never flicker. */
export function facadeMaterial(): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 });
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
          float glass = opening(vPlace.y / 3.2, 0.42) * opening(vPlace.x / 7.0, 0.1);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.20, 0.29, 0.36), glass * 0.5 * vPlace.z);
        }`,
      );
  };
  return material;
}

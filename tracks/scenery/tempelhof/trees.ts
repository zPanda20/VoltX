// Copied from Parc Fermé (client/src/race/trackside/trees.ts, commit 9cfa374). Only the drawing, without gum trees.
import type { Track } from 'race-manager-3d-engine';
import * as THREE from 'three';
import { createRng } from '../rng.ts';
import type { Palette } from './look.ts';

export interface Tree {
  x: number;
  z: number;
  size: number;
  round: boolean;
  /** No trunk, which nobody sees from here, and a wider crown. */
  bare?: boolean;
}

/** Where a map square of trees starts, so that those out of the picture aren't drawn (m). */
const PLOT = 500;

export function drawTrees(track: Pick<Track, 'heightAt'>, trees: readonly Tree[], { trees: greens, tall, full }: Palette): THREE.Mesh[] {
  const rng = createRng(6);
  const cone = new THREE.ConeGeometry(2.7, 8.6, 6, 1, true).translate(0, 5.1, 0).toNonIndexed();
  const crown = full
    ? new THREE.IcosahedronGeometry(3.7, 0).scale(1.02, 1.08, 1.02).translate(0, 5.4, 0)
    : new THREE.IcosahedronGeometry(3.2, 0).scale(1.02, 0.86, 1.02).translate(0, 5.9, 0);
  const trunk = new THREE.CylinderGeometry(0.26, 0.36, 4.4, 4, 1, true).translate(0, 1.7, 0).toNonIndexed();
  const bark = new THREE.Color('#6b5a45');
  const plots = new Map<string, { positions: number[]; colours: number[] }>();
  for (const { x, z, size, round, bare } of trees) {
    const key = `${Math.floor(x / PLOT)},${Math.floor(z / PLOT)}`;
    let plot = plots.get(key);
    if (!plot) plots.set(key, (plot = { positions: [], colours: [] }));
    const y = track.heightAt(x, z);
    const [turn, high] = [rng() * Math.PI, size * (0.9 + rng() * 0.3) * tall];
    const wide = bare ? size * 1.4 : size;
    const [c, s] = [Math.cos(turn) * wide, Math.sin(turn) * wide];
    const leaves = new THREE.Color(greens[Math.floor(rng() * greens.length)]);
    const add = (part: THREE.BufferGeometry, colour: THREE.Color) => {
      const p = part.attributes.position!;
      for (let i = 0; i < p.count; i++) {
        const [px, py, pz] = [p.getX(i), p.getY(i), p.getZ(i)];
        plot.positions.push(x + px * c + pz * s, y + py * high, z - px * s + pz * c);
        plot.colours.push(colour.r, colour.g, colour.b);
      }
    };
    if (!bare) add(trunk, bark);
    add(round ? crown : cone, leaves);
  }
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1 });
  return [...plots.values()].map(({ positions, colours }) => {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
    geometry.computeVertexNormals();
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = 'Trees';
    mesh.castShadow = true;
    return mesh;
  });
}

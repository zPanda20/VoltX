// Copied from Parc Fermé (client/src/race/trackside/around.ts, commit 6984684). Only the palm.
import { hash2, type FlatBuilder, type V3 } from './build.ts';
import type { HeightAt } from './landmarks.ts';

/** A date palm: a slim trunk and a crown of drooping fronds. */
export function palm(faces: FlatBuilder, heightAt: HeightAt, x: number, z: number, k: number): void {
  const y = heightAt(x, z);
  const size = 0.95 + hash2(k, 21) * 0.5;
  const turn = hash2(k, 22) * 6.3;
  const at = (a: number, r: number, up: number, across = 0): V3 => {
    const [c, s] = [Math.cos(a + turn), Math.sin(a + turn)];
    return [x + (c * r - s * across) * size, y + up * size, z + (s * r + c * across) * size];
  };
  for (let i = 0; i < 5; i++) {
    const [a, b] = [(i / 5) * Math.PI * 2, ((i + 1) / 5) * Math.PI * 2];
    faces.quad(at(b, 0.3, -0.3), at(a, 0.3, -0.3), at(a, 0.19, 7), at(b, 0.19, 7), i % 2 ? '#7d6a50' : '#8a765a');
  }
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * Math.PI * 2;
    const up = i % 2 ? 1.5 : 0.5;
    const colour = i % 3 ? '#56703a' : '#657f42';
    faces.quad(at(a, 0, 7, 0.1), at(a, 0, 7, -0.1), at(a, 1.7, 7 + up, -0.42), at(a, 1.7, 7 + up, 0.42), colour);
    faces.tri(at(a, 1.7, 7 + up, 0.42), at(a, 1.7, 7 + up, -0.42), at(a, 3.6, 4.9 + up, 0), colour);
  }
}

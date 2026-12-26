// Copied from Parc Fermé (client/src/race/trackside/around.ts, commit 9cfa374). Only the paddock and the flags.
import { hash2, type Site } from '../build.ts';

type Rng = () => number;

/** Two rows of white pagoda tents. */
export function tents(s: Site, length: number, depth: number): void {
  for (let u = 3; u < length; u += 6.5)
    for (let v = 3; v < depth; v += 6.5) {
      const y = s.g(u, v);
      s.box(u, v, y - 0.5, [5.4, 5.4, 3], '#e9eaea');
      s.hipRoof([u - 3, u + 3], [v - 3, v + 3], y + 2.5, 2.4, 0, '#fafaf7');
    }
}

/** Team trucks side by side, tails towards the garages. */
export function trucks(s: Site, length: number, paints: readonly string[], rng: Rng): void {
  for (let u = 2; u < length; u += 4.6) {
    if (rng() < 0.18) continue;
    const y = s.g(u, 7);
    const paint = paints[Math.floor(rng() * paints.length)]!;
    s.box(u, 5.8, y + 0.2, [2.6, 10.5, 3.6], paint, '#f1f1ee');
    s.box(u, 12.5, y + 0.2, [2.5, 2.2, 2.9], paint);
  }
}

const CARS = ['#e9e9e6', '#e9e9e6', '#c4c8cb', '#8a8f94', '#2c2f33', '#2c2f33', '#b3312d', '#2f5796', '#6d7a4c'];

/** Parked cars side by side, with a van here and there. */
export function parked(s: Site, length: number, rng: Rng): void {
  for (let u = 1.3; u < length; u += 2.7) {
    if (rng() < 0.22) continue;
    const y = s.g(u, 2.5);
    const van = rng() < 0.14;
    const paint = van ? CARS[0]! : CARS[Math.floor(rng() * CARS.length)]!;
    const v = 2.5 + (rng() - 0.5) * 0.5;
    s.box(u, v, y + 0.25, [1.8, van ? 5 : 4.3, van ? 1 : 0.65], paint);
    s.box(u, v + (van ? 0.3 : 0.2), y + (van ? 1.25 : 0.9), [1.6, van ? 4.2 : 2.3, van ? 0.9 : 0.55], van ? paint : '#3a444d', paint);
  }
}

/** Tall feather flags in a row, leaning a little in the wind. */
export function flags(s: Site, length: number, cloths: readonly string[]): void {
  for (let u = 0, k = 0; u <= length; u += 7, k++) {
    const y = s.g(u, 0);
    const lean = 0.35 + hash2(k, 7) * 0.5;
    s.box(u, 0, y - 0.3, [0.09, 0.09, 6.4], '#d5d7d8');
    const q = (o: number, h: number) => s.p(u + lean * (h / 6.2) + o, 0, y + h);
    const [a, b, c, d] = [q(0.05, 1.7), q(1.05, 1.9), q(1.15, 5.4), q(0.05, 6.1)];
    s.faces.quad(a, b, c, d, cloths[k % cloths.length]!);
  }
}

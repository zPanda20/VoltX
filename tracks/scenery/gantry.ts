// Copied from Parc Fermé (client/src/race/trackside/stands.ts, commit 6984684). Only the start lights; the lamps can be off the beam's middle.
import type { Site } from './build.ts';

/** The start lights, on a beam from `u` = 0 to `length` that is `up` above the highest road under it. */
export function startGantry(s: Site, length: number, road: number, lamps = length / 2): void {
  const top = road + 6.6;
  for (const u of [0, length]) s.box(u, 0, s.g(u, 0) - 0.5, [0.36, 0.36, top - s.g(u, 0) + 0.5], '#2c2f33');
  // Two chords with bracing between them: the barriers it reaches over are up to 45 m apart.
  for (const h of [0, 1.3]) s.box(length / 2, 0, top + h, [length + 0.4, 0.3, 0.22], '#2c2f33');
  const bays = Math.round(length / 1.6);
  for (let k = 0; k < bays; k++) {
    const [u0, u1] = [(k * length) / bays, ((k + 1) * length) / bays];
    s.beam([u0, 0, top + (k % 2 ? 1.3 : 0.1)], [u1, 0, top + (k % 2 ? 0.1 : 1.3)], 0.12, '#4a4f55');
  }
  for (let i = -2; i <= 2; i++)
    for (const v of [-0.3, 0.3]) {
      s.box(lamps + i * 1.1, v, top + 0.1, [0.9, 0.3, 1.2], '#17191c');
      s.box(lamps + i * 1.1, v * 1.6, top + 0.35, [0.55, 0.12, 0.55], '#c8262c');
    }
}

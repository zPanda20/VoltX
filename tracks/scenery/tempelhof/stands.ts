// Copied from Parc Fermé (client/src/race/trackside/stands.ts, commit 9cfa374). Only the open stands and the screen.
import type { Site, V3 } from '../build.ts';

type Rng = () => number;

export const GLASS = '#4a6070';
export const WHITE = '#efefeb';
/** Height of the front row, so that no row lies under a bank that rises behind it. */
function frontOf(s: Site, length: number, rows: number, rise: number, up: number): number {
  let front = s.ground(0, length, 0, 1).hi + up;
  for (let t = 4; t < rows; t += 4) front = Math.max(front, s.ground(0, length, t * ROW, t * ROW).hi + 0.6 - t * rise);
  return front;
}
const STEEL = '#6d7277';
/** Depth and height of a row of seats (m). */
const ROW = 0.95;

export const bleacherDepth = (rows: number) => rows * ROW + 1;


/** A low concrete stand without a roof: rows of seats between white walls, with stairs every 12 m. */
export function bleachers(s: Site, length: number, rows: number, people: V3[], rng: Rng, seats: string): void {
  const rise = 0.42;
  const depth = rows * ROW;
  const lo = s.ground(0, length, 0, depth).lo - 0.5;
  const front = frontOf(s, length, rows, rise, 0.9);
  const bay = length / Math.max(1, Math.round(length / 12));
  for (let t = 0; t < rows; t++) {
    const y = front + t * rise;
    const v = t * ROW + ROW / 2;
    s.box(length / 2, v, lo, [length, ROW, y - lo], '#d9d6cd', '#c9c6bd');
    for (let u = 0; u < length - 0.1; u += bay) s.box(u + bay / 2, v + 0.15, y, [bay - 1.5, 0.45, 0.34], seats);
    for (let u = 1; u < length - 0.8; u += 0.62) {
      if (u % bay < 0.9 || u % bay > bay - 0.9 || rng() < 0.45) continue;
      people.push(s.p(u, v, y + 0.1));
    }
  }
  const top = front + rows * rise;
  s.box(length / 2, -0.12, lo, [length + 0.6, 0.25, front - lo + 0.7], WHITE);
  s.box(length / 2, depth + 0.15, lo, [length + 0.6, 0.3, top - lo + 0.9], '#e6e3da', WHITE);
  for (const u of [-0.15, length + 0.15])
    for (let t = 0; t < rows; t += 2)
      s.box(u, (t + 1) * ROW, lo, [0.3, ROW * 2, front + t * rise + 1 - lo], WHITE);
}

/** A big screen on a scaffold, facing the road: a road under a sky, with a timing strip. */
export function screen(s: Site, length: number, depth: number): void {
  const g = s.ground(0, length, 0, depth);
  const top = g.hi + 2.2;
  const high = length * 0.6;
  for (const u of [0.4, length / 2, length - 0.4])
    for (const v of [0.3, depth - 0.3]) s.box(u, v, g.lo - 0.5, [0.25, 0.25, top - g.lo + 0.5], STEEL);
  s.box(length / 2, depth / 2, top, [length, depth, high], '#1c1e21', '#2a2d31');
  const picture: [from: number, to: number, colour: string][] = [
    [0, 0.42, '#5b6b7c'],
    [0.42, 0.55, '#6f9a45'],
    [0.55, 0.88, '#7fb0dc'],
    [0.88, 1, '#e8edf2'],
  ];
  for (const [from, to, colour] of picture)
    s.box(length / 2, -0.06, top + 0.5 + from * (high - 1), [length - 1, 0.12, (to - from) * (high - 1)], colour);
}

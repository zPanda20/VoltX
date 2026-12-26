// Copied from Parc Fermé (client/src/race/trackside/stands.ts, commit 13e6e62). What Bern has beyond ../tempelhof/stands.ts.
import type { Site, V3 } from '../build.ts';

type Rng = () => number;

const GLASS = '#4a6070';
const STEEL = '#6d7277';
/** Depth and height of a row of seats (m). */
const ROW = 0.95;
/** Room behind the seats of a big stand, for its hospitality row. */
const BACK = 6;

export const standDepth = (rows: number) => rows * ROW + BACK;

/** Height of the front row, so that no row lies under a bank that rises behind it. */
function frontOf(s: Site, length: number, rows: number, rise: number, up: number): number {
  let front = s.ground(0, length, 0, 1).hi + up;
  for (let t = 4; t < rows; t += 4) front = Math.max(front, s.ground(0, length, t * ROW, t * ROW).hi + 0.6 - t * rise);
  return front;
}

/** A big stand: seats on open scaffolding, a glazed hospitality row and a long white roof. */
export function grandstand(s: Site, length: number, rows: number, people: V3[], rng: Rng, cloths: readonly string[]): void {
  const rise = 0.55;
  const depth = rows * ROW;
  const front = frontOf(s, length, rows, rise, 2.2);
  const lo = s.ground(0, length, 0, depth + 5).lo - 0.5;
  for (let t = 0; t < rows; t++) {
    const y = front + t * rise;
    s.box(length / 2, t * ROW + ROW / 2, y - 0.5, [length, ROW, 0.5], '#8d9195', t % 2 ? '#a5a9ad' : '#b1b5b8');
    for (let u = 0.6; u < length - 0.3; u += 0.66) {
      // Aisles every 14 m, and a few empty seats.
      if (u % 14 < 1.2 || rng() < 0.15) continue;
      people.push(s.p(u, t * ROW + 0.5, y));
    }
  }
  s.box(length / 2, -0.1, front - 1.1, [length, 0.2, 1.3], '#e8eaeb');
  const backY = front + rows * rise;
  s.box(length / 2, depth + 2.6, backY - 0.4, [length, 5.2, 0.4], '#d7dadc');
  s.box(length / 2, depth + 3.6, backY, [length, 3.2, 3], '#e9ebec');
  s.box(length / 2, depth + 1.95, backY + 0.7, [length - 1, 0.15, 1.9], GLASS);
  // The roof slopes forward over the back rows.
  const roofY = backY + 3.3;
  const fv = depth * 0.42;
  const low = [
    s.p(-1, fv, roofY + 1.5),
    s.p(length + 1, fv, roofY + 1.5),
    s.p(length + 1, depth + BACK, roofY),
    s.p(-1, depth + BACK, roofY),
  ] as const;
  const high = low.map(([x, y, z]): V3 => [x, y + 0.45, z]);
  s.faces.quad(low[0], low[1], low[2], low[3], '#d5d9dc');
  s.faces.quad(high[3]!, high[2]!, high[1]!, high[0]!, '#f7f8f8');
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    s.faces.quad(low[i]!, low[j]!, high[j]!, high[i]!, '#dfe2e4');
  }
  const bay = length / Math.round(length / 7);
  for (let u = 0; u <= length + 0.01; u += bay) {
    const deck = front + (fv / ROW) * rise;
    s.box(u, fv + 1, deck, [0.14, 0.14, roofY + 1.2 - deck], '#c9cdd0');
    for (const v of [0.2, depth * 0.5, depth + 5]) {
      const top = v > depth ? roofY : front + (v / ROW) * rise - 0.5;
      s.box(u, v, lo, [0.16, 0.16, top - lo], STEEL);
    }
    s.beam([u, 0.2, lo + 0.4], [u, depth + 5, backY - 0.8], 0.12, '#7d8287');
  }
  for (let y = lo + 2.5; y < backY; y += 2.5) s.box(length / 2, depth + 5, y, [length, 0.1, 0.1], '#7d8287');
  for (let u = 0, k = 0; u < length - 5; u += 7, k++)
    s.box(u + 3.5, -0.25, front - 2.2, [6.6, 0.08, 1.05], cloths[k % cloths.length]!);
}

/** A footbridge over the road, with stairs down behind the barriers at both ends. */
export function footbridge(s: Site, length: number, road: number, colour: string): void {
  const deck = road + 6.4;
  const [wide, tall] = [3.4, 2.3];
  for (const u of [0, length]) {
    const g = s.ground(u - 1, u + 1, -1, 1);
    for (const v of [-1.3, 1.3]) s.box(u, v, g.lo - 0.5, [0.7, 0.5, deck - g.lo + 0.5], '#25272b');
  }
  s.box(length / 2, 0, deck, [length + 3, wide, 0.5], '#34373b');
  // The sides in panels, one in three in the circuit's colour.
  const panels = Math.round((length + 3) / 4);
  for (let k = 0; k < panels; k++) {
    const du = (length + 3) / panels;
    const u = -1.5 + (k + 0.5) * du;
    for (const v of [-wide / 2, wide / 2]) s.box(u, v, deck, [du, 0.14, tall], k % 3 === 1 ? colour : '#e9ebec');
  }
  s.box(length / 2, 0, deck + tall, [length + 3.4, wide + 0.4, 0.3], '#2a2d31', '#3b3f44');
  for (const [u, way] of [
    [-1.5, -1],
    [length + 1.5, 1],
  ] as const) {
    const steps = 9;
    const foot = s.g(u + way * steps, 0);
    for (let k = 0; k < steps; k++) {
      const top = deck + 0.5 - ((k + 1) / steps) * (deck + 0.5 - foot);
      const base = Math.min(foot, s.g(u + way * k, 0)) - 0.5;
      s.box(u + way * (k + 0.5), 0, Math.max(base, top - 1), [1, 2.4, top - Math.max(base, top - 1)], '#8d9195');
    }
  }
}
/** Length of the stairs beyond each end of the bridge, landing included (m). */
export const STAIRS = 11;

/**
 * Stand-ins, so the skeleton has something to run. None of this is game content:
 * - the page races on Monaco; only the rules' tests still use the loop, because it is flat and short.
 *   The energy tests and `npm run drama` use Monaco, which is the test track (Luke);
 * - the drivers go when data/ has them. The teams are the real ones.
 */
import { dmath, type RaceSetup, type TrackDef } from 'race-manager-3d-engine';
import { MAKES } from '../../data/makes.ts';
import { LIVERIES } from '../../liveries/liveries.ts';

export const GRID = 24;
/** A rounded rectangle, starting in the middle of a long side. dmath gives the same points in every browser. */
function loop(halfLength: number, halfWidth: number, radius: number): [number, number][] {
  const points: [number, number][] = [];
  const line = (x0: number, z0: number, x1: number, z1: number) => {
    const n = Math.round(dmath.hypot(x1 - x0, z1 - z0) / 8);
    for (let i = 0; i < n; i++) points.push([x0 + ((x1 - x0) * i) / n, z0 + ((z1 - z0) * i) / n]);
  };
  const arc = (cx: number, cz: number, from: number) => {
    const n = Math.round((radius * Math.PI) / 2 / 8);
    for (let i = 0; i < n; i++) {
      const a = from + ((Math.PI / 2) * i) / n;
      points.push([cx + radius * dmath.cos(a), cz + radius * dmath.sin(a)]);
    }
  };
  const [L, W, r] = [halfLength, halfWidth, radius];
  line(0, -W, L - r, -W);
  arc(L - r, -W + r, -Math.PI / 2);
  line(L, -W + r, L, W - r);
  arc(L - r, W - r, 0);
  line(L - r, W, -L + r, W);
  arc(-L + r, W - r, Math.PI / 2);
  line(-L, W - r, -L, -W + r);
  arc(-L + r, -W + r, Math.PI);
  line(-L + r, -W, 0, -W);
  return points;
}

export const standInTrack: TrackDef = {
  id: 'stand-in',
  name: 'Stand-in loop',
  paths: { main: { closed: true, width: 12, points: loop(330, 120, 35) } },
  surfaces: {},
  elevation: { plane: { h0: 0, dhdx: 0, dhdz: 0 }, bumps: [] },
  grid: { path: 'main', frontRowGap: 6, rowSpacing: 9, perRow: 2, lateralSpacing: 4.5, stagger: 4, poleSide: 'right', slots: GRID },
};

/** A car with a painted livery races with the number it was painted for. The others keep their place in the field, or take the lowest number left over. */
const NUMBERS = (() => {
  const painted = Array.from({ length: GRID }, (_, i) => LIVERIES.find((l) => l.team === MAKES[i >> 1]!.id && l.seat === (i % 2) + 1)?.number);
  const taken = new Set(painted);
  return painted.map((number, i) => {
    if (number !== undefined) return number;
    let free = i + 1;
    if (taken.has(free)) for (free = 1; taken.has(free); ) free++;
    taken.add(free);
    return free;
  });
})();

/** 24 cars in teams of two, of about the same ability. */
export const standInSetup = (seed: number, laps: number): RaceSetup => ({
  seed,
  laps,
  entries: Array.from({ length: GRID }, (_, i) => ({
    driver: {
      id: `car-${i + 1}`,
      team: MAKES[i >> 1]!.id,
      name: `Car ${NUMBERS[i]}`,
      code: `C${String(NUMBERS[i]).padStart(2, '0')}`,
      number: NUMBERS[i]!,
      ratings: { pace: 85 - (i % 8), racecraft: 75, aggression: 60 + (i % 4) * 8, consistency: 80 - (i % 3) * 5, starts: 75 },
    },
    calls: {},
  })),
});

/**
 * Stand-ins, so the skeleton has something to run. None of this is game content:
 * - the page races on Monaco; only the rules' tests still use the loop, because it is flat and short.
 *   It goes when the Tracks lane delivers a test track (docs/requests/core.md);
 * - the field goes when data/ has teams and drivers.
 */
import { dmath, type RaceSetup, type TrackDef } from 'race-manager-3d-engine';
import { CHASSIS, type Chassis } from '../../assets/cars/cars.ts';

export const GRID = 24;
/** One pair of colors per two-car team. */
export const COLORS: [string, string][] = [
  ['#d8232a', '#f4f4f1'], ['#2f6fb0', '#f2b705'], ['#0f7b6c', '#e8f0ee'], ['#f28c28', '#1f2328'],
  ['#6a2c91', '#d6c9e0'], ['#f2d21f', '#1f2328'], ['#66707f', '#35d0ba'], ['#f4f4f1', '#d8232a'],
  ['#e56aa0', '#26304a'], ['#7fb93c', '#f4f4f1'], ['#4cc3ea', '#26304a'], ['#8d9299', '#f28c28'],
];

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

/** Cars 1 to 24 in teams of two, of about the same ability. */
export const standInSetup = (seed: number, laps: number): RaceSetup => ({
  seed,
  laps,
  entries: Array.from({ length: GRID }, (_, i) => ({
    driver: {
      id: `car-${i + 1}`,
      team: `team-${(i >> 1) + 1}`,
      name: `Car ${i + 1}`,
      code: `C${String(i + 1).padStart(2, '0')}`,
      number: i + 1,
      ratings: { pace: 85 - (i % 8), racecraft: 75, aggression: 60 + (i % 4) * 8, consistency: 80 - (i % 3) * 5, starts: 75 },
    },
    calls: {},
  })),
});

/** Which chassis a team has picked: they take turns, so four teams have each. Until data/ says it. */
export const chassisOf = (team: string): Chassis => CHASSIS[(Number(team.replace('team-', '')) - 1) % CHASSIS.length]!;

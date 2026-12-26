/**
 * Draws the test track from straights and arcs and writes tracks/test.json.
 * `npx tsx tracks/build/test.ts`. Change the shape here, not in the JSON.
 */
import { writeFileSync } from 'node:fs';

/** A straight (m), or an arc: radius (m) and angle (degrees, positive to the right). */
type Piece = number | [radius: number, degrees: number];
type Point = [number, number];

const A = 480; // the pit straight, from the last corner to turn 1
const BEFORE_LINE = 160; // of it: room for the grid
const STEP = 6; // about how far apart the control points are

/** The two straights with `null` lengths are worked out so that the loop closes. */
const lap = (link: number, back: number): Piece[] => [
  A - BEFORE_LINE,
  [17, 90], // turn 1: heavy braking
  link,
  [45, -90],
  130,
  [50, 90],
  50,
  [55, 90],
  back, // the second long straight
  [16, 90], // hairpin: heavy braking
  195,
  [22, -90], // the tight section
  25,
  [20, -55],
  [20, 110],
  [20, -110],
  [20, 110],
  [20, -55],
  25,
  [30, 90],
  65,
  [45, 90],
  BEFORE_LINE,
];

function draw(pieces: Piece[]) {
  let [x, z, heading] = [0, 0, 0];
  const points: Point[] = [];
  /** Distance along the lap at the start of each piece. */
  const at: number[] = [];
  let s = 0;
  for (const piece of pieces) {
    at.push(s);
    const [radius, turn] = typeof piece === 'number' ? [0, 0] : [piece[0], (piece[1] * Math.PI) / 180];
    const length = typeof piece === 'number' ? piece : radius * Math.abs(turn);
    const n = Math.max(1, Math.round(length / STEP));
    for (let i = 0; i < n; i++) {
      points.push([x, z]);
      // One step along the chord.
      const a = turn / n;
      const chord = a === 0 ? length / n : 2 * radius * Math.sin(Math.abs(a) / 2);
      x += chord * Math.cos(heading + a / 2);
      z += chord * Math.sin(heading + a / 2);
      heading += a;
    }
    s += length;
  }
  return { points, at, length: s, end: [x, z] as Point };
}

// Where the loop ends moves in a straight line with each of the two lengths.
const e0 = draw(lap(0, 0)).end;
const e1 = draw(lap(1, 0)).end;
const e2 = draw(lap(0, 1)).end;
const [ax, az, bx, bz] = [e1[0] - e0[0], e1[1] - e0[1], e2[0] - e0[0], e2[1] - e0[1]];
const det = ax * bz - az * bx;
const link = (-e0[0] * bz + e0[1] * bx) / det;
const back = (-ax * e0[1] + az * e0[0]) / det;
const main = draw(lap(link, back));

const round = (v: number) => Math.round(v * 100) / 100 + 0;
const rounded = (points: Point[]) => points.map(([x, z]): Point => [round(x), round(z)]);

/** The tight section is 10 m wide, the rest 12, with 30 m to change over. */
const tight = [main.at[11]!, main.at[19]!] as const;
const widths = [
  [0, 12],
  [tight[0] - 30, 12],
  [tight[0], 10],
  [tight[1], 10],
  [tight[1] + 30, 12],
].map(([s, w]) => [round(s!), w!]);

// The pit lane runs beside the pit straight, on the inside of the lap (to the right, +z).
// Distances from the start line; it starts 140 m behind it.
const [OUT, IN, OFFSET, EASE] = [-140, 160, 15, 60];
const pit: Point[] = [];
for (let i = 0, n = Math.round((IN - OUT) / STEP); i <= n; i++) {
  const x = OUT + ((IN - OUT) * i) / n;
  // Eases out and back, so both ends lie along the road.
  const u = Math.min(1, (x - OUT) / EASE, (IN - x) / EASE);
  pit.push([x, OFFSET * u * u * (3 - 2 * u)]);
}

const track = {
  id: 'test',
  name: 'Test track',
  notes: 'Built by tracks/build/test.ts. A measuring tool for the race rules, not one of the circuits.',
  paths: {
    main: { closed: true, width: 12, widths, points: rounded(main.points) },
    pit: { closed: false, width: 9, points: rounded(pit), from: { path: 'main' }, to: { path: 'main' } },
  },
  surfaces: {},
  elevation: { plane: { h0: 0, dhdx: 0, dhdz: 0 }, bumps: [] },
  grid: { path: 'main', frontRowGap: 6, rowSpacing: 10, perRow: 2, lateralSpacing: 5, stagger: 5, poleSide: 'left', slots: 24 },
  data: { pitBoxes: { from: 68, spacing: 14, side: 2.4, count: 12 }, pitLimit: { from: 55, to: 250 } },
};
writeFileSync(new URL('../test.json', import.meta.url), JSON.stringify(track) + '\n');
console.log({ lap: main.length, link, back, straight: A, tight });

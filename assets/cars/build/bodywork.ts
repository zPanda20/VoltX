/** Bodywork that more than one chassis uses. Everything is the car's left half. */
import { ARCH, curve, type Line, RADIUS } from './chassis.ts';
import { type Part, type Vec3 } from './mesh.ts';

/** Several smooth lines along the car at once. */
export const lines = <K extends string>(all: Record<K, Line>) => Object.fromEntries(Object.entries<Line>(all).map(([k, l]) => [k, curve(l)])) as Record<K, (z: number) => number>;

/** Places along the car from `from` to `to`. */
export const steps = (from: number, to: number, n: number) => Array.from({ length: n + 1 }, (_, i) => from + ((to - from) * i) / n);

/** One row of bodywork: where it is, and where its bottom edge is. At the ends of an arch there are two rows in one place. */
export type Row = [z: number, bottom: number];
export function aroundWheel(before: number[], hub: number, after: number[], hem: (z: number) => number, near: boolean): { rows: Row[]; arch: Row[] } {
  const n = near ? 10 : 3;
  const arch = steps(0, Math.PI, n).map((a): Row => [hub + ARCH * Math.cos(a), RADIUS + ARCH * Math.sin(a)]);
  const plain = (z: number): Row => [z, hem(z)];
  return { arch, rows: [...before.map(plain), plain(hub + ARCH), ...arch, plain(hub - ARCH), ...after.map(plain)] };
}

/** The dark inside of a wheel arch, down to the hem. */
export function liner(part: Part, arch: Row[], inner: (z: number) => number, side: (z: number) => number, hem: (z: number) => number): void {
  const ends = [arch[0]!, arch.at(-1)!].map(([z]): Row => [z, hem(z)]);
  part.skin('Trim', [ends[0]!, ...arch, ends[1]!].map(([z, y]): Vec3[] => [[side(z), y, z], [inner(z), y, z]]), true);
}

/** The dark inside of the cockpit, down from its rim, which runs from front to rear. `front`: whether its front wall can be seen. */
export function cockpit(part: Part, rim: readonly Vec3[], front: boolean, depth = 0.42): void {
  const floor = rim.map(([x, , z]): Vec3 => [x * 0.9, depth, z]);
  part.skin('Trim', rim.map((p, i) => [p, floor[i]!]));
  const [first, last] = [rim[0]!, rim.at(-1)!];
  if (front) part.cap('Trim', [first, [0, first[1], first[2]], [0, depth, first[2]], floor[0]!], [0, 0, -1]);
  part.cap('Trim', [last, [0, last[1], last[2]], [0, depth, last[2]], floor.at(-1)!], [0, 0, 1]);
  part.skin('Trim', floor.map((p) => [p, [0, p[1], p[2]]]));
}

/** The roll hoop: a bright frame round a dark opening, on top of the headrest. `row` is the front of the engine cover: foot, shoulder, crown and middle. */
function rollHoop(part: Part, row: readonly Vec3[], near: boolean): void {
  const [foot, shoulder, crown, top] = row as [Vec3, Vec3, Vec3, Vec3];
  part.cap('Trim', [foot, shoulder, [0, shoulder[1], shoulder[2]], [0, foot[1], foot[2]]], [0, 0, 1]);
  if (!near) return part.cap('Metal', [shoulder, crown, top, [0, shoulder[1], shoulder[2]]], [0, 0, 1]);
  const [z, front] = [shoulder[2], shoulder[2] + 0.045];
  const outside: Vec3[] = [shoulder, crown, top];
  const hole: Vec3[] = [[shoulder[0] - 0.05, shoulder[1], z], [crown[0] - 0.03, crown[1] - 0.035, z], [0, top[1] - 0.042, z]];
  const forward = (points: Vec3[]) => points.map(([x, y]): Vec3 => [x, y, front]);
  part.skin('Metal', [forward(outside), outside]);
  part.skin('Metal', [forward(hole), forward(outside)]);
  part.skin('Trim', [forward(hole), hole], true);
  part.cap('Trim', [...hole, [0, shoulder[1], z]], [0, 0, 1]);
  for (const [y, up] of [[shoulder[1] + 0.003, 1], [shoulder[1], -1]] as const) part.cap('Metal', [[shoulder[0], y, z], [shoulder[0], y, front], [0, y, front], [0, y, z]], [0, up, 0]);
}

/**
 * The screen: a long bubble from the nose up to just above the helmet. Nothing goes over the driver's head:
 * from its highest point the glass runs back on both sides, sloping gently down to the body beside the roll hoop (Luke's drawing).
 * Its foot follows the bodywork, a little sunk into it, and starts right at the opening: paint seen through it looks like a gap.
 * `rim` is the edge of the bodywork's flat top, front to rear, `front` is where the opening starts,
 * and `end` is where the top of the glass meets the body beside the roll hoop.
 */
export function screen(part: Part, rim: readonly Vec3[], front: number, near: boolean, end: Vec3 = [0.162, 0.835, -0.236]): void {
  const deck = (z: number): Vec3 => {
    const i = rim.findIndex((p) => p[2] <= z);
    const [a, b] = [rim[i - 1]!, rim[i]!];
    const t = (a[2] - z) / (a[2] - b[2]);
    return [a[0] + (b[0] - a[0]) * t - 0.004, a[1] + (b[1] - a[1]) * t - 0.008, z];
  };
  /** From the screen's highest place, 0, to the front of the opening, 1. */
  const along = (t: number) => 0.34 + (front - 0.34) * t;
  const [tip, second, third, fourth] = [front + 0.008, along(0.67), along(0.34), along(0)].map(deck) as [Vec3, Vec3, Vec3, Vec3];
  const bubble: Vec3[][] = [
    [tip, [0.13, tip[1], tip[2] + 0.002], [0, tip[1], tip[2] + 0.004]],
    [second, [0.15, 0.645, along(0.67) + 0.01], [0, 0.68, along(0.67) + 0.02]],
    [third, [0.166, 0.785, along(0.34) + 0.01], [0, 0.838, along(0.34) + 0.03]],
    [fourth, [0.165, 0.905, 0.37], [0, 0.967, 0.4]],
  ];
  part.skin('Screen', near ? bubble : [bubble[0]!, bubble[3]!]);
  // The sides, past the driver.
  const sides: Vec3[][] = [[deck(0.08), [0.19, 0.876, 0.08]], [deck(end[2]), end]];
  part.skin('Screen', [bubble[3]!.slice(0, 2), ...(near ? sides : sides.slice(1))]);
  if (near) {
    // Its dark edge, seen from both sides.
    const edge = [bubble[3]![2]!, bubble[3]![1]!, ...sides.map((s) => s[1]!)];
    const lower = edge.map(([x, y, z]): Vec3 => [x, y - 0.02, z + 0.014]);
    part.skin('Trim', [edge, lower]);
    part.skin('Trim', [edge, lower], true);
  }
}

type Along = (z: number) => number;

/** From the roll hoop to the tail: how far out and how high its foot, shoulder and crown are. */
export function engineCover(part: Part, line: Record<'footX' | 'foot' | 'shoulderX' | 'shoulder' | 'crownX' | 'crown', Along>, near: boolean, at: readonly number[]): void {
  const rows = at.map((z): Vec3[] => [
    [line.footX(z), line.foot(z) - 0.05, z],
    [line.shoulderX(z), line.shoulder(z), z],
    [line.crownX(z), line.crown(z), z],
    [0, line.crown(z) + 0.012, z],
  ]);
  part.skin((_, side) => (side === 0 ? 'Paint' : 'Paint2'), rows);
  const back = rows.at(-1)!;
  part.cap('Paint2', [...back, [0, 0.35, back[0]![2]]], [0, 0, -1]);
  rollHoop(part, rows[0]!, near);
}

/** The halo: a hoop round the driver's head on one strut in the middle. */
export function halo(part: Part, near: boolean): void {
  // Its middle line and which way is out.
  const path = [[0, 0.875, 0.56, 0, 1], [0.13, 0.905, 0.5, 0.45, 0.9], [0.225, 0.93, 0.31, 0.93, 0.37], [0.255, 0.925, 0.02, 1, 0], [0.235, 0.83, -0.255, 1, 0]] as const;
  const rings = path.filter((_, i) => near || i % 2 === 0).map(([x, y, z, ox, oz]): Vec3[] => [[x + ox * 0.024, y, z + oz * 0.024], [x, y + 0.024, z], [x - ox * 0.024, y, z - oz * 0.024], [x, y - 0.024, z]]);
  for (let i = 1; i < rings.length; i++) part.band('Trim', rings[i - 1]!, rings[i]!);
  const strut = (x: number): Vec3[] => [[x, 0.6, 0.74], [x, 0.87, 0.58], [x, 0.87, 0.54], [x, 0.6, 0.64]];
  part.cap('Trim', strut(0.018), [1, 0, 0]);
  part.skin('Trim', [strut(0.018).slice(0, 2), strut(0).slice(0, 2)], true);
  if (near) part.skin('Trim', [strut(0.018).slice(2), strut(0).slice(2)], true);
}

/**
 * The end of the bodywork: open under a painted edge all the way round, with a dark wall set deeper. `last` is the skin's last row.
 * `wall` is how thick the paint is on the inside of the cover, where that stands upright.
 */
export function openTail(part: Part, last: readonly Vec3[], near: boolean, wall = 0): void {
  const edge = last.map((p, i, all): Vec3 => (i === all.length - 1 ? [0, p[1], p[2]] : p));
  const outside = near ? 2 : 1;
  const upright = (i: number) => i === edge.length - 2 || i === edge.length - 3;
  const under = edge.map(([x, y, z], i): Vec3 => [x * 0.97 + (upright(i) ? wall : 0), i < outside ? y : y - 0.045, z]);
  const deep = near ? under.map(([x, y, z]): Vec3 => [x, y, z + 0.13]) : under;
  part.skin('Paint', [edge, under]);
  part.skin('Trim', [under, deep]);
  part.skin('Trim', [deep, deep.map(([x, , z]): Vec3 => [x, near ? 0.1 : 0.2, z])]);
  // Its other side, seen from the front under the hem.
  const behind = [deep[1]!, deep.at(-2)!].map(([x, , z]): Vec3 => [x, 0.4, z + 0.004]);
  if (near) part.cap('Trim', [...behind, ...behind.toReversed().map(([x, , z]): Vec3 => [x, 0.1, z])], [0, 0, 1]);
}

/** The floor, the diffuser and the rain light. */
export function floor(part: Part, near: boolean): void {
  // Half the outline, front to rear.
  const outline = [[0, 1.2], [0.24, 1.12], [0.6, 0.78], [0.7, 0.4], [0.7, -1.12], [0.5, -1.17], [0.5, -1.98], [0, -1.98]] as const;
  const level = (y: number) => outline.map(([x, z]): Vec3 => [x, y, z]);
  part.cap('Trim', level(0.08), [0, 1, 0]);
  if (near) part.skin('Trim', [level(0.08), level(0.045)]);
  // The diffuser climbs to the tail between upright fins.
  const ramp = (y: number): Vec3[] => [[0, y, -1.96], [0.6, y, -1.96], [0.6, y + 0.17, -2.33], [0, y + 0.17, -2.33]];
  if (near) part.slab('Trim', ramp(0.05), ramp(0.075));
  else part.cap('Trim', ramp(0.075), [0, 1, 0]);
  if (near) for (const x of [0.14, 0.29, 0.44, 0.59]) part.plate('Trim', x, 0.014, [[-1.9, 0.05], [-1.96, 0.09], [-2.34, 0.26], [-2.36, 0.1]]);
  part.cap('Taillight', [[0, 0.24, -2.352], [0.055, 0.24, -2.352], [0.055, 0.36, -2.352], [0, 0.36, -2.352]], [0, 0, -1]);
  if (near) part.plate('Trim', 0.03, 0.07, [[-2.0, 0.22], [-2.0, 0.38], [-2.35, 0.38], [-2.35, 0.22]]);
}

export function mirror(part: Part): void {
  part.bar('Trim', [0.27, 0.62, 0.42], [0.39, 0.715, 0.4], 0.035, 0.016);
  part.box('Paint2', [0.43, 0.73, 0.4], [0.14, 0.07, 0.06]);
  part.cap('Metal', [[0.37, 0.7, 0.368], [0.37, 0.76, 0.368], [0.49, 0.76, 0.368], [0.49, 0.7, 0.368]], [0, 0, -1]);
}

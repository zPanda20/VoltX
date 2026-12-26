/**
 * The driver: a modern Formula 1 helmet, a HANS device (the collar that holds the helmet back in a crash), shoulders and
 * a steering wheel. Luke's choice: the same driver as in the LMP900 cars of zPanda20/livery-garage, copied from its
 * scripts/car/lmp900/chassis.ts. Only the material names differ: Steel is Metal here, and Dark is Trim.
 */
import type { Detail } from './chassis.ts';
import { middle, type Part, sub, type Vec3 } from './mesh.ts';

/** Which way a face looks: away from a point, or roughly along a direction. */
type Facing = { from: Vec3 } | { dir: Vec3 };

/** Draws on a part the way the garage's mesh builder does. */
class Pen {
  constructor(private readonly part: Part) {}

  tri(material: string, a: Vec3, b: Vec3, c: Vec3, facing: Facing): void {
    this.part.triangle(material, a, b, c, 'dir' in facing ? facing.dir : sub(middle([a, b, c]), facing.from));
  }

  /** A convex face, corners in order. */
  face(material: string, points: readonly Vec3[], facing: Facing): void {
    for (let i = 2; i < points.length; i++) this.tri(material, points[0]!, points[i - 1]!, points[i]!, facing);
  }

  /** Eight corners: the four of one end, then the matching four of the other end. */
  hexa(material: string, corners: readonly Vec3[]): void {
    this.part.slab(material, corners.slice(0, 4), corners.slice(4));
  }

  /** A flat plate: an outline, and the same outline moved by `thick`. */
  plate(material: string, outline: readonly Vec3[], thick: Vec3): void {
    this.part.slab(material, outline, outline.map((p): Vec3 => [p[0] + thick[0], p[1] + thick[1], p[2] + thick[2]]));
  }
}

/** Where the driver sits: the middle of the helmet. */
export interface Seat {
  x: number;
  y: number;
  z: number;
}

/**
 * The driver of an open car: a modern Formula 1 helmet, a HANS device (the collar that holds the helmet back in a crash),
 * shoulders and a steering wheel. Shared by every open car.
 */
export function driver(part: Part, detail: Detail, { x, y, z }: Seat): void {
  const m = new Pen(part);
  const near = detail === 'near';
  helmet(m, near, [x, y, z]);
  if (!near) return;
  const [s, t] = [y - 0.15, y - 0.36];
  m.hexa('Trim', [[x - 0.145, s, z + 0.03], [x + 0.145, s, z + 0.03], [x + 0.145, s, z - 0.1], [x - 0.145, s, z - 0.1], [x - 0.22, t, z + 0.13], [x + 0.22, t, z + 0.13], [x + 0.2, t, z - 0.12], [x - 0.2, t, z - 0.12]]);
  hans(m, [x, y, z]);
  // Arms, to a small wheel in front of the chest.
  const e = y - 0.12;
  for (const d of [1, -1]) m.hexa('Trim', [[x + d * 0.21, e - 0.1, z + 0.07], [x + d * 0.13, e - 0.08, z + 0.07], [x + d * 0.13, e - 0.18, z + 0.07], [x + d * 0.21, e - 0.2, z + 0.07], [x + d * 0.12, e - 0.1, z + 0.36], [x + d * 0.06, e - 0.1, z + 0.36], [x + d * 0.06, e - 0.16, z + 0.36], [x + d * 0.12, e - 0.16, z + 0.36]]);
  m.hexa('Trim', [[x - 0.13, e - 0.19, z + 0.37], [x + 0.13, e - 0.19, z + 0.37], [x + 0.13, e - 0.18, z + 0.4], [x - 0.13, e - 0.18, z + 0.4], [x - 0.13, e - 0.05, z + 0.34], [x + 0.13, e - 0.05, z + 0.34], [x + 0.13, e - 0.04, z + 0.37], [x - 0.13, e - 0.04, z + 0.37]]);
}

/** One level of the helmet, from the chin up: height, how far it reaches to the front and the back, half its width, how much the back is higher than the front. */
type Level = [h: number, front: number, back: number, half: number, rise: number];
const HELMET: Level[] = [
  [-0.15, 0.132, 0.086, 0.088, 0.036],
  [-0.136, 0.146, 0.098, 0.099, 0.034],
  [-0.088, 0.165, 0.116, 0.115, 0.02],
  [-0.03, 0.16, 0.13, 0.124, 0],
  [0.03, 0.146, 0.137, 0.126, 0.012],
  // The lip across the back, where the crown ends.
  [0.05, 0.138, 0.15, 0.122, 0.006],
  [0.092, 0.108, 0.122, 0.101, 0],
  [0.122, 0.056, 0.076, 0.062, 0],
];

/** After Luke's pictures of 2025 Formula 1 helmets: a chin that juts out, a visor that wraps round to its hinges with a strip along its top, and a lip across the back. */
function helmet(m: Pen, near: boolean, [x, y, z]: Vec3): void {
  const levels = near ? HELMET : HELMET.filter((_, i) => i !== 1 && i !== 3 && i !== 7);
  /** Round the helmet from the front, one side: degrees. */
  const half = near ? [12, 37, 62, 88, 116, 143, 168] : [28, 80, 130, 165];
  const angles = [...half, ...half.map((a) => 360 - a).reverse()];
  /** A point of the shell, `out` metres proud of it, and `up` metres above its level. */
  const at = ([h, front, back, wide, rise]: Level, degrees: number, out = 0, up = 0): Vec3 => {
    const a = (degrees * Math.PI) / 180;
    const [side, ahead] = [Math.sin(a), Math.cos(a)];
    const reach = ahead > 0 ? front : back;
    return [x + (wide + out) * side, y + h + up + rise * (1 - ahead) * 0.5, z + (reach + out) * ahead];
  };
  const from: Vec3 = [x, y - 0.02, z];
  angles.forEach((a, k) => {
    const b = angles[(k + 1) % angles.length]!;
    for (let i = 1; i < levels.length; i++) m.face(near && i === 1 ? 'Trim' : 'Helmet', [at(levels[i - 1]!, a), at(levels[i]!, a), at(levels[i]!, b), at(levels[i - 1]!, b)], { from });
    const last = levels.at(-1)!;
    m.tri('Helmet', [x, y + 0.132, z - 0.02], at(last, a), at(last, b), { dir: [0, 1, 0] });
  });
  // The visor lies on the shell. Its ends narrow towards the hinges.
  const [low, high, brim] = [HELMET[3]!, HELMET[4]!, HELMET[5]!];
  const ends = near ? [-90, -62, -37, -12, 12, 37, 62, 90] : [-80, -28, 28, 80];
  const last = ends.length - 1;
  const out = near ? 0.005 : 0.004;
  const line = (level: Level, narrow: number, o = out) => ends.map((a, i) => at(level, a, i === 0 || i === last ? o * 2 : o, i === 0 || i === last ? narrow : 0));
  const [foot, brow, top] = [line(low, 0.018), line(high, -0.012), line(brim, -0.02)];
  const [inFoot, inTop] = [line(low, 0.018, -0.002), line(brim, -0.02, -0.002)];
  for (let i = 1; i <= last; i++) {
    m.face('Glass', [foot[i - 1]!, foot[i]!, brow[i]!, brow[i - 1]!], { from });
    m.face(near ? 'Metal' : 'Glass', [brow[i - 1]!, brow[i]!, top[i]!, top[i - 1]!], { from });
    if (!near) continue;
    m.face('Glass', [foot[i - 1]!, foot[i]!, inFoot[i]!, inFoot[i - 1]!], { dir: [0, -1, 0] });
    m.face('Trim', [top[i - 1]!, top[i]!, inTop[i]!, inTop[i - 1]!], { dir: [0, 1, 0] });
  }
  if (!near) return;
  for (const s of [1, -1]) {
    // The hinge, and a slot for air in the chin.
    const disc = Array.from({ length: 8 }, (_, k): Vec3 => [x + s * 0.128, y + 0.007 + 0.021 * Math.sin((Math.PI * (k + 0.5)) / 4), z - 0.008 + 0.021 * Math.cos((Math.PI * (k + 0.5)) / 4)]);
    m.plate('Trim', disc, [s * 0.007, 0, 0]);
    const [chin, lip] = [HELMET[2]!, HELMET[3]!];
    const on = (degrees: number, t: number): Vec3 => {
      const [p, q] = [at(chin, s * degrees, 0.003), at(lip, s * degrees, 0.003)];
      return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t];
    };
    m.face('Trim', [on(16, 0.4), on(37, 0.5), on(37, 0.72), on(16, 0.72)], { from });
  }
}

/** The HANS device: a collar behind the neck, an arm over each shoulder down the chest, and a strap to each side of the helmet. Left out far away. */
function hans(m: Pen, [x, y, z]: Vec3): void {
  /** From the middle of the collar to the end of the arm: the inner and the outer edge. */
  const edges: [Vec3, Vec3][] = [
    [[0, -0.078, -0.122], [0, -0.17, -0.15]],
    [[0.06, -0.082, -0.117], [0.066, -0.17, -0.142]],
    [[0.1, -0.108, -0.085], [0.125, -0.158, -0.1]],
    [[0.088, -0.128, -0.02], [0.142, -0.142, -0.02]],
    [[0.08, -0.136, 0.04], [0.136, -0.146, 0.04]],
    [[0.07, -0.19, 0.08], [0.122, -0.196, 0.08]],
    [[0.06, -0.275, 0.12], [0.104, -0.275, 0.12]],
  ];
  /** How the thickness lies: to the back at the collar, down at the shoulder, into the chest at the arm. */
  const thick = 0.026;
  const under: Vec3[] = [[0, 0, -1], [0.3, 0, -1], [0.5, -0.7, -0.5], [0, -1, 0], [0, -1, -0.4], [0, -0.5, -0.9], [0, -0.4, -0.9]];
  for (const s of [1, -1]) {
    const place = ([a, b, c]: Vec3): Vec3 => [x + s * a, y + b, z + c];
    const ring = (i: number): Vec3[] => {
      const [p, q] = edges[i]!;
      const [dx, dy, dz] = under[i]!;
      const down = (r: Vec3): Vec3 => [r[0] + dx * thick, r[1] + dy * thick, r[2] + dz * thick];
      return [p, q, down(q), down(p)].map(place);
    };
    for (let i = 1; i < edges.length; i++) m.hexa('Rim', [...ring(i - 1), ...ring(i)]);
    m.hexa('Accent', ([[0.103, -0.082, -0.05], [0.108, -0.098, -0.044], [0.116, -0.098, -0.05], [0.111, -0.082, -0.056], [0.084, -0.1, -0.114], [0.09, -0.118, -0.11], [0.098, -0.118, -0.116], [0.092, -0.1, -0.12]] as const).map(place));
    m.hexa('Metal', ([[0.1, -0.078, -0.035], [0.1, -0.102, -0.035], [0.1, -0.102, -0.059], [0.1, -0.078, -0.059], [0.12, -0.083, -0.04], [0.12, -0.097, -0.04], [0.12, -0.097, -0.054], [0.12, -0.083, -0.054]] as const).map(place));
  }
}

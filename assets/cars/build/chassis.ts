/** What every chassis shares: materials, wheels and their places, the suspension and the driver. */
import { type CarNode, type MaterialDef, Part, type Vec3 } from './mesh.ts';

/** The full car, or the light one for far away. */
export type Detail = 'near' | 'far';

/** Few, because each one on each node is a draw call, and there are 24 cars. */
export const MATERIALS: Record<string, MaterialDef> = {
  /** Team color 1. */
  Paint: { color: '#c8ccd2', roughness: 0.36, metalness: 0.1 },
  /** Team color 2. */
  Paint2: { color: '#4a525f', roughness: 0.36, metalness: 0.1 },
  Glass: { color: '#1c2833', roughness: 0.12, metalness: 0.2 },
  Trim: { color: '#15171a', roughness: 0.75 },
  Metal: { color: '#9aa0a8', roughness: 0.35, metalness: 0.5 },
  /** The driver's helmet and overalls, so that the game can give each driver a color. */
  Helmet: { color: '#f2f1ec', roughness: 0.3 },
  Taillight: { color: '#d3161c', roughness: 0.4 },
  Tire: { color: '#1a1b1d', roughness: 0.95 },
  Rim: { color: '#6d737c', roughness: 0.35, metalness: 0.5 },
};

/** Tall, narrow road-style wheels. The rear ones are a little wider. `arch` is the hole in the bodywork around them. */
export const RADIUS = 0.33;
export const ARCH = 0.372;
export const FRONT = { x: 0.71, z: 1.55, width: 0.26 };
export const REAR = { x: 0.69, z: -1.55, width: 0.3 };

/** Points as [z, value], front to rear, joined by a smooth line that never swings past them (Fritsch and Carlson). */
export type Line = readonly (readonly [z: number, value: number])[];
export function curve(points: Line): (z: number) => number {
  const slope = points.slice(1).map(([z, v], i) => (v - points[i]![1]) / (z - points[i]![0]));
  const tangent = points.map((_, i) => {
    const [a, b] = [slope[i - 1] ?? slope[i]!, slope[i] ?? slope[i - 1]!];
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  });
  return (z) => {
    if (z >= points[0]![0]) return points[0]![1];
    const i = points.findIndex(([next], k) => k > 0 && z >= next);
    if (i < 0) return points.at(-1)![1];
    const [[z0, v0], [z1, v1]] = [points[i - 1]!, points[i]!];
    const h = z1 - z0;
    const t = (z - z0) / h;
    const [t2, t3] = [t * t, t * t * t];
    return v0 * (2 * t3 - 3 * t2 + 1) + h * tangent[i - 1]! * (t3 - 2 * t2 + t) + v1 * (3 * t2 - 2 * t3) + h * tangent[i]! * (t3 - t2);
  };
}

/** A wheel centered on its hub. `s` is the side of the car it's on. */
function wheel(s: 1 | -1, width: number, detail: Detail): Part {
  const part = new Part();
  const near = detail === 'near';
  const segments = near ? 18 : 8;
  const ring = (out: number, r: number): Vec3[] =>
    Array.from({ length: segments }, (_, i) => {
      const a = ((i + 0.5) / segments) * 2 * Math.PI;
      return [s * out, r * Math.cos(a), r * Math.sin(a)];
    });
  const disc = (material: string | ((i: number) => string), a: Vec3[], b: Vec3[], out: number) =>
    a.forEach((p, i) => {
      const j = (i + 1) % a.length;
      part.cap(typeof material === 'string' ? material : material(i), [p, a[j]!, b[j]!, b[i]!], [out, 0, 0]);
    });
  const half = width / 2;
  const bead = 0.232;

  if (!near) {
    part.band('Tire', ring(-half, RADIUS), ring(half, RADIUS));
    part.cap('Tire', ring(-half, RADIUS), [-s, 0, 0]);
    disc('Tire', ring(half, RADIUS), ring(half, bead), s);
    part.cap('Rim', ring(half, bead), [s, 0, 0]);
    return part;
  }
  const shoulder = RADIUS - 0.024;
  const [inside, outside] = [ring(-half, shoulder), ring(half, shoulder)];
  const tread = [ring(-half + 0.035, RADIUS), ring(half - 0.035, RADIUS)] as const;
  part.band('Tire', inside, tread[0]);
  part.band('Tire', ...tread);
  part.band('Tire', tread[1], outside);
  part.cap('Tire', inside, [-s, 0, 0]);
  disc('Tire', outside, ring(half - 0.004, bead), s);
  // A bright lip, a shallow dish and nine spokes around the hub.
  const lip = ring(half - 0.01, bead - 0.016);
  disc('Rim', ring(half - 0.004, bead), lip, s);
  const dish = ring(half - 0.05, bead - 0.024);
  part.band('Trim', lip, dish, true);
  disc((i) => (i % 2 ? 'Trim' : 'Rim'), dish, ring(half - 0.035, 0.062), s);
  part.band('Rim', ring(half - 0.035, 0.062), ring(half - 0.015, 0.04));
  part.cap('Rim', ring(half - 0.015, 0.04), [s, 0, 0]);
  return part;
}

/** The finished car: the whole body, and the four wheels in their shared places. */
export function assemble(body: Part, detail: Detail): CarNode[] {
  const corner = (name: string, s: 1 | -1, { x, z, width }: typeof FRONT): CarNode => ({ name, part: wheel(s, width, detail), at: [s * x, RADIUS, z] });
  return [
    { name: 'Body', part: body },
    corner('Wheel_FL', 1, FRONT),
    corner('Wheel_FR', -1, FRONT),
    corner('Wheel_RL', 1, REAR),
    corner('Wheel_RR', -1, REAR),
  ];
}

/** The front suspension of the left side: `tub` is how far out the bodywork stands there. The rear one is under the skin. */
export function frontArms(part: Part, tub: number): void {
  const hub = (y: number, z = FRONT.z): Vec3 => [0.6, y, z];
  const rod = [0.05, 0.022] as const;
  part.bar('Trim', [tub, 0.38, 1.76], hub(0.44), ...rod);
  part.bar('Trim', [tub + 0.03, 0.4, 1.3], hub(0.44), ...rod);
  part.bar('Trim', [tub, 0.2, 1.8], hub(0.2), ...rod);
  part.bar('Trim', [tub + 0.03, 0.18, 1.28], hub(0.2), ...rod);
  part.bar('Trim', [tub, 0.4, 1.52], hub(0.23), 0.03, 0.03); // push rod
}

/** The driver, whole: helmet, shoulders, arms and steering wheel. `at` is the middle of the helmet. */
export function driver(part: Part, detail: Detail, [cx, cy, cz]: Vec3): void {
  const near = detail === 'near';
  const round = near ? 12 : 5;
  /** From the chin up: height, radius, and how far the front juts out. */
  const levels = near
    ? [[-0.135, 0.09, 0.03], [-0.07, 0.128, 0.03], [-0.005, 0.138, 0.015], [0.05, 0.132, 0.005], [0.1, 0.1, 0], [0.13, 0.045, 0]]
    : [[-0.12, 0.09, 0.03], [0, 0.138, 0.015], [0.128, 0.06, 0]];
  const rings = levels.map(([y, r, jut]) =>
    Array.from({ length: round }, (_, i): Vec3 => {
      const a = ((i + 0.5) / round) * 2 * Math.PI;
      const ahead = Math.cos(a);
      return [cx + r! * 0.88 * Math.sin(a), cy + y!, cz + (r! * 1.08 + (ahead > 0 ? jut! : 0)) * ahead];
    }),
  );
  rings.slice(1).forEach((ring, level) => {
    const visor = (side: number) => (near ? level === 2 && (side <= 2 || side >= round - 4) : false);
    part.band((side) => (visor(side) ? 'Glass' : 'Helmet'), rings[level]!, ring);
  });
  part.cap('Helmet', rings.at(-1)!, [0, 1, 0]);
  if (!near) return;
  const shoulders = (z: number, y: number): Vec3[] => [[0.22, y - 0.24, z], [0.2, y - 0.06, z], [0.09, y, z], [-0.09, y, z], [-0.2, y - 0.06, z], [-0.22, y - 0.24, z]].map(([x, h, l]): Vec3 => [cx + x!, h!, cz + l!]);
  part.slab('Trim', shoulders(0.1, cy - 0.15), shoulders(-0.14, cy - 0.12));
  for (const s of [1, -1]) part.bar('Trim', [cx + s * 0.18, cy - 0.23, cz + 0.05], [cx + s * 0.1, cy - 0.22, cz + 0.32], 0.09, 0.08);
  part.box('Trim', [cx, cy - 0.215, cz + 0.34], [0.24, 0.11, 0.03]);
}

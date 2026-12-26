/**
 * The delta: seen from above it is one triangle. The nose is a low fork that runs out into the front wing. A sharp edge starts beside the
 * cockpit and runs out to the rear wheels, with the air going in underneath it. Behind the driver two ridges spread out
 * to the rear wheel covers, with a deep V between them. A bridge joins the covers, and each carries a fin that leans outwards.
 * Built as its left half. The numbers are `[z, value]` along the car, front to rear.
 */
import { aroundWheel, cockpit, floor, liner, lines, mirror, openTail, screen } from './bodywork.ts';
import { ARCH, assemble, curve, type Detail, FRONT, frontArms, REAR } from './chassis.ts';
import { driver } from './driver.ts';
import { type CarNode, Part, type Vec3 } from './mesh.ts';

const TUB = lines({
  bottom: [[1.72, 0.17], [1.2, 0.12], [0.6, 0.07], [-0.24, 0.07]],
  waist: [[1.72, 0.25], [1.2, 0.258], [0.5, 0.31], [-0.24, 0.32]],
  topX: [[1.72, 0.205], [1.2, 0.208], [0.5, 0.25], [-0.24, 0.26]],
  top: [[1.72, 0.375], [1.35, 0.467], [1.1, 0.525], [0.9, 0.565], [0.5, 0.635], [-0.24, 0.67]],
});
const COCKPIT = { front: 1.1, rear: -0.24 };

/** The front wheel covers, with a long tail that runs down to the floor. */
const COVER = lines({
  side: [[2.24, 0.845], [1.95, 0.868], [1.6, 0.873], [1.3, 0.873], [1.1, 0.855], [0.5, 0.74]],
  crest: [[2.24, 0.12], [2.08, 0.32], [1.92, 0.54], [1.74, 0.71], [1.54, 0.775], [1.3, 0.74], [1.05, 0.59], [0.8, 0.38], [0.5, 0.16]],
  inner: [[2.24, 0.72], [2.06, 0.67], [1.9, 0.6], [1.7, 0.55], [1.2, 0.55], [0.9, 0.62], [0.5, 0.68]],
  hem: [[2.24, 0.08], [1.18, 0.09], [0.5, 0.09]],
});

/** The triangle: its sharp edge, and the flank that is cut away under it. The edge starts flush with the tub. */
const EDGE = { front: 1.0, inlet: 0.35 };
const WING = lines({
  side: [[EDGE.front, 0.236], [0.7, 0.335], [0.35, 0.46], [0, 0.585], [-0.4, 0.71], [-0.72, 0.795], [-1.05, 0.845], [-1.25, 0.866], [-1.55, 0.873], [-1.95, 0.85], [-2.3, 0.74]],
  edge: [[EDGE.front, 0.45], [0.7, 0.47], [0.35, 0.46], [-0.1, 0.44], [-0.5, 0.48], [-0.8, 0.56], [-1.1, 0.66], [-1.5, 0.745], [-1.9, 0.735], [-2.3, 0.65]],
  tuck: [[0.35, 0.06], [0, 0.16], [-0.4, 0.2], [-0.72, 0]],
  hem: [[0.4, 0.1], [-1.18, 0.1], [-1.95, 0.14], [-2.3, 0.4]],
});

/** How high the painted strip along the edge is. Under it the flank is hollow and dark, as far back as `UPRIGHT`. */
const LIP = curve([[0.35, 0.1], [-0.24, 0.13], [-0.72, 0.36], [-1.09, 0.4]]);
const UPRIGHT = -0.72;

/** Behind the driver, from the outside to the middle: the deck, the ridge on it, and the V between the ridges. */
const REARDECK = lines({
  deckX: [[-0.24, 0.26], [-0.6, 0.33], [-1.1, 0.52], [-1.5, 0.68], [-1.9, 0.68], [-2.3, 0.62]],
  deck: [[-0.24, 0.67], [-0.6, 0.655], [-1.1, 0.73], [-1.5, 0.805], [-1.9, 0.795], [-2.3, 0.7]],
  ridgeX: [[-0.24, 0.155], [-0.6, 0.25], [-1.1, 0.42], [-1.5, 0.535], [-1.9, 0.54], [-2.3, 0.54]],
  ridge: [[-0.24, 1.0], [-0.6, 0.87], [-1.1, 0.79], [-1.5, 0.815], [-1.9, 0.8], [-2.3, 0.705]],
  valleyX: [[-0.24, 0.02], [-0.6, 0.1], [-1.1, 0.28], [-1.5, 0.43], [-2.3, 0.47]],
  valley: [[-0.24, 0.975], [-0.5, 0.8], [-1.1, 0.56], [-1.6, 0.45], [-2.3, 0.39]],
});

/**
 * The nose: low and flat, and split into a fork whose two blades run out into the front wing (Luke's choice of three).
 * `root` is the front of the tub. Each ring: under the outside, the waist, the top, the edge of the split, under the split.
 */
function nose(part: Part, root: readonly Vec3[]): void {
  const [, under, waist, top] = root as [Vec3, Vec3, Vec3, Vec3];
  const rings: Vec3[][] = [
    [under, waist, top, [0, top[1], top[2]], [0, under[1], under[2]]],
    [[0.219, 0.135, 2.05], [0.255, 0.189, 2.05], [0.215, 0.255, 2.05], [0.075, 0.255, 2.05], [0.075, 0.135, 2.05]],
    [[0.224, 0.075, 2.398], [0.26, 0.093, 2.398], [0.25, 0.115, 2.398], [0.185, 0.115, 2.398], [0.185, 0.075, 2.398]],
  ];
  const out: Vec3[] = [[1, -0.6, 0], [1, 0.6, 0], [0, 1, 0], [-1, 0, 0], [0, -1, 0]];
  for (let i = 1; i < rings.length; i++) {
    const [a, b] = [rings[i - 1]!, rings[i]!];
    out.forEach((way, k) => {
      const n = (k + 1) % out.length;
      part.cap(k < 3 ? 'Paint' : 'Trim', [b[k]!, b[n]!, a[n]!, a[k]!], way);
    });
  }
  part.cap('Paint2', rings.at(-1)!, [0, 0, 1]);
}

function tub(part: Part, near: boolean): void {
  const at = near ? [1.72, 1.35, COCKPIT.front, 0.92, 0.62, 0.34, 0.05, COCKPIT.rear] : [1.72, COCKPIT.front, COCKPIT.rear];
  const rows = at.map((z): Vec3[] => {
    const [low, high, wide, top] = [TUB.bottom(z), TUB.top(z), TUB.waist(z), TUB.topX(z)];
    return [[0, low, z], [wide * 0.75, low, z], [wide, low + (high - low) * 0.5, z], [top, high, z], [0, high, z]];
  });
  part.skin((i, side) => (side === 0 ? 'Trim' : side === 3 && at[i]! <= COCKPIT.front ? null : 'Paint'), rows);
  cockpit(part, rows.filter((_, i) => at[i]! <= COCKPIT.front).map((r) => r[3]!), true);
  // The same screen as the arrow's. Its top meets the roll hoop, which is wider here.
  screen(part, rows.map((r) => r[3]!), COCKPIT.front, near, [0.205, 0.835, -0.236]);
  nose(part, rows[0]!);
}

function frontCover(part: Part, near: boolean): void {
  const { arch, rows } = aroundWheel(near ? [2.24, 2.12, 1.99] : [2.24], FRONT.z, near ? [1.05, 0.88, 0.7, 0.5] : [0.5], COVER.hem, near);
  const skin = rows.map(([z, bottom]): Vec3[] => {
    const [side, inner, crest] = [COVER.side(z), COVER.inner(z), Math.max(COVER.crest(z), bottom + 0.03)];
    return [[side, bottom, z], [side, Math.max(bottom, crest - 0.07), z], [side - (side - inner) * 0.3, crest, z], [inner, Math.max(bottom, crest - 0.1), z], [inner, bottom, z]];
  });
  part.skin('Paint', skin);
  part.cap('Paint', skin[0]!, [0, 0, 1]);
  part.cap('Paint', skin.at(-1)!, [0, 0, -1]);
  liner(part, arch, COVER.inner, COVER.side, COVER.hem);
  part.skin('Trim', skin.slice(rows.findLastIndex(([z]) => z >= FRONT.z - ARCH)).map((row) => [row.at(-1)!, row[0]!]));

  // Its arm: a flat blade, broad at the body, that sweeps forward to the cover.
  const at = [[0.222, 1.34, 0.42, 0.9, 0.49], [0.36, 1.46, 0.54, 1.06, 0.6], [0.57, 1.64, 0.7, 1.24, 0.71]] as const;
  const arm = at.map(([x, lead, low, trail, high]): Vec3[] => [[x, low, lead], [x, low + (high - low) * 0.25 + 0.02, lead + (trail - lead) * 0.25], [x, high, trail], [x, low + (high - low) * 0.25 - 0.02, lead + (trail - lead) * 0.25]]);
  for (let i = 1; i < arm.length; i++) part.band('Paint', arm[i - 1]!, arm[i]!);
  part.cap('Paint', arm.at(-1)!, [1, 0, 0]);
}

function frontWing(part: Part, near: boolean): void {
  // From a notch in the middle to the tips of the fork, then back in one line to the wheel covers, which it climbs into.
  // How far out, the front edge and its height, the rear edge and its height.
  const at = [[0, 2.2, 0.07, 1.98, 0.13], [0.25, 2.4, 0.06, 2.02, 0.125], [0.58, 2.25, 0.075, 1.99, 0.155], [0.76, 2.2, 0.085, 1.96, 0.24]] as const;
  const section = at.filter((_, i) => near || i !== 2).map(([x, lead, low, trail, high]): Vec3[] => [[x, low, lead], [x, low + 0.028, lead - 0.012], [x, high, trail], [x, high - 0.045, trail + 0.02]]);
  for (let i = 1; i < section.length; i++) part.band((side) => (side === 0 ? 'Paint2' : side === 1 ? 'Paint' : 'Trim'), section[i - 1]!, section[i]!);
}

/** The triangle beside the cockpit: a thin wing in front, and the flank under it from the inlet on. */
function wingRoot(part: Part, near: boolean): void {
  const { front, rear } = COCKPIT;
  /** The rim of the cockpit. The far tub is one straight piece there, so this has to be straight too. */
  const along = (line: (z: number) => number, z: number) => (near ? line(z) : line(rear) + ((line(front) - line(rear)) * (z - rear)) / (front - rear));
  const rim = (z: number): Vec3 => [along(TUB.topX, z), along(TUB.top, z), z];
  const edge = (z: number): Vec3 => [WING.side(z), WING.edge(z), z];
  const ahead = near ? [EDGE.front, 0.92, 0.62, EDGE.inlet] : [EDGE.front, EDGE.inlet];
  part.skin('Paint', [...ahead, ...(near ? [0.05] : []), COCKPIT.rear].map((z) => [edge(z), rim(z)]));
  part.skin('Paint', ahead.map((z) => [edge(z), [Math.min(TUB.waist(z), WING.side(z)) - 0.04, WING.edge(z) - 0.05, z]]), true);
  // The inlet, under the edge.
  const z = EDGE.inlet;
  part.cap('Trim', [edge(z), [WING.side(z) - WING.tuck(z), WING.hem(z), z], [0.24, WING.hem(z), z], [0.24, WING.edge(z), z]], [0, 0, 1]);
}

function rear(part: Part, near: boolean): void {
  const { arch, rows } = aroundWheel(near ? [EDGE.inlet, 0.05, COCKPIT.rear, -0.72, -1.09] : [EDGE.inlet, COCKPIT.rear, -0.72], REAR.z, near ? [-2.02, -2.16, -2.3] : [-2.3], WING.hem, near);
  const flank = rows.map(([z, bottom]): Vec3[] => {
    const [side, foot, edge] = [WING.side(z), WING.side(z) - WING.tuck(z), Math.max(bottom, WING.edge(z))];
    const half = Math.min(edge, Math.max(bottom, near ? edge - LIP(z) : 0));
    const t = edge > bottom ? (half - bottom) / (edge - bottom) : 0;
    const all: Vec3[] = [[foot, bottom, z], [foot + (side - foot) * t, half, z], [side, edge, z]];
    return all.filter((_, k) => near || k !== 1);
  });
  // The hollow under the edge is dark, up to where the flank stands upright.
  const hollow = rows.findIndex(([z]) => z <= UPRIGHT);
  part.skin((i, side) => (side === 0 && i < hollow ? 'Trim' : 'Paint'), flank);
  const first = rows.findIndex(([z]) => z <= COCKPIT.rear);
  const deck = rows.slice(first).map(([z, bottom], i): Vec3[] => [
    flank[first + i]!.at(-1)!,
    [REARDECK.deckX(z), Math.max(bottom, REARDECK.deck(z)), z],
    [REARDECK.ridgeX(z), REARDECK.ridge(z), z],
    [REARDECK.valleyX(z), REARDECK.valley(z), z],
    [0, REARDECK.valley(z), z],
  ]);
  part.skin((_, side) => (side < 2 ? 'Paint' : 'Paint2'), deck);

  liner(part, arch, () => 0.525, WING.side, WING.hem);
  const back = arch.at(-1)![0] - 0.004;
  part.cap('Trim', [[0.525, 0.14, back], [0.84, 0.14, back], [0.84, 0.45, back], [0.525, 0.45, back]], [0, 0, -1]);
  // The inside of the flank behind the wheel, seen from the rear.
  if (near) part.skin('Trim', flank.slice(rows.findLastIndex(([z]) => z >= REAR.z - ARCH)).map((row) => [row[0]!, row[2]!].map(([x, y, z]): Vec3 => [x - 0.008, y, z])), true);
  part.cap('Trim', [[0.525, 0.1, arch[0]![0]], ...arch.map(([z, y]): Vec3 => [0.525, y, z]), [0.525, 0.1, arch.at(-1)![0]]], [1, 0, 0]);
  // Closes the view under the hem behind the wheel.
  for (const out of [1, -1]) part.cap('Trim', [[0.52, 0.1, -1.9], [0.52, 0.1, -2.25], [0.52, 0.5, -2.25], [0.52, 0.5, -1.9]], [out, 0, 0]);
  openTail(part, [...flank.at(-1)!, ...deck.at(-1)!.slice(1)], near, 0.045);
}

/** The roll hoop: two inlets side by side, one at the front of each ridge, above the headrest. */
function twinHoop(part: Part, near: boolean): void {
  const z = COCKPIT.rear;
  const [ridge, middle]: Vec3[] = [[REARDECK.ridgeX(z), REARDECK.ridge(z), z], [0, REARDECK.valley(z), z]] as [Vec3, Vec3];
  const base = 0.8;
  const foot: Vec3 = [0.26, 0.67, z];
  const t = (base - foot[1]) / (ridge![1] - foot[1]);
  const corner: Vec3 = [foot[0] + (ridge![0] - foot[0]) * t, base, z];
  part.cap('Trim', [foot, corner, [0, base, z], [0, foot[1], z]], [0, 0, 1]);
  const outside: Vec3[] = [corner, ridge!, middle!, [0, base, z]];
  if (!near) return part.cap('Metal', outside, [0, 0, 1]);
  const move = (points: Vec3[], to: number) => points.map(([x, y]): Vec3 => [x, y, to]);
  const hole: Vec3[] = [[corner[0] - 0.035, base + 0.025, z], [ridge![0] - 0.022, ridge![1] - 0.035, z], [0.022, middle![1] - 0.032, z], [0.022, base + 0.025, z]];
  const front = z + 0.045;
  const [rim, mouth] = [move(outside, front), move(hole, front)];
  rim.forEach((p, i) => {
    const j = (i + 1) % 4;
    part.cap('Metal', [p, rim[j]!, mouth[j]!, mouth[i]!], [0, 0, 1]);
  });
  part.skin('Metal', [rim.slice(0, 3), outside.slice(0, 3)]);
  part.cap('Metal', [rim[0]!, rim[3]!, outside[3]!, corner], [0, -1, 0]);
  const deep = move(hole, z - 0.03);
  part.band('Trim', mouth, deep, true);
  part.cap('Trim', deep, [0, 0, 1]);
}

/** The bridge from cover to cover, and the fin on the cover. */
function tail(part: Part, near: boolean): void {
  // Its ends sink into the covers, but not so far that they show in the wheel arches.
  const bridge = ([[0, 0, 0], [0.525, 0.56, 0.05]] as const).map(([lead, trail, back]): Vec3[] => [[lead, 0.665, -1.66 - back], [lead, 0.7, -1.74 - back], [trail, 0.72, -2.2], [trail, 0.685, -2.2]]);
  part.band((side) => (side === 1 ? 'Paint2' : side === 3 ? 'Trim' : 'Paint'), bridge[0]!, bridge[1]!);
  const fin = (d: number): Vec3[] => [[0.66 + d, 0.74, -1.42], [0.79 + d, 1.04, -2.12], [0.8 + d, 1.05, -2.4], [0.7 + d, 0.8, -2.29], [0.65 + d, 0.66, -2.26]];
  if (near) part.slab('Paint2', fin(-0.012), fin(0.012));
  else for (const out of [1, -1]) part.cap('Paint2', fin(0.012 * out).slice(0, 4), [out, 0, 0]);
}

function body(detail: Detail): Part {
  const near = detail === 'near';
  const half = new Part();
  tub(half, near);
  frontCover(half, near);
  frontWing(half, near);
  wingRoot(half, near);
  rear(half, near);
  twinHoop(half, near);
  tail(half, near);
  floor(half, near);
  if (near) {
    frontArms(half, 0.17);
    mirror(half);
  }
  const whole = half.mirrored();
  driver(whole, detail, { x: 0, y: 0.81, z: 0.05 });
  return whole;
}

export const delta = (detail: Detail): CarNode[] => assemble(body(detail), detail);

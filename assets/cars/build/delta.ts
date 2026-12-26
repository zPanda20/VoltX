/**
 * The delta: seen from above it is one triangle. The nose is a low fork that runs out into the front wing. A sharp edge starts beside the
 * cockpit and runs out to the rear wheels, with the air going in underneath it. Behind the driver two ridges spread out
 * to the rear wheel covers, with a deep V between them. A bridge joins the covers, and each carries a fin that leans outwards.
 * Built as its left half. The numbers are `[z, value]` along the car, front to rear.
 */
import { aroundWheel, cockpit, floor, liner, lines, mirror, openTail, screen } from './bodywork.ts';
import { ARCH, assemble, curve, type Detail, FRONT, frontArms, RADIUS, REAR } from './chassis.ts';
import { driver } from './driver.ts';
import { type CarNode, Part, type Vec3 } from './mesh.ts';

const TUB = lines({
  bottom: [[1.72, 0.17], [1.2, 0.12], [0.6, 0.07], [-0.24, 0.07]],
  waist: [[1.72, 0.25], [1.2, 0.258], [0.5, 0.31], [-0.24, 0.32]],
  topX: [[1.72, 0.205], [1.2, 0.208], [0.5, 0.25], [-0.24, 0.26]],
  top: [[1.72, 0.375], [1.35, 0.467], [1.1, 0.525], [0.9, 0.565], [0.5, 0.635], [-0.24, 0.67]],
});
const DRIVER = { x: 0, y: 0.81, z: 0.05 };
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

/** The points of the tub's skin, by row. */
function tubRows(near: boolean) {
  const at = near ? [1.72, 1.35, COCKPIT.front, 0.92, 0.62, 0.34, 0.05, COCKPIT.rear] : [1.72, COCKPIT.front, COCKPIT.rear];
  return at.map((z): Vec3[] => {
    const [low, high, wide, top] = [TUB.bottom(z), TUB.top(z), TUB.waist(z), TUB.topX(z)];
    return [[0, low, z], [wide * 0.75, low, z], [wide, low + (high - low) * 0.5, z], [top, high, z], [0, high, z]];
  });
}

function tub(part: Part, near: boolean): void {
  const rows = tubRows(near);
  const open = rows.findIndex((row) => row[0]![2] <= COCKPIT.front);
  part.skin((i, side) => (side === 0 ? 'Trim' : side === 3 && i >= open ? null : 'Paint'), rows);
  cockpit(part, rows.slice(open).map((r) => r[3]!), true);
  // The same screen as the arrow's. Its top meets the roll hoop, which is wider here.
  screen(part, rows.map((r) => r[3]!), COCKPIT.front, near, [0.205, 0.835, -0.236]);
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

/** The points of the flank and of the deck, by row. The deck's rows start at `first`, and its point RIDGE is where the wheel cover meets the middle of the car. */
const RIDGE = 2;
function rearSkin(near: boolean) {
  const { arch, rows } = aroundWheel(near ? [EDGE.inlet, 0.05, COCKPIT.rear, -0.72, -1.09] : [EDGE.inlet, COCKPIT.rear, -0.72], REAR.z, near ? [-2.02, -2.16, -2.3] : [-2.3], WING.hem, near);
  const flank = rows.map(([z, bottom]): Vec3[] => {
    const [side, foot, edge] = [WING.side(z), WING.side(z) - WING.tuck(z), Math.max(bottom, WING.edge(z))];
    const half = Math.min(edge, Math.max(bottom, near ? edge - LIP(z) : 0));
    const t = edge > bottom ? (half - bottom) / (edge - bottom) : 0;
    const all: Vec3[] = [[foot, bottom, z], [foot + (side - foot) * t, half, z], [side, edge, z]];
    return all.filter((_, k) => near || k !== 1);
  });
  const first = rows.findIndex(([z]) => z <= COCKPIT.rear);
  const deck = rows.slice(first).map(([z, bottom], i): Vec3[] => [
    flank[first + i]!.at(-1)!,
    [REARDECK.deckX(z), Math.max(bottom, REARDECK.deck(z)), z],
    [REARDECK.ridgeX(z), REARDECK.ridge(z), z],
    [REARDECK.valleyX(z), REARDECK.valley(z), z],
    [0, REARDECK.valley(z), z],
  ]);
  return { arch, rows, flank, deck, last: [...flank.at(-1)!, ...deck.at(-1)!.slice(1)] };
}

/** The flank, and the deck up to its ridge: what becomes the wheel cover further back. */
function rearOutside(part: Part, near: boolean): void {
  const { rows, flank, deck } = rearSkin(near);
  // The hollow under the edge is dark, up to where the flank stands upright.
  const hollow = rows.findIndex(([z]) => z <= UPRIGHT);
  part.skin((i, side) => (side === 0 && i < hollow ? 'Trim' : 'Paint'), flank);
  part.skin((_, side) => (side < RIDGE ? 'Paint' : null), deck);
}

/** The V between the ridges. */
function valley(part: Part, near: boolean): void {
  part.skin((_, side) => (side < RIDGE ? null : 'Paint2'), rearSkin(near).deck);
}

function rearInside(part: Part, near: boolean): void {
  const { arch, rows, flank } = rearSkin(near);
  liner(part, arch, () => 0.525, WING.side, WING.hem);
  const back = arch.at(-1)![0] - 0.004;
  part.cap('Trim', [[0.525, 0.14, back], [0.84, 0.14, back], [0.84, 0.45, back], [0.525, 0.45, back]], [0, 0, -1]);
  // The inside of the flank behind the wheel, seen from the rear.
  if (near) part.skin('Trim', flank.slice(rows.findLastIndex(([z]) => z >= REAR.z - ARCH)).map((row) => [row[0]!, row[2]!].map(([x, y, z]): Vec3 => [x - 0.008, y, z])), true);
  part.cap('Trim', [[0.525, 0.1, arch[0]![0]], ...arch.map(([z, y]): Vec3 => [0.525, y, z]), [0.525, 0.1, arch.at(-1)![0]]], [1, 0, 0]);
  // Closes the view under the hem behind the wheel.
  for (const out of [1, -1]) part.cap('Trim', [[0.52, 0.1, -1.9], [0.52, 0.1, -2.25], [0.52, 0.5, -2.25], [0.52, 0.5, -1.9]], [out, 0, 0]);
}

function rear(part: Part, near: boolean): void {
  rearOutside(part, near);
  valley(part, near);
  rearInside(part, near);
  openTail(part, rearSkin(near).last, near, 0.045);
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

/** The bridge from cover to cover. Its ends sink into the covers, but not so far that they show in the wheel arches. */
function bridge(part: Part, end = false): void {
  const sections = ([[0, 0, 0], [0.525, 0.56, 0.05]] as const).map(([lead, trail, back]): Vec3[] => [[lead, 0.665, -1.66 - back], [lead, 0.7, -1.74 - back], [trail, 0.72, -2.2], [trail, 0.685, -2.2]]);
  part.band((side) => (side === 1 ? 'Paint2' : side === 3 ? 'Trim' : 'Paint'), sections[0]!, sections[1]!);
  if (end) part.cap('Trim', sections[1]!, [1, 0, 0]);
}

/** The fin on the cover. */
function fin(part: Part, near: boolean): void {
  const side = (d: number): Vec3[] => [[0.66 + d, 0.74, -1.42], [0.79 + d, 1.04, -2.12], [0.8 + d, 1.05, -2.4], [0.7 + d, 0.8, -2.29], [0.65 + d, 0.66, -2.26]];
  if (near) part.slab('Paint2', side(-0.012), side(0.012));
  else for (const out of [1, -1]) part.cap('Paint2', side(0.012 * out).slice(0, 4), [out, 0, 0]);
}

function body(detail: Detail): Part {
  const near = detail === 'near';
  const half = new Part();
  tub(half, near);
  nose(half, tubRows(near)[0]!);
  frontCover(half, near);
  frontWing(half, near);
  wingRoot(half, near);
  rear(half, near);
  twinHoop(half, near);
  bridge(half);
  fin(half, near);
  floor(half, near);
  if (near) {
    frontArms(half, 0.17);
    mirror(half);
  }
  const whole = half.mirrored();
  driver(whole, detail, DRIVER);
  return whole;
}

export const delta = (detail: Detail): CarNode[] => assemble(body(detail), detail);

/** Where the car comes apart: behind the number plates on the flanks, and behind the wheel arches. The nose comes off at the front of the tub. */
const CUT = { cover: -1.05, tail: -1.95, floor: -1.9 };
/** The dark walls stand this far inside, so that they don't show through the seams. */
const INSET = 0.002;

/**
 * The same near car in pieces, for when it is damaged. `Core` never breaks; the names of the others are in damage.ts.
 * Every piece stays in its place and has the paint it has on the whole car. What a missing piece leaves open is closed with dark walls.
 * The seam between a rear cover and the middle runs along the ridge. So each fin goes with the cover it stands on, and
 * the bridge, which goes with the tail, still rests on the walls of the V when a cover is gone.
 * The `under_` nodes are what was behind a part, only there when it is damaged: those walls, a crash box and a gearbox.
 */
export function deltaParts(): CarNode[] {
  const make = (...builders: ((part: Part) => void)[]) => {
    const part = new Part();
    for (const build of builders) build(part);
    return part;
  };
  const { deck, last } = rearSkin(true);
  const [flankFront, coverSkin] = make((p) => rearOutside(p, true)).cut(2, CUT.cover);
  const [valleyFront, valleyTail] = make((p) => valley(p, true)).cut(2, CUT.tail);
  const [archCover, inside] = make((p) => rearInside(p, true)).cut(0, 0.53);
  const [insideCore, insideTail] = inside.cut(2, CUT.tail);
  const [floorFront, floorTail] = make((p) => floor(p, true)).cut(2, CUT.floor);

  /** Where a rear cover meets the middle of the car, front to rear. */
  const seam = deck.map((row) => row[RIDGE]!);
  const end = seam.at(-1)!;
  /** The end of the car: the part of it on the cover, and the part on the tail. Below the cover its dark wall goes with the tail, or it would hang in the air. */
  const lip = WING.hem(end[2]);
  const [endCover, endTail] = [new Part(), new Part()];
  for (const [material, points] of make((p) => openTail(p, last, true, 0.045)).faces) {
    for (let i = 0; i < points.length; i += 3) {
      const corners = points.slice(i, i + 3) as [Vec3, Vec3, Vec3];
      // The paint is thicker at the ridge, so a straight cut would leave a corner of it on the wrong piece.
      const outside = corners.some(([x]) => x > end[0] + 0.045);
      (outside ? endCover : endTail).wound(material, ...corners);
    }
  }
  const [endUpper, endWall] = endCover.cut(1, lip);

  /** The dark inside of a skin, seen through the gap beside a bent piece. It lies in the skin itself: a wall across the car shows as a hairline when seen edge-on. */
  const lining = (skin: Part) => {
    const dark = new Part();
    for (const points of skin.faces.values()) for (let i = 0; i < points.length; i += 3) dark.wound('Trim', points[i]!, points[i + 2]!, points[i + 1]!);
    return dark;
  };
  /** A dark wall across the car, facing the rear, just inside the outline `edge` (from the outside to the middle), down to `foot`. */
  const across = (part: Part, edge: readonly Vec3[], foot: number) => {
    /** Which way is in, for each stretch of the outline. */
    const ways = edge.slice(1).map(([x, y], i) => {
      const [dx, dy] = [x - edge[i]![0], y - edge[i]![1]];
      const length = Math.hypot(dx, dy);
      return [-dy / length, dx / length] as const;
    });
    const tops = edge.map(([x, y, z], i): Vec3 => {
      const [[ax, ay], [bx, by]] = [ways[Math.max(0, i - 1)]!, ways[Math.min(i, ways.length - 1)]!];
      const inset = INSET / (1 + ax * bx + ay * by);
      return [x + (ax + bx) * inset, y + (ay + by) * inset, z + INSET];
    });
    for (let i = 1; i < tops.length; i++) {
      const [a, b] = [tops[i - 1]!, tops[i]!];
      part.cap('Trim', [[a[0], foot, a[2]], a, b, [b[0], foot, b[2]]], [0, 0, -1]);
    }
  };
  /** The outline a cut left, from the outside to the middle. */
  const outline = (part: Part, z: number) =>
    part
      .cornersAt(2, z)
      .toSorted((a, b) => b[0] - a[0] || a[1] - b[1])
      .filter((p, i, all) => !i || Math.hypot(p[0] - all[i - 1]![0], p[1] - all[i - 1]![1]) > 1e-4);
  const seamAt = (z: number): Vec3 => [REARDECK.ridgeX(z), REARDECK.ridge(z), z];
  /** A dark wall along the car, under the seam. `out`: whether it is seen from the wheel's side or from the middle. */
  const along = (part: Part, from: number, to: number, foot: (z: number) => number, out: 1 | -1) => {
    const tops = [seamAt(from), ...seam.filter(([, , z]) => z < from && z > to), seamAt(to)];
    for (let i = 1; i < tops.length; i++) {
      const [a, b] = [tops[i - 1]!, tops[i]!].map(([x, y, z]): Vec3 => [x, y - INSET, z]) as [Vec3, Vec3];
      part.cap('Trim', [[a[0], foot(a[2]), a[2]], a, b, [b[0], foot(b[2]), b[2]]], [out, 0, 0]);
    }
  };
  /** The lower edge of the rear cover: the wheel arch, or the hem. */
  const arch = (z: number) => (Math.abs(z - REAR.z) < ARCH ? RADIUS + Math.sqrt(ARCH ** 2 - (z - REAR.z) ** 2) : WING.hem(z));
  /** Behind here the tail is open, so its walls show from both sides. */
  const open = end[2] + 0.13;

  // The nose, with the whole front wing, whose end hides in the wheel cover.
  const root = tubRows(true)[0]!;
  const noseSkin = make((p) => nose(p, root));
  const nosePart = make((p) => frontWing(p, true)).add(noseSkin).add(lining(noseSkin));
  nosePart.cap('Trim', [[0.76, 0.085, 2.2], [0.76, 0.113, 2.188], [0.76, 0.24, 1.96], [0.76, 0.195, 1.98]], [1, 0, 0]);

  // The front wheel cover, and the end of its arm, which hides in the tub.
  const coverFront = make((p) => frontCover(p, true));
  coverFront.cap('Trim', [[0.222, 0.42, 1.34], [0.222, 0.4575, 1.23], [0.222, 0.49, 0.9], [0.222, 0.4175, 1.23]], [-1, 0, 0]);

  // The rear wheel cover, with its fin.
  const coverRear = make((p) => fin(p, true)).add(coverSkin).add(archCover).add(endUpper);
  const coverCut = outline(coverSkin, CUT.cover);
  for (const skin of [coverSkin, endUpper, archCover.cut(2, REAR.z - ARCH - INSET)[0]]) coverRear.add(lining(skin));
  // The wall stops behind the wheel. Further back the cover is open, with its lining to see: the thick edge of the V needs that room when the tail hangs to one side.
  for (const out of [1, -1] as const) along(coverRear, CUT.cover, CUT.tail, arch, out); // Also seen from below, under the hem.

  // The tail: the end of the V, the bridge and the diffuser.
  const tail = make((p) => bridge(p, true)).add(valleyTail).add(insideTail).add(endTail).add(endWall).add(floorTail).add(lining(valleyTail));
  const tailCut = outline(valleyTail, CUT.tail);
  along(tail, CUT.tail, open, () => 0.1, 1);
  for (const out of [1, -1] as const) along(tail, open, end[2], () => lip, out);

  const core = make(mirror, (p) => frontArms(p, 0.17), (p) => tub(p, true), (p) => wingRoot(p, true), (p) => twinHoop(p, true));
  core.add(flankFront).add(valleyFront).add(insideCore).add(floorFront);

  // What was behind a damaged part. These are only there when it is damaged, so the dark walls of the core can't show on a whole part of the car.
  const front = root[0]![2];
  const underNose = make((p) => p.slab('Metal', [[0, 0.2, front], [0.1, 0.2, front], [0.1, 0.32, front], [0, 0.32, front]], [[0, 0.19, 1.9], [0.065, 0.19, 1.9], [0.065, 0.27, 1.9], [0, 0.27, 1.9]]));
  underNose.cap('Trim', root.map(([x, y, z]): Vec3 => [x * 0.99, y + (0.27 - y) * 0.01, z - INSET]), [0, 0, 1]);
  // The end of the flank, and the side of the car beside the wheel.
  const underCover = new Part();
  across(underCover, coverCut, WING.hem(CUT.cover));
  along(underCover, CUT.cover + 0.02, CUT.tail, () => 0.1, 1); // From inside the flank, so that no gap is left at its end.
  // The bulkhead, and the gearbox on it with its struts and a rain light on its end.
  const underTail = make((p) => {
    across(p, tailCut, 0.08);
    p.cap('Trim', [[0, 0.045, CUT.floor], [0.5, 0.045, CUT.floor], [0.5, 0.08, CUT.floor], [0, 0.08, CUT.floor]], [0, 0, -1]);
    p.slab('Metal', [[0, 0.15, CUT.tail], [0.15, 0.15, CUT.tail], [0.15, 0.36, CUT.tail], [0, 0.36, CUT.tail]], [[0, 0.17, -2.15], [0.09, 0.17, -2.15], [0.09, 0.31, -2.15], [0, 0.31, -2.15]]);
    p.bar('Metal', [0.4, 0.38, CUT.tail], [0.07, 0.28, -2.12], 0.035, 0.03);
    p.bar('Metal', [0.4, 0.14, CUT.tail], [0.07, 0.2, -2.12], 0.035, 0.03);
    p.cap('Taillight', [[0, 0.2, -2.153], [0.045, 0.2, -2.153], [0.045, 0.28, -2.153], [0, 0.28, -2.153]], [0, 0, -1]);
  });

  const whole = core.mirrored();
  driver(whole, 'near', DRIVER);
  return [
    { name: 'Core', part: whole },
    { name: 'nose', part: nosePart.mirrored() },
    { name: 'coverFL', part: coverFront },
    { name: 'coverFR', part: coverFront.flipped() },
    { name: 'coverRL', part: coverRear },
    { name: 'coverRR', part: coverRear.flipped() },
    { name: 'tail', part: tail.mirrored() },
    { name: 'under_nose', part: underNose.mirrored() },
    { name: 'under_coverRL', part: underCover },
    { name: 'under_coverRR', part: underCover.flipped() },
    { name: 'under_tail', part: underTail.mirrored() },
  ];
}

/**
 * The arrow: a slim flat nose on a front wing that sweeps back and up into the wheel covers, wheel covers that flow into the body,
 * and one long spine from the roll hoop to the tail. No halo and no rear wing: a long screen in front of the driver instead.
 * Built as its left half. The numbers are `[z, value]` along the car, front to rear.
 */
import { ARCH, assemble, curve, type Detail, FRONT, frontArms, type Line, RADIUS, REAR } from './chassis.ts';
import { driver } from './driver.ts';
import { type CarNode, Part, type Vec3 } from './mesh.ts';

const lines = <K extends string>(all: Record<K, Line>) => Object.fromEntries(Object.entries<Line>(all).map(([k, l]) => [k, curve(l)])) as Record<K, (z: number) => number>;

/** The nose and the tub: the underside, the widest place and the flat top. */
const TUB = lines({
  bottom: [[2.4, 0.115], [1.9, 0.14], [1.2, 0.11], [0.6, 0.07], [-0.24, 0.07]],
  waist: [[2.4, 0.15], [2.1, 0.168], [1.5, 0.2], [0.9, 0.27], [0.5, 0.31], [-0.24, 0.32]],
  topX: [[2.4, 0.135], [2.1, 0.15], [1.5, 0.175], [0.9, 0.225], [0.5, 0.255], [-0.24, 0.26]],
  top: [[2.4, 0.185], [2.1, 0.262], [1.5, 0.405], [0.9, 0.545], [0.5, 0.63], [-0.24, 0.67]],
});
const COCKPIT = { front: 0.94, rear: -0.24, floor: 0.42 };

/** The front wheel covers. */
const COVER = lines({
  side: [[2.2, 0.862], [1.92, 0.868], [1.55, 0.873], [1.18, 0.866], [0.82, 0.8]],
  crest: [[2.2, 0.125], [2.06, 0.34], [1.91, 0.56], [1.74, 0.715], [1.52, 0.78], [1.28, 0.745], [1.05, 0.64], [0.82, 0.47]],
  inner: [[2.2, 0.74], [2.06, 0.69], [1.9, 0.6], [1.7, 0.55], [1.2, 0.55], [1.0, 0.61], [0.82, 0.74]],
  hem: [[2.2, 0.08], [1.18, 0.1], [0.82, 0.27]],
});

/** The side pods, which open out into the rear wheel covers. */
const POD = lines({
  tuck: [[0.44, 0.1], [-0.4, 0.13], [-0.8, 0.1], [-1.1, 0]],
  side: [[0.44, 0.61], [0.2, 0.66], [-0.45, 0.66], [-0.7, 0.665], [-0.95, 0.74], [-1.17, 0.835], [-1.55, 0.872], [-1.95, 0.868], [-2.34, 0.82]],
  crest: [[0.44, 0.49], [0.2, 0.53], [-0.45, 0.54], [-0.7, 0.565], [-0.95, 0.64], [-1.2, 0.73], [-1.5, 0.785], [-1.85, 0.755], [-2.1, 0.7], [-2.34, 0.665]],
  inner: [[0.44, 0.44], [-0.45, 0.47], [-0.9, 0.5], [-1.2, 0.53], [-1.9, 0.53], [-2.34, 0.6]],
  valleyX: [[0.44, 0.38], [-0.45, 0.4], [-1.2, 0.47], [-1.9, 0.47], [-2.34, 0.42]],
  valley: [[0.44, 0.5], [0.2, 0.55], [-0.45, 0.54], [-1.0, 0.47], [-1.55, 0.42], [-2.34, 0.4]],
  hem: [[0.44, 0.1], [-1.18, 0.1], [-1.9, 0.16], [-2.34, 0.36]],
});

/** From the roll hoop to the tail. */
const SPINE = lines({
  footX: [[-0.24, 0.345], [-0.6, 0.3], [-1.2, 0.17], [-1.8, 0.1], [-2.34, 0.06]],
  foot: [[-0.24, 0.6], [-0.6, 0.55], [-1.2, 0.47], [-1.8, 0.43], [-2.34, 0.41]],
  shoulderX: [[-0.24, 0.16], [-0.6, 0.12], [-1.2, 0.065], [-1.8, 0.04], [-2.34, 0.022]],
  shoulder: [[-0.24, 0.83], [-0.6, 0.75], [-1.2, 0.625], [-1.8, 0.525], [-2.34, 0.46]],
  crownX: [[-0.24, 0.075], [-0.45, 0.035], [-0.9, 0.018], [-2.34, 0.01]],
  crown: [[-0.24, 1.03], [-0.45, 0.975], [-0.9, 0.84], [-1.5, 0.665], [-2.34, 0.485]],
});

/** Places along the car from `from` to `to`. */
const steps = (from: number, to: number, n: number) => Array.from({ length: n + 1 }, (_, i) => from + ((to - from) * i) / n);

/** One row of bodywork: where it is, and where its bottom edge is. At the ends of an arch there are two rows in one place. */
type Row = [z: number, bottom: number];
function aroundWheel(before: number[], hub: number, after: number[], hem: (z: number) => number, near: boolean): { rows: Row[]; arch: Row[] } {
  const n = near ? 10 : 3;
  const arch = steps(0, Math.PI, n).map((a): Row => [hub + ARCH * Math.cos(a), RADIUS + ARCH * Math.sin(a)]);
  const plain = (z: number): Row => [z, hem(z)];
  return { arch, rows: [...before.map(plain), plain(hub + ARCH), ...arch, plain(hub - ARCH), ...after.map(plain)] };
}

/** The dark inside of a wheel arch, down to the hem. */
function liner(part: Part, arch: Row[], inner: (z: number) => number, side: (z: number) => number, hem: (z: number) => number): void {
  const ends = [arch[0]!, arch.at(-1)!].map(([z]): Row => [z, hem(z)]);
  part.skin('Trim', [ends[0]!, ...arch, ends[1]!].map(([z, y]): Vec3[] => [[side(z), y, z], [inner(z), y, z]]), true);
}

function tub(part: Part, near: boolean): void {
  const at = near ? [2.4, 2.1, 1.75, 1.35, 1.1, COCKPIT.front, 0.62, 0.34, 0.05, COCKPIT.rear] : [2.4, 2.1, COCKPIT.front, COCKPIT.rear];
  const rows = at.map((z): Vec3[] => {
    const [low, high, wide, top] = [TUB.bottom(z), TUB.top(z), TUB.waist(z), TUB.topX(z)];
    return [[0, low, z], [wide * 0.75, low, z], [wide, low + (high - low) * 0.42, z], [(wide + top) / 2 + 0.012, low + (high - low) * 0.8, z], [top, high, z], [0, high, z]];
  });
  part.skin((row, side) => (side === 0 ? 'Trim' : side === 4 && at[row]! <= COCKPIT.front ? null : 'Paint'), rows);
  part.cap('Paint', rows[0]!, [0, 0, 1]);

  // Down into the cockpit.
  const rim = rows.filter((_, i) => at[i]! <= COCKPIT.front).map((r) => r[4]!);
  const floor = rim.map(([x, , z]): Vec3 => [x * 0.9, COCKPIT.floor, z]);
  part.skin('Trim', rim.map((p, i) => [p, floor[i]!]));
  const [first, last] = [rim[0]!, rim.at(-1)!];
  if (near) part.cap('Trim', [first, [0, first[1], first[2]], [0, COCKPIT.floor, first[2]], floor[0]!], [0, 0, -1]);
  part.cap('Trim', [last, [0, last[1], last[2]], [0, COCKPIT.floor, last[2]], floor.at(-1)!], [0, 0, 1]);
  part.skin('Trim', floor.map((p) => [p, [0, p[1], p[2]]]));

  // The screen: a long bubble from the nose up to just above the helmet. It ends ahead of the driver's head (Luke).
  // Its foot follows the bodywork, a little sunk into it, and starts right at the opening: paint seen through it looks like a gap.
  const deck = (z: number): Vec3 => {
    const i = at.findIndex((next) => next <= z);
    const [a, b] = [rows[i - 1]![4]!, rows[i]![4]!];
    const t = (a[2] - z) / (a[2] - b[2]);
    return [a[0] + (b[0] - a[0]) * t - 0.004, a[1] + (b[1] - a[1]) * t - 0.008, z];
  };
  const [tip, second, third, end] = [deck(COCKPIT.front + 0.008), deck(0.62), deck(0.4), deck(0.2)];
  const bubble: Vec3[][] = [
    [tip, [0.13, tip[1], tip[2] + 0.002], [0, tip[1], tip[2] + 0.004]],
    [second, [0.165, 0.73, 0.64], [0, 0.785, 0.66]],
    [third, [0.178, 0.86, 0.4], [0, 0.93, 0.43]],
    [end, [0.18, 0.89, 0.285], [0, 0.97, 0.33]],
  ];
  part.skin('Screen', near ? bubble : [bubble[0]!, bubble[3]!]);
  if (near) {
    // Its dark rear edge, seen from both sides.
    const edge = bubble[3]!;
    const lower = edge.map(([x, y, z]): Vec3 => [x, y - 0.012, z + 0.026]);
    part.skin('Trim', [edge, lower]);
    part.skin('Trim', [edge, lower], true);
  }
}

function frontCover(part: Part, near: boolean): void {
  const { arch, rows } = aroundWheel(near ? [2.2, 2.1, 2.0] : [2.2], FRONT.z, near ? [1.1, 1.0, 0.9, 0.82] : [1.0, 0.82], COVER.hem, near);
  /** The front is swept back towards the outside, along the front wing. */
  const sweep = (x: number, z: number) => z - (Math.max(0, z - FRONT.z - ARCH) / (2.2 - FRONT.z - ARCH)) * 0.45 * (x - 0.7);
  const skin = rows.map(([z, bottom]): Vec3[] => {
    const [side, inner, crest] = [COVER.side(z), COVER.inner(z), Math.max(COVER.crest(z), bottom + 0.03)];
    const edge = Math.max(bottom, crest - 0.055);
    const across: [number, number][] = [[side, bottom], [side, edge], [side - (side - inner) * 0.22, crest], [inner + 0.02, crest - 0.012], [inner, Math.max(bottom, crest - 0.06)], [inner, bottom]];
    return across.filter((_, k) => near || k !== 3).map(([x, y]): Vec3 => [x, y, sweep(x, z)]);
  });
  part.skin('Paint', skin);
  part.cap('Paint', skin[0]!, [0, 0, 1]);
  part.cap('Trim', skin.at(-1)!, [0, 0, -1]);
  liner(part, arch, COVER.inner, COVER.side, COVER.hem);
  // The underside of the tail, which rises to its end.
  part.skin('Trim', skin.slice(rows.findLastIndex(([z]) => z >= FRONT.z - ARCH)).map((row) => [row.at(-1)!, row[0]!]));

  // The shoulder that carries it: it widens towards the nose and runs down along it to the foot of the screen.
  // How far out (its foot runs along the nose, so that is further at the rear), then where its front and its rear edge are.
  const shoulder = [[0.58, 1.66, 0.728, 1.2, 0.728], [0.44, 1.54, 0.67, 1.03, 0.69], [0.3, 1.47, 0.55, 0.84, 0.592], [0.17, 1.47, 0.38, 0.72, 0.53]] as const;
  const blade = (near ? shoulder : [[0.58, 1.66, 0.69, 1.2, 0.66] as const, shoulder[3]]).map(([x, lead, low, trail, high]): Vec3[] => {
    const at = (t: number, dy: number): Vec3 => [x < 0.2 ? x + 0.065 * t : x, low + (high - low) * t + dy, lead + (trail - lead) * t];
    return [at(0, 0), at(0.25, 0.016), at(1, 0), at(0.25, -0.03)];
  });
  part.cap('Paint', blade[0]!, [1, 0, 0]);
  for (let i = 1; i < blade.length; i++) part.band('Paint', blade[i - 1]!, blade[i]!);
}

function frontWing(part: Part, near: boolean): void {
  // It leaves the nose low, reaches its foremost point, then sweeps back and climbs into the wheel cover.
  // How far out, the front edge, the rear edge.
  const at = [[0.12, 2.34, 0.09, 2.06, 0.16], [0.34, 2.395, 0.065, 2.09, 0.135], [0.62, 2.27, 0.08, 1.98, 0.24], [0.78, 2.17, 0.1, 1.9, 0.44]] as const;
  const section = at.filter((_, i) => near || i !== 2).map(([x, lead, low, trail, high]): Vec3[] => [[x, low, lead], [x, low + 0.03, lead - 0.012], [x, high, trail], [x, high - 0.05, trail + 0.02]]);
  for (let i = 1; i < section.length; i++) part.band((side) => (side === 1 ? 'Paint' : side === 0 ? 'Paint2' : 'Trim'), section[i - 1]!, section[i]!);
  if (near) part.cap('Trim', section[0]!, [-1, 0, 0]);
}

function pods(part: Part, near: boolean): void {
  const before = near ? [0.44, 0.32, 0.2, -0.45, -0.62, -0.78, -0.94, -1.08] : [0.44, -0.45, -0.85];
  const { arch, rows } = aroundWheel(before, REAR.z, near ? [-2.02, -2.12, -2.23, -2.34] : [-2.34], POD.hem, near);
  /** The ends of the covers reach further back than the middle. */
  const sweep = (x: number, z: number) => z + (Math.max(0, REAR.z - ARCH - z) / (2.34 + REAR.z - ARCH)) * (0.1 - 0.169 * (x / 0.87));
  const skin = rows.map(([z, bottom]): Vec3[] => {
    const [side, crest] = [POD.side(z), POD.crest(z)];
    const edge = Math.max(bottom, crest - 0.05);
    const across: [number, number][] = [
      [side - POD.tuck(z), bottom],
      [side, Math.min(edge, Math.max(bottom, 0.28))],
      [side, edge],
      [side - 0.075, crest],
      [POD.inner(z), crest - 0.004],
      [POD.valleyX(z), POD.valley(z)],
      [Math.min(POD.valleyX(z), SPINE.footX(Math.min(z, COCKPIT.rear))) - 0.03, POD.valley(z) + 0.01],
    ];
    return across.filter((_, k) => near || k !== 1).map(([x, y]): Vec3 => [x, y, sweep(x, z)]);
  });
  // The openings in the deck beside the spine, behind the wheels.
  part.skin((row, side) => (near && side === 4 && rows[row]![0] <= -1.7 && rows[row + 1]![0] >= -2.3 ? 'Trim' : 'Paint'), skin);
  liner(part, arch, () => 0.525, POD.side, POD.hem);
  // Seen from behind, under the hem: the back of the arch.
  const back = arch.at(-1)![0] - 0.004;
  if (near) part.cap('Trim', [[0.525, 0.16, back], [0.86, 0.16, back], [0.86, 0.45, back], [0.525, 0.45, back]], [0, 0, -1]);
  // The inside of the outer wall behind the wheel, seen from the other side of the car.
  if (near) part.skin('Trim', skin.slice(rows.findLastIndex(([z]) => z >= REAR.z - ARCH)).map((row) => [row[0]!, row[2]!].map(([x, y, z]): Vec3 => [x - 0.008, y, z])), true);
  const wall = arch.map(([z, y]): Vec3 => [0.525, y, z]);
  part.cap('Trim', [[0.525, 0.1, wall[0]![2]], ...wall, [0.525, 0.1, wall.at(-1)![2]]], [1, 0, 0]);

  // The inlet: a painted lip, then a dark hole.
  const mouth = [...skin[0]!.slice(0, -1), [0.3, 0.5, 0.44], [0.3, 0.1, 0.44]] as Vec3[];
  if (near) {
    const inner = mouth.map(([x, y, z]): Vec3 => [0.47 + (x - 0.47) * 0.84, 0.31 + (y - 0.31) * 0.84, z - 0.01]);
    mouth.forEach((p, i) => part.cap('Paint', [p, mouth[(i + 1) % mouth.length]!, inner[(i + 1) % inner.length]!, inner[i]!], [0, 0, 1]));
    const end = inner.map(([x, y]): Vec3 => [x, y, 0.24]);
    part.band('Trim', inner, end, true);
    part.cap('Trim', end, [0, 0, 1]);
  } else part.cap('Trim', mouth, [0, 0, 1]);

  // The back is open under a painted edge all the way round: a dark wall, set deeper.
  const edge = skin.at(-1)!.map((p, i, all): Vec3 => (i === all.length - 1 ? [0, p[1], p[2]] : p));
  const outside = near ? 2 : 1;
  const under = edge.map(([x, y, z], i): Vec3 => [x * 0.97, i < outside ? y : y - 0.045, z]);
  const deep = near ? under.map(([x, y, z]): Vec3 => [x, y, z + 0.13]) : under;
  part.skin('Paint', [edge, under]);
  part.skin('Trim', [under, deep]);
  part.skin('Trim', [deep, deep.map(([x, , z]): Vec3 => [x, near ? 0.1 : 0.2, z])]);
  // Its other side, seen from the front under the hem.
  const behind = [deep[1]!, deep.at(-2)!].map(([x, , z]): Vec3 => [x, 0.4, z + 0.004]);
  if (near) part.cap('Trim', [...behind, ...behind.toReversed().map(([x, , z]): Vec3 => [x, 0.1, z])], [0, 0, 1]);
}

function spine(part: Part, near: boolean): void {
  const at = near ? [-0.24, -0.34, -0.5, -0.75, -1.05, -1.4, -1.8, -2.24] : [-0.24, -1.1, -2.24];
  const rows = at.map((z): Vec3[] => [
    [SPINE.footX(z), SPINE.foot(z) - 0.05, z],
    [SPINE.shoulderX(z), SPINE.shoulder(z), z],
    [SPINE.crownX(z), SPINE.crown(z), z],
    [0, SPINE.crown(z) + 0.012, z],
  ]);
  part.skin((_, side) => (side === 0 ? 'Paint' : 'Paint2'), rows);
  const back = rows.at(-1)!;
  part.cap('Paint2', [...back, [0, 0.35, back[0]![2]]], [0, 0, -1]);

  // The roll hoop: a bright frame round a dark opening, on top of the headrest.
  const [foot, shoulder, crown, top] = rows[0]! as [Vec3, Vec3, Vec3, Vec3];
  part.cap('Trim', [foot, shoulder, [0, shoulder[1], shoulder[2]], [0, foot[1], foot[2]]], [0, 0, 1]);
  if (!near) return part.cap('Metal', [shoulder, crown, top, [0, shoulder[1], shoulder[2]]], [0, 0, 1]);
  const [z, front] = [shoulder[2], shoulder[2] + 0.045];
  const outside: Vec3[] = [shoulder, crown, top];
  const hole: Vec3[] = [[0.11, 0.83, z], [0.045, 0.995, z], [0, 1.0, z]];
  const forward = (points: Vec3[]) => points.map(([x, y]): Vec3 => [x, y, front]);
  part.skin('Metal', [forward(outside), outside]);
  part.skin('Metal', [forward(hole), forward(outside)]);
  part.skin('Trim', [forward(hole), hole], true);
  part.cap('Trim', [...hole, [0, 0.83, z]], [0, 0, 1]);
  for (const [y, up] of [[0.833, 1], [0.83, -1]] as const) part.cap('Metal', [[0.16, y, z], [0.16, y, front], [0, y, front], [0, y, z]], [0, up, 0]);
}

function floor(part: Part, near: boolean): void {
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

function body(detail: Detail): Part {
  const near = detail === 'near';
  const half = new Part();
  tub(half, near);
  frontCover(half, near);
  frontWing(half, near);
  pods(half, near);
  spine(half, near);
  floor(half, near);
  if (near) {
    frontArms(half, 0.13);
    // Mirrors.
    half.bar('Trim', [0.27, 0.62, 0.42], [0.39, 0.715, 0.4], 0.035, 0.016);
    half.box('Paint2', [0.43, 0.73, 0.4], [0.14, 0.07, 0.06]);
    half.cap('Metal', [[0.37, 0.7, 0.368], [0.37, 0.76, 0.368], [0.49, 0.76, 0.368], [0.49, 0.7, 0.368]], [0, 0, -1]);
  }
  const whole = half.mirrored();
  driver(whole, detail, { x: 0, y: 0.81, z: 0.05 });
  return whole;
}

export const arrow = (detail: Detail): CarNode[] => assemble(body(detail), detail);

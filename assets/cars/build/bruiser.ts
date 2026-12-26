/**
 * The bruiser: a wide flat nose with a blunt end over a full-width front wing, low wheel covers, boxy side pods cut away underneath, a halo,
 * and one big rear wing on end plates that stand on the rear covers.
 * Built as its left half. The numbers are `[z, value]` along the car, front to rear.
 */
import { aroundWheel, cockpit, engineCover, floor, halo, liner, lines, mirror, openTail } from './bodywork.ts';
import { ARCH, assemble, type Detail, FRONT, frontArms, REAR } from './chassis.ts';
import { driver } from './driver.ts';
import { type CarNode, Part, type Vec3 } from './mesh.ts';

const TUB = lines({
  bottom: [[2.3, 0.145], [1.9, 0.155], [1.2, 0.11], [0.6, 0.07], [-0.24, 0.07]],
  waist: [[2.3, 0.27], [1.9, 0.28], [1.2, 0.295], [0.5, 0.32], [-0.24, 0.33]],
  topX: [[2.3, 0.23], [1.9, 0.235], [1.2, 0.24], [0.5, 0.255], [-0.24, 0.26]],
  top: [[2.3, 0.245], [1.9, 0.325], [1.5, 0.415], [0.9, 0.573], [0.62, 0.632], [0.5, 0.642], [-0.24, 0.67]],
});
const COCKPIT = { front: 0.62, rear: -0.24 };

/** The front wheel covers: low over the tire, with a wide slope along the outer edge, and pointed behind it. */
const COVER = lines({
  side: [[2.25, 0.855], [1.93, 0.87], [1.55, 0.874], [1.17, 0.868], [0.8, 0.8]],
  crest: [[2.25, 0.2], [2.08, 0.43], [1.9, 0.625], [1.74, 0.72], [1.55, 0.742], [1.32, 0.72], [1.1, 0.61], [0.8, 0.4]],
  inner: [[2.25, 0.74], [1.9, 0.6], [1.7, 0.575], [1.2, 0.575], [0.8, 0.7]],
  hem: [[2.25, 0.08], [1.18, 0.1], [0.8, 0.3]],
});

/** The side pods: flat boxes that lean in towards the rear and are cut away underneath. Each ends square, then comes a dark gap before the rear wheel cover. */
const BOX = { front: 0.46, rear: -0.82, top: 0.56, low: 0.3, cut: 0.27, side: (z: number) => 0.79 - 0.07 * (0.46 - z) };
const GAP = { rear: -0.9, side: 0.6 };
/** The front of a pod leans back towards its foot. */
const rake = (y: number) => 0.45 * (y - BOX.top);

/** The rear wheel covers, behind the gap. */
const POD = lines({
  side: [[GAP.rear, 0.725], [-1.05, 0.79], [-1.2, 0.85], [-1.55, 0.873], [-2.22, 0.845]],
  crest: [[GAP.rear, 0.575], [-1.05, 0.625], [-1.25, 0.71], [-1.55, 0.745], [-1.85, 0.725], [-2.22, 0.64]],
  inner: [[0.5, 0.44], [-0.6, 0.45], [-1.1, 0.51], [-1.95, 0.52], [-2.22, 0.58]],
  valley: [[0.5, 0.558], [-0.6, 0.54], [-1.0, 0.49], [-1.6, 0.42], [-2.22, 0.4]],
  hem: [[0.5, 0.1], [-0.82, 0.12], [GAP.rear, 0.24], [-1.18, 0.12], [-2.0, 0.16], [-2.22, 0.34]],
});

/** From the roll hoop to the tail. */
const ENGINE = lines({
  footX: [[-0.24, 0.36], [-0.8, 0.29], [-1.4, 0.19], [-2.1, 0.12]],
  foot: [[-0.24, 0.58], [-0.8, 0.55], [-1.4, 0.47], [-2.1, 0.43]],
  shoulderX: [[-0.24, 0.265], [-0.5, 0.18], [-0.8, 0.14], [-1.4, 0.09], [-2.1, 0.06]],
  shoulder: [[-0.24, 0.83], [-0.8, 0.735], [-1.4, 0.6], [-2.1, 0.49]],
  crownX: [[-0.24, 0.12], [-0.8, 0.07], [-1.4, 0.045], [-2.1, 0.03]],
  crown: [[-0.24, 1.03], [-0.5, 0.985], [-0.9, 0.85], [-1.4, 0.68], [-2.1, 0.525]],
});

function tub(part: Part, near: boolean): void {
  const at = near ? [2.3, 2.1, 1.8, 1.35, 1.1, 0.85, COCKPIT.front, 0.34, 0.05, COCKPIT.rear] : [2.3, COCKPIT.front, COCKPIT.rear];
  const row = (z: number): Vec3[] => {
    const [low, high, wide, top] = [TUB.bottom(z), TUB.top(z), TUB.waist(z), TUB.topX(z)];
    return [[0, low, z], [wide * 0.85, low, z], [wide, low + (high - low) * 0.35, z], [wide, high - 0.045, z], [top, high, z], [0, high, z]];
  };
  const rows = at.map(row);
  part.skin((i, side) => (side === 0 ? 'Trim' : side === 4 && at[i]! <= COCKPIT.front ? null : 'Paint'), rows);
  cockpit(part, rows.filter((_, i) => at[i]! <= COCKPIT.front).map((r) => r[4]!), true);

  // The blunt face, a little smaller than the row behind it, with a dark mouth from side to side.
  if (!near) return part.cap('Paint', rows[0]!, [0, 0, 1]);
  const face = rows[0]!.map(([x, y, z]): Vec3 => [x * 0.92, 0.19 + (y - 0.19) * 0.72, z + 0.05]);
  part.skin('Paint', [face, rows[0]!]);
  part.cap('Paint', face, [0, 0, 1]);
  part.cap('Trim', [[0, 0.168, 2.354], [0.19, 0.168, 2.354], [0.212, 0.196, 2.354], [0, 0.196, 2.354]], [0, 0, 1]);
}

function frontCover(part: Part, near: boolean): void {
  const { arch, rows } = aroundWheel(near ? [2.25, 2.1, 1.98] : [2.25], FRONT.z, near ? [1.08, 0.95, 0.8] : [0.8], COVER.hem, near);
  const skin = rows.map(([z, bottom]): Vec3[] => {
    const [side, inner, crest] = [COVER.side(z), COVER.inner(z), COVER.crest(z)];
    const edge = Math.max(bottom, crest - 0.075);
    return [[side, bottom, z], [side, edge, z], [side - (side - inner) * 0.38, Math.max(bottom, crest), z], [inner, Math.max(bottom, crest - 0.02), z], [inner, bottom, z]];
  });
  part.skin('Paint', skin);
  part.cap('Paint', skin[0]!, [0, 0, 1]);
  part.cap('Paint', skin.at(-1)!, [0, 0, -1]);
  liner(part, arch, COVER.inner, COVER.side, COVER.hem);
  part.skin('Trim', skin.slice(rows.findLastIndex(([z]) => z >= FRONT.z - ARCH)).map((row) => [row.at(-1)!, row[0]!]));

  // A flat, square beam carries it.
  const beam = [[0.22, -0.24], [0.59, 0]].map(([x, dy]): Vec3[] => ([[0.655, 1.34], [0.68, 1.3], [0.62, 1.14], [0.595, 1.16]] as const).map(([y, z]) => [x!, y + dy!, z]));
  part.band('Paint', beam[0]!, beam[1]!);
}

function frontWing(part: Part, near: boolean): void {
  // One plank across the whole car, a second one above it on either side of the nose.
  const plank = (material: string, x0: number, x1: number, lead: number, trail: number, y: number, rise: number) => {
    const at = (x: number): Vec3[] => [[x, y, lead], [x, y + 0.03, lead - 0.015], [x, y + rise, trail], [x, y + rise - 0.03, trail + 0.01]];
    part.band((side) => (side === 0 ? 'Paint2' : side === 1 ? material : 'Trim'), at(x0), at(x1));
    part.cap(material, at(x1), [1, 0, 0]);
  };
  plank('Paint', 0, 0.86, 2.4, 2.12, 0.07, 0.05);
  if (near) plank('Paint2', 0.25, 0.76, 2.2, 2.04, 0.165, 0.07);
}

function pods(part: Part, near: boolean): void {
  const { arch, rows } = aroundWheel(near ? [GAP.rear, -1.06] : [GAP.rear], REAR.z, near ? [-2.02, -2.12, -2.22] : [-2.22], POD.hem, near);
  /** `low` is where the side starts, above the cut-away part. */
  const across = (z: number, bottom: number, side: number, crest: number, tuck = 0, low = bottom): Vec3[] => {
    const edge = Math.max(bottom, crest - (tuck ? 0.03 : 0.065));
    return ([
      [side - tuck, bottom, z],
      [side, Math.min(edge, low), z],
      [side, edge, z],
      [side - (tuck ? 0.035 : 0.09), crest, z],
      [POD.inner(z), crest - (tuck ? 0 : 0.012), z],
      [POD.inner(z) - 0.03, POD.valley(z), z],
      [Math.min(POD.inner(z) - 0.03, ENGINE.footX(Math.min(z, COCKPIT.rear))) - 0.08, POD.valley(z) + 0.01, z],
    ] as Vec3[]).filter((_, k) => near || k !== 3);
  };
  // Two rows in one place make a square corner.
  const box = [
    ...(near ? [BOX.front, -0.2, BOX.rear] : [BOX.front, BOX.rear]).map((z) =>
      across(z, POD.hem(z), BOX.side(z), BOX.top, BOX.cut, BOX.low).map(([x, y, at]): Vec3 => [x, y, z === BOX.front ? at + rake(y) : at]),
    ),
    ...(near ? [BOX.rear, GAP.rear] : []).map((z) => across(z, POD.hem(z), GAP.side, BOX.top - 0.012, 0.17, BOX.low)),
  ];
  const covers = rows.map(([z, bottom]) => across(z, bottom, POD.side(z), POD.crest(z)));
  const skin = [...box, ...covers];
  // Dark: the cut-away part under the box, and the bottom of the gap (after the box's third row and its square end).
  part.skin((row, side) => (side === 0 && row < (near ? 3 : 1)) || (near && row === 3 && side < 2) ? 'Trim' : 'Paint', skin);
  // Three slots across the flat top, to let the heat out.
  if (near) for (const z of [-0.45, -0.56, -0.67]) part.cap('Trim', [[0.48, BOX.top + 0.002, z], [0.64, BOX.top + 0.002, z - 0.03], [0.64, BOX.top + 0.002, z - 0.07], [0.48, BOX.top + 0.002, z - 0.04]], [0, 1, 0]);
  liner(part, arch, () => 0.525, POD.side, POD.hem);
  const back = arch.at(-1)![0] - 0.004;
  if (near) {
    part.cap('Trim', [[0.525, 0.16, back], [0.86, 0.16, back], [0.86, 0.45, back], [0.525, 0.45, back]], [0, 0, -1]);
    part.skin('Trim', covers.slice(rows.findLastIndex(([z]) => z >= REAR.z - ARCH)).map((row) => [row[0]!, row[2]!].map(([x, y, z]): Vec3 => [x - 0.008, y, z])), true);
  }
  part.cap('Trim', [[0.525, 0.1, arch[0]![0]], ...arch.map(([z, y]): Vec3 => [0.525, y, z]), [0.525, 0.1, arch.at(-1)![0]]], [1, 0, 0]);

  // Dark walls in front of the wheel, seen under the raised front edge of the cover.
  if (near) {
    const wheel = arch[0]![0];
    part.cap('Trim', [[0.5, 0.08, BOX.rear], [0.5, 0.5, BOX.rear], [0.5, 0.5, wheel], [0.5, 0.08, wheel]], [1, 0, 0]);
    part.cap('Trim', [[0.5, 0.08, wheel + 0.004], [0.845, 0.12, wheel + 0.004], [0.845, 0.4, wheel + 0.004], [0.5, 0.4, wheel + 0.004]], [0, 0, 1]);
  }

  // The inlet: a wide, low hole in a painted frame, above the cut-away part.
  const at = (x: number, y: number, back = 0): Vec3 => [x, y, BOX.front + rake(y) - back];
  const side = BOX.side(BOX.front);
  if (near) {
    const hole = (back: number) => [at(side - 0.035, 0.325, back), at(side - 0.035, 0.515, back), at(0.37, 0.515, back), at(0.41, 0.325, back)];
    const outline = [at(side, BOX.low), at(side, BOX.top - 0.03), at(0.3, BOX.top - 0.02), at(0.3, BOX.low)];
    outline.forEach((p, i) => part.cap('Paint', [p, outline[(i + 1) % 4]!, hole(0)[(i + 1) % 4]!, hole(0)[i]!], [0, 0, 1]));
    part.cap('Paint', [outline[1]!, at(side - 0.035, BOX.top), at(POD.inner(BOX.front), BOX.top), outline[2]!], [0, 0, 1]);
    part.band('Trim', hole(0), hole(0.24), true);
    part.cap('Trim', hole(0.24), [0, 0, 1]);
    part.cap('Trim', [outline[0]!, at(side - BOX.cut, 0.1), at(0.3, 0.1), outline[3]!], [0, 0, 1]);
  } else part.cap('Trim', [...skin[0]!.slice(0, -2), at(0.3, BOX.top - 0.02), at(0.3, 0.1)], [0, 0, 1]);
  openTail(part, skin.at(-1)!, near, 0.045);
}

function rearWing(part: Part, near: boolean): void {
  // Across the car on end plates.
  const blade = (material: string, lead: number, trail: number, low: number, high: number, x: number) => {
    const at = (x: number): Vec3[] => [[x, low, lead], [x, low + 0.035, lead - 0.06], [x, high, trail], [x, high - 0.02, trail + 0.01]];
    part.band(material, at(0), at(x));
  };
  blade('Paint', -1.98, -2.27, 0.955, 1.0, 0.8);
  if (near) blade('Paint2', -2.25, -2.39, 1.0, 1.078, 0.8);
  const plate = [[-1.86, 0.69], [-1.95, 0.9], [-2.02, 1.02], [-2.12, 1.09], [-2.4, 1.09], [-2.4, 0.94], [-2.13, 0.64]] as const;
  if (near) part.plate('Paint', 0.81, 0.024, plate);
  else for (const [x, out] of [[0.822, 1], [0.798, -1]] as const) part.cap('Paint', plate.filter((_, i) => i !== 1 && i !== 2 && i !== 5).map(([z, y]): Vec3 => [x, y, z]), [out, 0, 0]);
}

function body(detail: Detail): Part {
  const near = detail === 'near';
  const half = new Part();
  tub(half, near);
  frontCover(half, near);
  frontWing(half, near);
  pods(half, near);
  engineCover(half, ENGINE, near, near ? [-0.24, -0.5, -0.8, -1.15, -1.6, -2.21] : [-0.24, -2.21]);
  rearWing(half, near);
  floor(half, near);
  halo(half, near);
  if (near) {
    frontArms(half, 0.26);
    mirror(half);
  }
  const whole = half.mirrored();
  driver(whole, detail, { x: 0, y: 0.81, z: 0.05 });
  return whole;
}

export const bruiser = (detail: Detail): CarNode[] => assemble(body(detail), detail);

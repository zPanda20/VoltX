/**
 * The bruiser: a wide blunt nose over a full-width front wing, square wheel covers, side pods like boxes, a halo,
 * and one big rear wing on end plates that stand on the rear covers.
 * Built as its left half. The numbers are `[z, value]` along the car, front to rear.
 */
import { aroundWheel, cockpit, engineCover, floor, halo, liner, lines, mirror, openTail } from './bodywork.ts';
import { ARCH, assemble, type Detail, FRONT, frontArms, REAR } from './chassis.ts';
import { driver } from './driver.ts';
import { type CarNode, Part, type Vec3 } from './mesh.ts';

const TUB = lines({
  bottom: [[2.3, 0.16], [1.9, 0.16], [1.2, 0.11], [0.6, 0.07], [-0.24, 0.07]],
  waist: [[2.3, 0.315], [1.9, 0.325], [1.2, 0.33], [0.5, 0.33], [-0.24, 0.33]],
  topX: [[2.3, 0.265], [1.9, 0.275], [1.2, 0.275], [0.5, 0.265], [-0.24, 0.26]],
  top: [[2.3, 0.385], [2.1, 0.43], [1.5, 0.515], [0.9, 0.595], [0.5, 0.645], [-0.24, 0.67]],
});
const COCKPIT = { front: 0.62, rear: -0.24 };

/** The front wheel covers. */
const COVER = lines({
  side: [[2.25, 0.86], [1.93, 0.873], [1.55, 0.874], [1.17, 0.873], [0.74, 0.83]],
  crest: [[2.25, 0.44], [2.1, 0.6], [1.93, 0.725], [1.8, 0.76], [1.55, 0.765], [1.25, 0.755], [1.0, 0.69], [0.74, 0.6]],
  inner: [[2.25, 0.7], [1.9, 0.56], [1.2, 0.55], [0.74, 0.64]],
  hem: [[2.25, 0.08], [1.18, 0.1], [0.74, 0.12]],
});

/** The side pods: flat boxes as wide as the car. Each ends square, then comes a dark gap, then the upright front of the rear wheel cover. */
const BOX = { front: 0.5, rear: -0.82, side: 0.855, top: 0.615 };
const GAP = { rear: -0.93, side: 0.7 };

/** The rear wheel covers, behind the gap. */
const POD = lines({
  side: [[GAP.rear, 0.862], [-1.2, 0.87], [-1.55, 0.873], [-2.22, 0.86]],
  crest: [[GAP.rear, 0.715], [-1.2, 0.757], [-1.55, 0.765], [-1.9, 0.76], [-2.22, 0.73]],
  inner: [[0.5, 0.42], [-0.6, 0.45], [-1.1, 0.52], [-1.95, 0.52], [-2.22, 0.54]],
  valley: [[0.5, 0.605], [-0.6, 0.6], [-1.0, 0.53], [-1.6, 0.44], [-2.22, 0.42]],
  hem: [[0.5, 0.1], [-1.18, 0.1], [-2.0, 0.13], [-2.22, 0.24]],
});

/** From the roll hoop to the tail. */
const ENGINE = lines({
  footX: [[-0.24, 0.37], [-0.8, 0.34], [-1.4, 0.25], [-2.1, 0.16]],
  foot: [[-0.24, 0.6], [-0.8, 0.57], [-1.4, 0.49], [-2.1, 0.45]],
  shoulderX: [[-0.24, 0.265], [-0.8, 0.2], [-1.4, 0.13], [-2.1, 0.09]],
  shoulder: [[-0.24, 0.83], [-0.8, 0.77], [-1.4, 0.64], [-2.1, 0.52]],
  crownX: [[-0.24, 0.13], [-0.8, 0.1], [-1.4, 0.07], [-2.1, 0.05]],
  crown: [[-0.24, 1.03], [-0.5, 1.0], [-0.9, 0.87], [-1.4, 0.7], [-2.1, 0.55]],
});

function tub(part: Part, near: boolean): void {
  const at = near ? [2.3, 2.1, 1.8, 1.35, 1.1, 0.85, COCKPIT.front, 0.34, 0.05, COCKPIT.rear] : [2.3, COCKPIT.front, COCKPIT.rear];
  const row = (z: number): Vec3[] => {
    const [low, high, wide, top] = [TUB.bottom(z), TUB.top(z), TUB.waist(z), TUB.topX(z)];
    return [[0, low, z], [wide * 0.85, low, z], [wide, low + 0.05, z], [wide, high - 0.05, z], [top, high, z], [0, high, z]];
  };
  const rows = at.map(row);
  part.skin((i, side) => (side === 0 ? 'Trim' : side === 4 && at[i]! <= COCKPIT.front ? null : 'Paint'), rows);
  cockpit(part, rows.filter((_, i) => at[i]! <= COCKPIT.front).map((r) => r[4]!), true);

  // The blunt face, a little smaller than the row behind it, with a dark mouth from side to side.
  if (!near) return part.cap('Paint', rows[0]!, [0, 0, 1]);
  const face = rows[0]!.map(([x, y, z]): Vec3 => [x * 0.92, 0.26 + (y - 0.26) * 0.78, z + 0.05]);
  part.skin('Paint', [face, rows[0]!]);
  part.cap('Paint', face, [0, 0, 1]);
  part.cap('Trim', [[0, 0.2, 2.354], [0.22, 0.2, 2.354], [0.25, 0.265, 2.354], [0, 0.265, 2.354]], [0, 0, 1]);
}

function frontCover(part: Part, near: boolean): void {
  const { arch, rows } = aroundWheel(near ? [2.25, 2.1, 1.98] : [2.25], FRONT.z, near ? [1.1, 0.95, 0.74] : [0.74], COVER.hem, near);
  const skin = rows.map(([z, bottom]): Vec3[] => {
    const [side, inner, crest] = [COVER.side(z), COVER.inner(z), COVER.crest(z)];
    return [[side, bottom, z], [side, crest - 0.03, z], [side - 0.04, crest, z], [inner, crest, z], [inner, bottom, z]];
  });
  part.skin('Paint', skin);
  part.cap('Paint', skin[0]!, [0, 0, 1]);
  part.cap('Paint', skin.at(-1)!, [0, 0, -1]);
  liner(part, arch, COVER.inner, COVER.side, COVER.hem);
  part.skin('Trim', skin.slice(rows.findLastIndex(([z]) => z >= FRONT.z - ARCH)).map((row) => [row.at(-1)!, row[0]!]));

  // A flat, square beam carries it.
  const beam = [[0.25, 0.48], [0.62, 0.66]].map(([x, y]): Vec3[] => [[x!, y!, 1.42], [x!, y! + 0.03, 1.36], [x!, y! + 0.035, 1.04], [x!, y! - 0.02, 1.0]]);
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
  if (near) plank('Paint2', 0.3, 0.74, 2.24, 2.04, 0.2, 0.1);
}

function pods(part: Part, near: boolean): void {
  const { arch, rows } = aroundWheel(near ? [GAP.rear, -1.06] : [GAP.rear], REAR.z, near ? [-2.02, -2.12, -2.22] : [-2.22], POD.hem, near);
  const across = (z: number, bottom: number, side: number, crest: number, tuck: number): Vec3[] =>
    ([
      [side - tuck, bottom, z],
      [side, Math.min(crest - 0.03, tuck ? bottom + 0.05 : bottom), z],
      [side, crest - 0.03, z],
      [side - 0.04, crest, z],
      [POD.inner(z), crest, z],
      [POD.inner(z) - 0.03, POD.valley(z), z],
      [Math.min(POD.inner(z) - 0.03, ENGINE.footX(Math.min(z, COCKPIT.rear))) - 0.08, POD.valley(z) + 0.01, z],
    ] as Vec3[]).filter((_, k) => near || k !== 1);
  // Two rows in one place make a square corner.
  const box = [
    ...(near ? [BOX.front, -0.2, BOX.rear] : [BOX.front, BOX.rear]).map((z) => across(z, POD.hem(z), BOX.side, BOX.top, 0.12)),
    ...(near ? [BOX.rear, GAP.rear] : []).map((z) => across(z, POD.hem(z), GAP.side, BOX.top, 0)),
  ];
  const covers = rows.map(([z, bottom]) => across(z, bottom, POD.side(z), POD.crest(z), 0));
  const skin = [...box, ...covers];
  // Dark: the sill under the box, and the bottom of the gap (after the box's third row and its square end).
  part.skin((row, side) => (near && ((row < 3 && side === 0) || (row === 3 && side < 2)) ? 'Trim' : 'Paint'), skin);
  // Three slots across the flat top, to let the heat out.
  if (near) for (const z of [-0.45, -0.56, -0.67]) part.cap('Trim', [[0.5, BOX.top + 0.002, z], [0.77, BOX.top + 0.002, z], [0.77, BOX.top + 0.002, z - 0.055], [0.5, BOX.top + 0.002, z - 0.055]], [0, 1, 0]);
  liner(part, arch, () => 0.525, POD.side, POD.hem);
  const back = arch.at(-1)![0] - 0.004;
  if (near) {
    part.cap('Trim', [[0.525, 0.13, back], [0.86, 0.13, back], [0.86, 0.45, back], [0.525, 0.45, back]], [0, 0, -1]);
    part.skin('Trim', covers.slice(rows.findLastIndex(([z]) => z >= REAR.z - ARCH)).map((row) => [row[0]!, row[2]!].map(([x, y, z]): Vec3 => [x - 0.008, y, z])), true);
  }
  part.cap('Trim', [[0.525, 0.1, arch[0]![0]], ...arch.map(([z, y]): Vec3 => [0.525, y, z]), [0.525, 0.1, arch.at(-1)![0]]], [1, 0, 0]);

  // The inlet: a square hole in a painted frame, split by a flat bar.
  const z = BOX.front;
  const mouth: Vec3[] = [...skin[0]!.slice(0, -2), [0.3, BOX.top - 0.005, z], [0.3, 0.1, z]];
  if (near) {
    const hole = (at: number): Vec3[] => [[0.79, 0.19, at], [0.79, 0.545, at], [0.37, 0.545, at], [0.37, 0.19, at]];
    // The frame: the four sides between the mouth's outline and the hole.
    const outline: Vec3[] = [[BOX.side, 0.15, z], [BOX.side, BOX.top - 0.03, z], [0.3, BOX.top - 0.005, z], [0.3, 0.1, z]];
    outline.forEach((p, i) => part.cap('Paint', [p, outline[(i + 1) % 4]!, hole(z)[(i + 1) % 4]!, hole(z)[i]!], [0, 0, 1]));
    part.cap('Paint', [outline[0]!, [BOX.side - 0.12, 0.1, z], outline[3]!], [0, 0, 1]);
    part.cap('Paint', [outline[1]!, [BOX.side - 0.04, BOX.top, z], [POD.inner(z), BOX.top, z], outline[2]!], [0, 0, 1]);
    part.band('Trim', hole(z), hole(0.24), true);
    part.cap('Trim', hole(0.24), [0, 0, 1]);
    part.cap('Paint2', [[0.37, 0.35, z - 0.03], [0.79, 0.35, z - 0.03], [0.79, 0.385, z - 0.03], [0.37, 0.385, z - 0.03]], [0, 0, 1]);
    part.cap('Paint2', [[0.37, 0.385, z - 0.03], [0.79, 0.385, z - 0.03], [0.79, 0.385, z - 0.12], [0.37, 0.385, z - 0.12]], [0, 1, 0]);
  } else part.cap('Trim', mouth, [0, 0, 1]);
  openTail(part, skin.at(-1)!, near, 0.045);
}

function rearWing(part: Part, near: boolean): void {
  // Across the car on end plates.
  const blade = (material: string, lead: number, trail: number, low: number, high: number, x: number) => {
    const at = (x: number): Vec3[] => [[x, low, lead], [x, low + 0.035, lead - 0.06], [x, high, trail], [x, high - 0.02, trail + 0.01]];
    part.band(material, at(0), at(x));
  };
  blade('Paint', -1.9, -2.25, 0.94, 0.995, 0.8);
  if (near) blade('Paint2', -2.22, -2.39, 0.99, 1.08, 0.8);
  const plate = [[-1.62, 0.74], [-1.78, 0.97], [-1.94, 1.09], [-2.4, 1.09], [-2.4, 0.86], [-2.2, 0.71]] as const;
  if (near) part.plate('Paint', 0.81, 0.024, plate);
  else for (const [x, out] of [[0.822, 1], [0.798, -1]] as const) part.cap('Paint', plate.filter((_, i) => i !== 1 && i !== 5).map(([z, y]): Vec3 => [x, y, z]), [out, 0, 0]);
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
    frontArms(half, 0.29);
    mirror(half);
  }
  const whole = half.mirrored();
  driver(whole, detail, { x: 0, y: 0.81, z: 0.05 });
  return whole;
}

export const bruiser = (detail: Detail): CarNode[] => assemble(body(detail), detail);

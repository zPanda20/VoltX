/**
 * The bruiser: a wide flat nose with a blunt end and a raised middle, a front wing of three parts, wheel covers that end in a long
 * low blade, square-shouldered side pods cut away underneath, an upright shield in front of each rear wheel, and one big rear wing.
 * Built as its left half. The numbers are `[z, value]` along the car, front to rear.
 */
import { aroundWheel, cockpit, engineCover, floor, liner, lines, mirror, openTail, screen } from './bodywork.ts';
import { ARCH, assemble, type Detail, FRONT, frontArms, RADIUS, REAR } from './chassis.ts';
import { driver } from './driver.ts';
import { type CarNode, middle, Part, type Vec3 } from './mesh.ts';

/** The nose and the tub. `drop` is how much lower the shoulders lie than the raised middle. */
const TUB = lines({
  bottom: [[2.33, 0.15], [1.9, 0.16], [1.2, 0.11], [0.6, 0.07], [-0.24, 0.07]],
  waist: [[2.33, 0.235], [1.9, 0.265], [1.2, 0.295], [0.5, 0.32], [-0.24, 0.33]],
  topX: [[2.33, 0.205], [1.9, 0.225], [1.2, 0.24], [0.5, 0.255], [-0.24, 0.26]],
  top: [[2.33, 0.235], [1.9, 0.335], [1.5, 0.425], [0.92, 0.56], [0.5, 0.635], [-0.24, 0.67]],
  drop: [[2.33, 0.025], [1.9, 0.045], [1.4, 0.04], [0.92, 0]],
});
const DRIVER = { x: 0, y: 0.81, z: 0.05 };
const COCKPIT = { front: 0.92, rear: -0.24 };
/** Half the raised middle of the nose. */
const RIDGE = 0.135;

/** The front wheel covers: low over the tire, and behind it a blade that runs out along the floor. */
const COVER = lines({
  side: [[2.25, 0.855], [1.93, 0.87], [1.55, 0.874], [1.17, 0.872], [0.8, 0.862], [0.46, 0.835]],
  crest: [[2.25, 0.2], [2.08, 0.43], [1.9, 0.625], [1.74, 0.72], [1.55, 0.745], [1.32, 0.725], [1.1, 0.62], [0.8, 0.36], [0.46, 0.14]],
  inner: [[2.25, 0.74], [1.9, 0.6], [1.7, 0.575], [1.2, 0.575], [1.0, 0.63], [0.8, 0.74], [0.46, 0.81]],
  hem: [[2.25, 0.08], [1.18, 0.09], [0.46, 0.09]],
});

/** The side pods: `foot` is the floor end of the cut-away part, `low` the edge where the flank begins, which climbs towards the rear. */
const POD = lines({
  foot: [[0.5, 0.56], [-0.5, 0.5], [-1.2, 0.42]],
  side: [[0.5, 0.76], [0.1, 0.785], [-0.4, 0.755], [-0.8, 0.66], [-1.2, 0.535]],
  low: [[0.5, 0.27], [0.1, 0.285], [-0.4, 0.31], [-1.2, 0.4]],
  crest: [[0.5, 0.585], [-0.3, 0.575], [-0.8, 0.53], [-1.2, 0.47]],
});
/** The inlet leans back towards its foot and towards the outside. */
const mouthZ = (x: number, y: number) => 0.47 + 0.5 * (y - 0.58) - 0.3 * (x - 0.36);

/** The rear wheel covers. In front of the wheel they are a thin shield, clear of the pod. */
const SHIELD = lines({
  side: [[-0.92, 0.8], [-1.18, 0.862], [-1.55, 0.873], [-2.22, 0.845]],
  crest: [[-0.92, 0.6], [-1.18, 0.7], [-1.55, 0.748], [-1.85, 0.725], [-2.22, 0.64]],
  inner: [[-0.92, 0.755], [-1.04, 0.63], [-1.178, 0.52], [-1.95, 0.52], [-2.22, 0.58]],
  deck: [[-0.92, 0.5], [-1.2, 0.46], [-1.6, 0.42], [-2.22, 0.4]],
  hem: [[-0.92, 0.09], [-1.18, 0.1], [-2.0, 0.16], [-2.22, 0.34]],
});

/** From the roll hoop to the tail. */
const ENGINE = lines({
  footX: [[-0.24, 0.35], [-0.8, 0.28], [-1.4, 0.18], [-2.1, 0.12]],
  foot: [[-0.24, 0.6], [-0.8, 0.55], [-1.4, 0.47], [-2.1, 0.43]],
  shoulderX: [[-0.24, 0.175], [-0.8, 0.13], [-1.4, 0.085], [-2.1, 0.055]],
  shoulder: [[-0.24, 0.83], [-0.8, 0.745], [-1.4, 0.605], [-2.1, 0.49]],
  crownX: [[-0.24, 0.105], [-0.8, 0.065], [-1.4, 0.04], [-2.1, 0.025]],
  crown: [[-0.24, 1.03], [-0.5, 0.99], [-0.9, 0.86], [-1.4, 0.69], [-2.1, 0.525]],
});

const ENGINE_ROWS = [-0.24, -0.5, -0.8, -1.15, -1.6, -2.21];

function tub(part: Part, near: boolean): void {
  const at = near ? [2.33, 1.95, 1.5, 1.35, 1.1, COCKPIT.front, 0.62, 0.34, 0.05, COCKPIT.rear] : [2.33, COCKPIT.front, COCKPIT.rear];
  const row = (z: number): Vec3[] => {
    const [low, high, wide, top, drop] = [TUB.bottom(z), TUB.top(z), TUB.waist(z), TUB.topX(z), TUB.drop(z)];
    const shoulder = high - drop;
    return [[0, low, z], [wide * 0.8, low, z], [wide, low + (shoulder - low) * 0.4, z], [wide, shoulder - Math.min(0.045, (shoulder - low) * 0.3), z], [top, shoulder, z], [RIDGE, high, z], [0, high, z]];
  };
  const rows = at.map(row);
  // The step up to the raised middle is a stripe in the second color, from the tip to the screen.
  part.skin((i, side) => (side === 0 ? 'Trim' : side >= 4 && at[i]! <= COCKPIT.front ? null : side === 4 && near ? 'Paint2' : 'Paint'), rows);
  const rim = rows.map((r) => r[4]!);
  cockpit(part, rim.filter(([, , z]) => z <= COCKPIT.front), near);
  screen(part, rim, COCKPIT.front, near, [0.177, 0.835, -0.236]);

  // The blunt end, a little smaller than the row behind it, with a dark slot.
  if (!near) return part.cap('Paint', rows[0]!, [0, 0, 1]);
  const face = rows[0]!.map(([x, y]): Vec3 => [x * 0.9, 0.185 + (y - 0.185) * 0.7, 2.38 - 0.12 * Math.max(0, x - RIDGE)]);
  part.skin('Paint', [face, rows[0]!]);
  part.cap('Paint', face, [0, 0, 1]);
  part.cap('Trim', [[0, 0.17, 2.384], [0.12, 0.17, 2.384], [0.12, 0.195, 2.384], [0, 0.195, 2.384]], [0, 0, 1]);
}

function frontCover(part: Part, near: boolean): void {
  const { arch, rows } = aroundWheel(near ? [2.25, 2.1, 1.98] : [2.25], FRONT.z, near ? [1.08, 0.94, 0.78, 0.46] : [0.8, 0.46], COVER.hem, near);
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

  // The shoulder that carries it: broad at the nose, narrow at the cover.
  // How far out, then the front and the rear edge: along the car, and how high.
  const shoulder = [[0.2, 1.5, 0.35, 0.98, 0.455], [0.4, 1.38, 0.55, 1.06, 0.545], [0.59, 1.34, 0.672, 1.14, 0.61]] as const;
  const blade = shoulder.filter((_, i) => near || i !== 1).map(([x, lead, low, trail, high]): Vec3[] => [[x, low, lead], [x, low + 0.024, lead - 0.05], [x, high, trail], [x, high - 0.03, trail + 0.03]]);
  for (let i = 1; i < blade.length; i++)
    for (const [k, out] of [[0, [0, 0, 1]], [1, [0, 1, 0]], [2, [0, 0, -1]], [3, [0, -1, 0]]] as const) {
      // The underside is split along the same diagonal as the top, or the two would cross: the blade is twisted.
      const [c, d] = k === 3 ? [0, 3] : [k, (k + 1) % 4];
      const [a, b] = [blade[i - 1]!, blade[i]!];
      part.triangle('Paint', a[c]!, a[d]!, b[d]!, out);
      part.triangle('Paint', a[c]!, b[d]!, b[c]!, out);
    }
}

function frontWing(part: Part, near: boolean): void {
  /** Sections from the inside out: how far out, the front edge (along the car, height), the rear edge. */
  const wing = (material: string, edge: string, sections: readonly (readonly [number, number, number, number, number])[]) => {
    const at = sections.map(([x, lead, low, trail, high]): Vec3[] => [[x, low, lead], [x, low + 0.026, lead - 0.014], [x, high, trail], [x, high - 0.026, trail + 0.012]]);
    for (let i = 1; i < at.length; i++) part.band((side) => (side === 0 ? edge : side === 1 ? material : 'Trim'), at[i - 1]!, at[i]!);
    part.cap(material, at.at(-1)!, [1, 0, 0]);
  };
  // The lowest one crosses the car. Two more climb behind it on either side of the nose, into the wheel covers.
  if (!near) return wing('Paint', 'Paint2', [[0, 2.4, 0.065, 2.1, 0.1], [0.8, 2.27, 0.08, 2.0, 0.15]]);
  wing('Paint', 'Paint2', [[0, 2.4, 0.06, 2.14, 0.085], [0.36, 2.4, 0.06, 2.12, 0.095], [0.805, 2.249, 0.083, 2.001, 0.154]]);
  wing('Paint2', 'Paint2', [[0.2, 2.17, 0.13, 2.0, 0.2], [0.76, 2.06, 0.18, 1.88, 0.29]]);
  wing('Paint', 'Paint', [[0.24, 2.02, 0.22, 1.9, 0.262], [0.7, 1.93, 0.285, 1.79, 0.35]]);
}

const DECK_ROWS = [-1.2, -1.6, -2.0, -2.22];
/** The outer edge of the deck reaches a little into the wheel cover, and hardly at the open end, where it would show. */
const deckEdge = (z: number): Vec3 => [SHIELD.inner(z) + (z < -2.2 ? 0.004 : 0.02), SHIELD.deck(z), z];

/** The side pod, from the inlet to where it tucks in behind the shield, and the deck from there to the tail. */
function pods(part: Part, near: boolean): void {
  const at = near ? [0.5, 0.1, -0.4, -0.65, -0.9, -1.2] : [0.5, -0.4, -1.2];
  const rows = at.map((z, i) => {
    const [side, crest] = [POD.side(z), POD.crest(z)];
    const inside = ENGINE.footX(Math.min(z, COCKPIT.rear)) - 0.08;
    const across: [number, number][] = [[POD.foot(z), 0.085], [side, POD.low(z)], [side, crest - 0.035], [side - 0.05, crest], [inside, crest + 0.005]];
    return across.map(([x, y]): Vec3 => [x, y, i ? z : mouthZ(x, y)]);
  });
  part.skin((_, side) => (side === 2 && near ? 'Paint2' : 'Paint'), rows);
  part.cap('Trim', rows.at(-1)!, [0, 0, -1]);
  // The deck beside the engine cover.
  const deck = (near ? DECK_ROWS : [-1.2, -2.22]).map((z): Vec3[] => [deckEdge(z), [ENGINE.footX(z) - 0.08, SHIELD.deck(z) + 0.01, z]]);
  part.skin('Paint', deck);

  // The inlet: a dark hole in a thin painted frame.
  const front = (x: number, y: number, back = 0): Vec3 => [x, y, mouthZ(x, y) - back];
  const [side, low, top] = [POD.side(0.5), POD.low(0.5), POD.crest(0.5)];
  const outline = [front(side, low), front(side, top - 0.035), front(side - 0.05, top), front(0.3, top), front(0.3, low - 0.06)];
  if (!near) return part.cap('Trim', [front(POD.foot(0.5), 0.085), ...outline.slice(0, 4), front(0.3, 0.085)], [0, 0, 1]);
  const hole = (back: number) => [front(side - 0.03, low + 0.035, back), front(side - 0.03, top - 0.052, back), front(side - 0.062, top - 0.032, back), front(0.35, top - 0.032, back), front(0.35, low - 0.015, back)];
  outline.forEach((p, i) => part.cap('Paint', [p, outline[(i + 1) % 5]!, hole(0)[(i + 1) % 5]!, hole(0)[i]!], [0, 0, 1]));
  part.band('Trim', hole(0), hole(0.22), true);
  part.cap('Trim', hole(0.22), [0, 0, 1]);
  part.cap('Trim', [outline[0]!, front(POD.foot(0.5), 0.085), front(0.3, 0.085), outline[4]!], [0, 0, 1]);
  // Slots in the top, to let the heat out.
  for (const z of [-0.42, -0.5, -0.58]) {
    const slot = (x: number, dz: number): Vec3 => [x, POD.crest(z + dz) + 0.006, z + dz];
    part.cap('Trim', [slot(0.42, 0), slot(0.6, -0.05), slot(0.6, -0.085), slot(0.42, -0.035)], [0, 1, 0]);
  }
}

/** How far out the dark wall between the rear wheel and the car stands. */
const WHEEL_WALL = 0.525;

/** Gives back the last row of its skin. */
function rearCover(part: Part, near: boolean): Vec3[] {
  const { arch, rows } = aroundWheel(near ? [-0.92, -1.04] : [-0.92], REAR.z, near ? [-2.02, -2.12, -2.22] : [-2.22], SHIELD.hem, near);
  /** The front edge of the shield leans back: its foot is far forward, on the floor. */
  const lean = (y: number, z: number) => z + (Math.max(0, z - REAR.z - ARCH) / 0.258) * 0.42 * (0.5 - y);
  const skin = rows.map(([z, bottom]): Vec3[] => {
    const [side, inner, crest] = [SHIELD.side(z), SHIELD.inner(z), SHIELD.crest(z)];
    const edge = Math.max(bottom, crest - 0.065);
    const across: [number, number][] = [[side, bottom], [side, Math.max(bottom, (bottom + edge) / 2)], [side, edge], [side - (side - inner) * 0.28, crest], [inner, crest - 0.012], [inner, SHIELD.deck(z)]];
    return across.filter((_, k) => k !== 1).map(([x, y]): Vec3 => [x, y, lean(y, z)]);
  });
  part.skin('Paint', skin);
  part.cap('Paint', [...skin[0]!.slice(0, -1), [SHIELD.inner(rows[0]![0]), 0.09, lean(0.09, rows[0]![0])]], [0, 0, 1]);
  // Its inner side, below the deck, as far as the wheel.
  const ahead = skin.slice(0, near ? 3 : 2);
  part.skin('Trim', ahead.map((row, i): Vec3[] => {
    const deck = row.at(-1)!;
    return [deck, [deck[0], 0.09, lean(0.09, rows[i]![0])]];
  }));
  if (near) part.cap('Trim', [[0.5, 0.08, -0.95], [0.5, 0.45, -1.05], [0.5, 0.45, -1.178], [0.5, 0.08, -1.178]], [1, 0, 0]); // Behind the gap.
  liner(part, arch, () => WHEEL_WALL, SHIELD.side, SHIELD.hem);
  const back = arch.at(-1)![0] - 0.004;
  if (near) {
    part.cap('Trim', [[WHEEL_WALL, 0.16, back], [0.86, 0.16, back], [0.86, 0.45, back], [WHEEL_WALL, 0.45, back]], [0, 0, -1]);
    part.skin('Trim', skin.slice(rows.findLastIndex(([z]) => z >= REAR.z - ARCH)).map((row) => [row[0]!, row[1]!].map(([x, y, z]): Vec3 => [x - 0.008, y, z])), true);
  }
  part.cap('Trim', [[WHEEL_WALL, 0.1, arch[0]![0]], ...arch.map(([z, y]): Vec3 => [WHEEL_WALL, y, z]), [WHEEL_WALL, 0.1, arch.at(-1)![0]]], [1, 0, 0]);
  return skin.at(-1)!;
}

/** The open end of the car. `cover` is the last row of the wheel cover's skin. */
const end = (part: Part, cover: readonly Vec3[], near: boolean) => openTail(part, [...cover, [0.04, SHIELD.deck(-2.22) + 0.01, -2.22]], near, 0.045);

/** Where the wing's struts stand, sunk into the engine cover. */
const STRUT_FOOT: Vec3[] = [[0.05, 0.6, -1.5], [0.066, 0.6, -1.5], [0.066, 0.55, -1.72], [0.05, 0.55, -1.72]];

function rearWing(part: Part, near: boolean): void {
  /** A blade across the car on its end plates. Its front edge sweeps back towards the ends. */
  const blade = (material: string, lead: number, trail: number, low: number, high: number, sweep: number) => {
    const at = (x: number, dz: number): Vec3[] => [[x, low, lead - dz], [x, low + 0.035, lead - 0.06 - dz], [x, high, trail], [x, high - 0.02, trail + 0.01]];
    part.band(material, at(0, 0), at(0.8, sweep));
  };
  blade('Paint', -1.9, -2.27, 0.95, 1.0, 0.1);
  if (near) blade('Paint2', -2.25, -2.39, 1.0, 1.078, 0);
  const plate = [[-1.84, 0.69], [-1.95, 0.9], [-2.0, 1.02], [-2.1, 1.09], [-2.4, 1.09], [-2.4, 1.02], [-2.06, 0.66]] as const;
  if (!near) {
    for (const [x, out] of [[0.822, 1], [0.798, -1]] as const) part.cap('Paint', plate.filter((_, i) => i !== 1 && i !== 2 && i !== 5).map(([z, y]): Vec3 => [x, y, z]), [out, 0, 0]);
    return;
  }
  part.plate('Paint', 0.81, 0.024, plate);
  // Two struts lean back from the engine cover to the wing.
  part.slab('Trim', STRUT_FOOT, [[0.11, 0.97, -1.99], [0.126, 0.97, -1.99], [0.126, 0.97, -2.1], [0.11, 0.97, -2.1]]);
}

function body(detail: Detail): Part {
  const near = detail === 'near';
  const half = new Part();
  tub(half, near);
  frontCover(half, near);
  frontWing(half, near);
  pods(half, near);
  end(half, rearCover(half, near), near);
  engineCover(half, ENGINE, near, near ? ENGINE_ROWS : [-0.24, -2.21]);
  rearWing(half, near);
  floor(half, near);
  if (near) {
    frontArms(half, 0.25);
    mirror(half);
  }
  const whole = half.mirrored();
  driver(whole, detail, DRIVER);
  return whole;
}

export const bruiser = (detail: Detail): CarNode[] => assemble(body(detail), detail);

/** Where the car comes apart: behind the nose and ahead of the tail. The wheel covers are pieces of their own already. */
const CUT = { nose: 1.86, tail: -1.95, floor: -1.9 };
/** The dark walls stand this far inside their piece and are a little smaller than it, so that they don't show through the seams. */
const INSET = 0.002;

/**
 * The same near car in pieces, for when it is damaged: see arrowParts in arrow.ts and the README. The rear wing goes with the tail.
 */
export function bruiserParts(): CarNode[] {
  const make = (...builders: ((part: Part) => void)[]) => {
    const part = new Part();
    for (const build of builders) build(part);
    return part;
  };
  const [tip, cabin] = make((p) => tub(p, true)).cut(2, CUT.nose);
  const [deckFront, deckTail] = make((p) => pods(p, true)).cut(2, CUT.tail);
  const [engineFront, engineTail] = make((p) => engineCover(p, ENGINE, true, ENGINE_ROWS)).cut(2, CUT.tail);
  const [floorFront, floorTail] = make((p) => floor(p, true)).cut(2, CUT.floor);
  let last: Vec3[] = [];
  // Everything further in than the cover is the dark wall behind the gap, which stays.
  const [shell, gap] = make((p) => void (last = rearCover(p, true))).cut(0, 0.51);
  const inside = last.at(-1)!;
  const [endCover, endTail] = make((p) => end(p, last, true)).cut(0, inside[0]);

  /** Close a convex cut across the car. It only shrinks towards the middle of the car, where the other half goes on. */
  const close = (part: Part, corners: Vec3[], out: 1 | -1, size = 0.99) => {
    const [cx, cy] = middle(corners);
    const angle = ([x, y]: Vec3) => Math.atan2(y - cy, x - cx);
    part.cap('Trim', corners.toSorted((a, b) => angle(a) - angle(b)).map(([x, y, z]): Vec3 => [x * size, cy + (y - cy) * size, z - out * INSET]), [0, 0, out]);
  };
  /**
   * An upright wall along the car, hanging from `top`. `out`: whether it is seen from the wheel's side or from the middle.
   * A wall seen from both sides is two, a millimeter apart, so that neither shows through the other. */
  const wall = (part: Part, top: readonly Vec3[], foot: (z: number) => number, out: 1 | -1) => {
    for (let i = 1; i < top.length; i++) {
      const [a, b] = [top[i - 1]!, top[i]!].map(([x, y, z]): Vec3 => [x - INSET + out * 0.0005, y - INSET, z]) as [Vec3, Vec3];
      part.cap('Trim', [[a[0], foot(a[2]), a[2]], a, b, [b[0], foot(b[2]), b[2]]], [out, 0, 0]);
    }
  };

  // The nose, with the whole front wing.
  const noseCut = tip.cornersAt(2, CUT.nose);
  const nose = make((p) => frontWing(p, true)).add(tip);
  close(nose, noseCut, -1);

  // The front wheel cover, and the end of its shoulder, which hides in the tub.
  const coverFront = make((p) => frontCover(p, true));
  coverFront.cap('Trim', [[0.2, 0.35, 1.5], [0.2, 0.374, 1.45], [0.2, 0.455, 0.98], [0.2, 0.425, 1.01]], [-1, 0, 0]);

  // The rear wheel cover. The dark end wall of the car runs on behind it, down to the diffuser. That goes with the tail, or it would hang in the air.
  const [endUpper, endWall] = endCover.cut(1, 0.29);
  const coverRear = make().add(shell).add(endUpper);
  // The dark wall beside the wheel, seen from the middle too: it shows there when the cover is bent.
  const dark = shell.faces.get('Trim')!;
  for (let i = 0; i < dark.length; i += 3) {
    const [a, b, c] = dark.slice(i, i + 3).map(([x, y, z]): Vec3 => [x - 0.001, y, z]) as [Vec3, Vec3, Vec3];
    if ([a, b, c].every(([x]) => Math.abs(x - WHEEL_WALL + 0.001) < 1e-9)) coverRear.wound('Trim', a, c, b);
  }
  // Its inside behind the wheel, below the deck.
  const open = inside[2] + 0.13;
  const lip = () => 0.29;
  const low = () => 0.1;
  const arch = REAR.z - ARCH;
  const behind = [arch + 0.02, arch, -2.0, open, open - 1e-3, inside[2]].map((z): Vec3 => [SHIELD.inner(z) + INSET, SHIELD.deck(z), z]);
  for (const out of [1, -1] as const) wall(coverRear, behind, (z) => (z > arch ? RADIUS : z >= open ? SHIELD.hem(z) : lip()), out);

  // A strip further down on that end wall, or light shows between it and the tail's part when one of them is bent.
  const ends = endUpper.cornersAt(1, 0.29).map(([x]) => x);
  const [from, to, deep] = [Math.min(...ends), Math.max(...ends), open + INSET];
  coverRear.cap('Trim', [[from, SHIELD.hem(open), deep], [to, SHIELD.hem(open), deep], [to, 0.3, deep], [from, 0.3, deep]], [0, 0, -1]);

  /** The end of the middle of the car: under the deck, and the engine cover on top of it. */
  const engineCut = engineTail.cornersAt(2, CUT.tail);
  const [edge, height] = deckEdge(CUT.tail);
  const bulkhead = (part: Part, out: 1 | -1) => {
    const z = CUT.tail - out * INSET;
    part.cap('Trim', [[0, 0.08, z], [edge - INSET, 0.08, z], [edge - INSET, height - 2 * INSET, z], [0, height - 2 * INSET, z]], [0, 0, out]);
    close(part, [...engineCut, [0, Math.min(...engineCut.map(([, y]) => y)), CUT.tail]], out, 0.95);
  };

  // The tail, with the rear wing: everything behind the rear wheels but the covers.
  const tail = make((p) => rearWing(p, true)).add(deckTail).add(endTail).add(endWall).add(engineTail).add(floorTail);
  bulkhead(tail, 1);
  wall(tail, [CUT.tail, -2.0, open].map(deckEdge), low, 1);
  for (const out of [1, -1] as const) wall(tail, [open, inside[2]].map(deckEdge), lip, out);
  // The struts reach deeper into the engine cover, or they would hang over it when the tail is bent.
  tail.slab('Trim', STRUT_FOOT, STRUT_FOOT.map(([x, y, z]): Vec3 => [x, y - 0.09, z]));
  // The wing's end plates stand on the wheel covers. This stay holds them when a cover is gone; until then it is hidden in there.
  tail.bar('Metal', [0.55, 0.36, -2.0], [0.81, 0.7, -2.0], 0.03, 0.025);

  const core = make(mirror, (p) => frontArms(p, 0.25)).add(cabin).add(gap).add(deckFront).add(engineFront).add(floorFront);
  // Without the nose: the bulkhead.
  close(core, noseCut, 1);
  // Without a rear cover: the side of the car beside the wheel.
  wall(core, [REAR.z + ARCH, -1.4, -1.6, CUT.tail].map(deckEdge), low, 1);
  const [outer, top, front] = deckEdge(REAR.z + ARCH);
  core.cap('Trim', [[0.5, 0.08, front], [outer - INSET, 0.08, front], [outer - INSET, top - INSET, front], [0.5, top - INSET, front]], [0, 0, 1]);
  // Without the tail: the bulkhead.
  bulkhead(core, -1);
  core.cap('Trim', [[0, 0.045, CUT.floor], [0.5, 0.045, CUT.floor], [0.5, 0.08, CUT.floor], [0, 0.08, CUT.floor]], [0, 0, -1]);

  /** A square box that tapers along the car. */
  const box = (part: Part, from: readonly [w: number, low: number, high: number, z: number], to: typeof from) => {
    const ring = ([w, low, high, z]: typeof from): Vec3[] => [[0, low, z], [w, low, z], [w, high, z], [0, high, z]];
    part.slab('Metal', ring(from), ring(to));
  };
  // The crash box, wide like the nose.
  const underNose = make((p) => box(p, [0.14, 0.19, 0.3, CUT.nose], [0.1, 0.19, 0.26, 2.04]));
  // The gearbox with its struts, and a rain light on its end.
  const underTail = make((p) => {
    box(p, [0.17, 0.15, 0.37, CUT.tail], [0.11, 0.17, 0.32, -2.15]);
    p.bar('Metal', [0.42, 0.38, CUT.tail], [0.09, 0.28, -2.12], 0.035, 0.03);
    p.bar('Metal', [0.42, 0.14, CUT.tail], [0.09, 0.2, -2.12], 0.035, 0.03);
    p.cap('Taillight', [[0, 0.2, -2.153], [0.055, 0.2, -2.153], [0.055, 0.28, -2.153], [0, 0.28, -2.153]], [0, 0, -1]);
  });

  const whole = core.mirrored();
  driver(whole, 'near', DRIVER);
  return [
    { name: 'Core', part: whole },
    { name: 'nose', part: nose.mirrored() },
    { name: 'coverFL', part: coverFront },
    { name: 'coverFR', part: coverFront.flipped() },
    { name: 'coverRL', part: coverRear },
    { name: 'coverRR', part: coverRear.flipped() },
    { name: 'tail', part: tail.mirrored() },
    { name: 'under_nose', part: underNose.mirrored() },
    { name: 'under_tail', part: underTail.mirrored() },
  ];
}

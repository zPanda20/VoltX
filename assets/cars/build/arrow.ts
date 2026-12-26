/**
 * The arrow: a slim flat nose on a front wing that sweeps back and up into the wheel covers, wheel covers that flow into the body,
 * and one long spine from the roll hoop to the tail. No halo and no rear wing: a long screen in front of the driver instead.
 * Built as its left half. The numbers are `[z, value]` along the car, front to rear.
 */
import { aroundWheel, cockpit, engineCover, floor, liner, lines, mirror, openTail, screen } from './bodywork.ts';
import { ARCH, assemble, type Detail, FRONT, frontArms, RADIUS, REAR } from './chassis.ts';
import { driver } from './driver.ts';
import { type CarNode, middle, Part, type Vec3 } from './mesh.ts';

/** The nose and the tub: the underside, the widest place and the flat top. */
const TUB = lines({
  bottom: [[2.4, 0.115], [1.9, 0.14], [1.2, 0.11], [0.6, 0.07], [-0.24, 0.07]],
  waist: [[2.4, 0.15], [2.1, 0.168], [1.5, 0.2], [0.9, 0.27], [0.5, 0.31], [-0.24, 0.32]],
  topX: [[2.4, 0.135], [2.1, 0.15], [1.5, 0.175], [0.9, 0.225], [0.5, 0.255], [-0.24, 0.26]],
  top: [[2.4, 0.185], [2.1, 0.262], [1.5, 0.405], [0.9, 0.545], [0.5, 0.63], [-0.24, 0.67]],
});
const DRIVER = { x: 0, y: 0.81, z: 0.05 };
const COCKPIT = { front: 1.1, rear: -0.24 };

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

const SPINE_ROWS = [-0.24, -0.34, -0.5, -0.75, -1.05, -1.4, -1.8, -2.24];

function tub(part: Part, near: boolean): void {
  const at = near ? [2.4, 2.1, 1.75, 1.35, COCKPIT.front, 0.85, 0.6, 0.34, 0.05, COCKPIT.rear] : [2.4, 2.1, COCKPIT.front, COCKPIT.rear];
  const rows = at.map((z): Vec3[] => {
    const [low, high, wide, top] = [TUB.bottom(z), TUB.top(z), TUB.waist(z), TUB.topX(z)];
    return [[0, low, z], [wide * 0.75, low, z], [wide, low + (high - low) * 0.42, z], [(wide + top) / 2 + 0.012, low + (high - low) * 0.8, z], [top, high, z], [0, high, z]];
  });
  part.skin((row, side) => (side === 0 ? 'Trim' : side === 4 && at[row]! <= COCKPIT.front ? null : 'Paint'), rows);
  part.cap('Paint', rows[0]!, [0, 0, 1]);

  cockpit(part, rows.filter((_, i) => at[i]! <= COCKPIT.front).map((r) => r[4]!), near);

  screen(part, rows.map((r) => r[4]!), COCKPIT.front, near);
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

/** The points of the pods' skin, by row. Across a near row, point INNER is where the rear wheel cover meets the deck. */
const INNER = 4;
function podSkin(near: boolean) {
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
  return { arch, rows, skin };
}

function podOutside(part: Part, near: boolean, only: (side: number) => boolean = () => true): void {
  const { rows, skin } = podSkin(near);
  // The openings in the deck beside the spine, behind the wheels.
  part.skin((row, side) => (!only(side) ? null : near && side === INNER && rows[row]![0] <= -1.7 && rows[row + 1]![0] >= -2.3 ? 'Trim' : 'Paint'), skin);
}

function podInside(part: Part, near: boolean): void {
  const { arch, rows, skin } = podSkin(near);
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
}

function pods(part: Part, near: boolean): void {
  podOutside(part, near);
  podInside(part, near);
  openTail(part, podSkin(near).skin.at(-1)!, near);
}

function body(detail: Detail): Part {
  const near = detail === 'near';
  const half = new Part();
  tub(half, near);
  frontCover(half, near);
  frontWing(half, near);
  pods(half, near);
  engineCover(half, SPINE, near, near ? SPINE_ROWS : [-0.24, -1.1, -2.24]);
  floor(half, near);
  if (near) {
    frontArms(half, 0.13);
    mirror(half);
  }
  const whole = half.mirrored();
  driver(whole, detail, DRIVER);
  return whole;
}

export const arrow = (detail: Detail): CarNode[] => assemble(body(detail), detail);

/** Where the car comes apart: behind the nose, ahead of the rear wheel covers, and ahead of the tail, whose fins start a little further forward. */
const CUT = { nose: 1.86, cover: -0.94, tail: -1.95, floor: -1.9 };
/** The dark walls stand this far inside their piece and are a little smaller than it, so that they don't show through the seams. */
const INSET = 0.002;

/**
 * The same near car in pieces, for when it is damaged. `Core` never breaks; the names of the others are in damage.ts.
 * Every piece stays in its place and has the paint it has on the whole car. What a missing piece leaves open
 * is closed with dark walls. `under_nose` and `under_tail` are the metal parts those were fixed to, only there when they are damaged.
 */
export function arrowParts(): CarNode[] {
  const make = (...builders: ((part: Part) => void)[]) => {
    const part = new Part();
    for (const build of builders) build(part);
    return part;
  };
  const [tip, cabin] = make((p) => tub(p, true)).cut(2, CUT.nose);
  const [coverSkinFront, coverSkin] = make((p) => podOutside(p, true, (side) => side < INNER)).cut(2, CUT.cover);
  const [deckFront, deckTail] = make((p) => podOutside(p, true, (side) => side >= INNER)).cut(2, CUT.tail);
  const [insideFront, insideRear] = make((p) => podInside(p, true)).cut(2, CUT.cover);
  const [archCover, archCore] = insideRear.cut(0, 0.53);
  const { skin } = podSkin(true);
  /** Where the cover meets the deck, front to rear. */
  const seam = skin.map((row) => row[INNER]!);
  const end = seam.at(-1)!;
  const [endCover, endTail] = make((p) => openTail(p, skin.at(-1)!, true)).cut(0, end[0]);
  const [spineFront, spineTail] = make((p) => engineCover(p, SPINE, true, SPINE_ROWS)).cut(2, CUT.tail);
  const [floorFront, floorTail] = make((p) => floor(p, true)).cut(2, CUT.floor);

  /** Close a convex cut across the car. */
  const close = (part: Part, corners: Vec3[], out: 1 | -1) => {
    const [cx, cy] = middle(corners);
    const angle = ([x, y]: Vec3) => Math.atan2(y - cy, x - cx);
    part.cap('Trim', corners.toSorted((a, b) => angle(a) - angle(b)).map(([x, y, z]): Vec3 => [cx + (x - cx) * 0.99, cy + (y - cy) * 0.99, z - out * INSET]), [0, 0, out]);
  };

  // The nose, with the whole front wing.
  const noseCut = tip.cornersAt(2, CUT.nose);
  const nose = make((p) => frontWing(p, true)).add(tip);
  close(nose, noseCut, -1);
  // The wing's end, which hides in the wheel cover.
  nose.cap('Trim', [[0.78, 0.1, 2.17], [0.78, 0.13, 2.158], [0.78, 0.44, 1.9], [0.78, 0.39, 1.92]], [1, 0, 0]);

  // The front wheel cover, and the end of its shoulder, which hides in the tub.
  const coverFront = make((p) => frontCover(p, true));
  coverFront.cap('Trim', [[0.17, 0.38, 1.47], [0.186, 0.434, 1.282], [0.235, 0.53, 0.72], [0.186, 0.388, 1.282]], [-1, 0, 0]);

  // The rear wheel cover. The dark end wall of the car runs on behind it, down to the diffuser. That goes with the tail, or it would hang in the air.
  const [endUpper, endWall] = endCover.cut(1, 0.29);
  const coverRear = make().add(coverSkin).add(archCover).add(endUpper);
  // Its front, and its inside above the wheel arch.
  const coverCut = coverSkin.cornersAt(2, CUT.cover);
  const inner = Math.min(...coverCut.map(([x]) => x));
  coverCut.push([inner, POD.hem(CUT.cover), CUT.cover]);
  close(coverRear, coverCut, 1);
  /** The foot of the walls along the seam: the wheel arch, or the hem. */
  const arch = (z: number) => (Math.abs(z - REAR.z) < ARCH ? RADIUS + Math.sqrt(ARCH ** 2 - (z - REAR.z) ** 2) : POD.hem(z));
  const seamAt = (z: number): Vec3 => {
    const i = Math.max(1, seam.findIndex((p) => p[2] <= z));
    const [a, b] = [seam[i - 1]!, seam[i]!];
    const t = (z - a[2]) / (b[2] - a[2]);
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, z];
  };
  /** A wall under the seam, from the front to the rear. `out`: whether it is seen from the wheel's side or from the middle. */
  const wall = (part: Part, from: number, to: number, foot: (z: number) => number, out: 1 | -1) => {
    const top = [seamAt(from), ...seam.filter(([, , z]) => z < from && z > to), seamAt(to)];
    for (let i = 1; i < top.length; i++) {
      const [a, b] = [top[i - 1]!, top[i]!].map(([x, y, z]): Vec3 => [x, y - INSET, z]) as [Vec3, Vec3];
      part.cap('Trim', [[a[0], foot(a[2]), a[2]], a, b, [b[0], foot(b[2]), b[2]]], [out, 0, 0]);
    }
  };
  /** Behind here the tail is open, so the wall shows from both sides. */
  const open = end[2] + 0.13;
  const lip = () => 0.29;
  wall(coverRear, CUT.cover, open, arch, -1);
  for (const out of [1, -1] as const) wall(coverRear, open, end[2], lip, out);
  // The seam leans outwards here: close the gap between that wall and the dark end.
  const [gap, high] = seamAt(open);
  coverRear.cap('Trim', [[gap, lip(), open], [gap, high - INSET, open], [end[0] + INSET, high - INSET, open], [end[0] + INSET, lip(), open]], [0, 0, -1]);

  // The tail: everything behind the rear wheels but the covers.
  /** The top of the car at the cut, from the seam to the middle. The spine's foot is sunk into the deck: leave that out. */
  const tops = [...deckTail.cornersAt(2, CUT.tail), ...spineTail.cornersAt(2, CUT.tail)].filter(([, y]) => y >= POD.valley(CUT.tail) - 1e-3).toSorted((a, b) => b[0] - a[0] || a[1] - b[1]);
  const crossSection = (part: Part, out: 1 | -1) => {
    for (let i = 1; i < tops.length; i++) {
      const [a, b] = [tops[i - 1]!, tops[i]!].map(([x, y, z]): Vec3 => [x, y - 2 * INSET, z - out * INSET]) as [Vec3, Vec3];
      part.cap('Trim', [[a[0], 0.08, a[2]], a, b, [b[0], 0.08, b[2]]], [0, 0, out]);
    }
  };
  const tail = make().add(deckTail).add(endTail).add(endWall).add(spineTail).add(floorTail);
  crossSection(tail, 1);
  wall(tail, CUT.tail, open, () => 0.1, 1);
  for (const out of [1, -1] as const) wall(tail, open, end[2], lip, out);

  const core = make(mirror, (p) => frontArms(p, 0.13)).add(cabin).add(coverSkinFront).add(insideFront).add(archCore).add(deckFront).add(spineFront).add(floorFront);
  // Without the nose: the bulkhead.
  close(core, noseCut, 1);
  // Without a rear cover: the end of the side pod, and the side of the car beside the wheel.
  close(core, coverCut, -1);
  wall(core, CUT.cover + 0.02, CUT.tail, () => 0.1, 1); // From inside the pod, so that no gap is left at its end.
  // Without the tail: the bulkhead.
  crossSection(core, -1);
  core.cap('Trim', [[0, 0.045, CUT.floor], [0.5, 0.045, CUT.floor], [0.5, 0.08, CUT.floor], [0, 0.08, CUT.floor]], [0, 0, -1]);

  const underNose = make((p) => p.slab('Metal', [[0, 0.17, CUT.nose], [0.09, 0.17, CUT.nose], [0.09, 0.28, CUT.nose], [0, 0.28, CUT.nose]], [[0, 0.18, 2.02], [0.06, 0.18, 2.02], [0.06, 0.25, 2.02], [0, 0.25, 2.02]]));
  // The gearbox with its struts, and a rain light on its end.
  const underTail = make((p) => {
    p.slab('Metal', [[0, 0.15, CUT.tail], [0.15, 0.15, CUT.tail], [0.15, 0.36, CUT.tail], [0, 0.36, CUT.tail]], [[0, 0.17, -2.15], [0.09, 0.17, -2.15], [0.09, 0.31, -2.15], [0, 0.31, -2.15]]);
    p.bar('Metal', [0.4, 0.4, CUT.tail], [0.07, 0.28, -2.12], 0.035, 0.03);
    p.bar('Metal', [0.4, 0.14, CUT.tail], [0.07, 0.2, -2.12], 0.035, 0.03);
    p.cap('Taillight', [[0, 0.2, -2.153], [0.045, 0.2, -2.153], [0.045, 0.28, -2.153], [0, 0.28, -2.153]], [0, 0, -1]);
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

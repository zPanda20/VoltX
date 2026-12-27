/**
 * Racing side by side, after Parc Fermé's rules/openwheel/battles.ts. Nothing here decides that there will be a battle,
 * or who wins one: it is only how a driver behaves with another car beside it. Each keeps to its own part of the road,
 * right through the bend, and whoever is quicker there comes out ahead. Off the grid that is the whole field: the two
 * columns race each other to the first corners.
 */
import type { Car, DriveTarget, Race } from 'race-manager-3d-engine';
import config from '../../config/street.json' with { type: 'json' };
import type { StreetCar, StreetRace } from './index.ts';

const { vehicle, battle: numbers } = config;

/** One car's part of this. */
export interface Battling {
  /** Lanes taken beside it, to its left and its right: two cars nose to tail there are one lane. */
  left: number;
  right: number;
  /** How far the furthest ahead of them is ahead of it (m), and which car that is, or -1. */
  behind: number;
  foe: number;
  /** For the bend it is in or coming to: its lap and place, and how well the driver takes it. */
  bend: string;
  nerve: number;
  /** What the battle makes of the speed the corner allows, as a share: the inside is the tighter way round. */
  corner: number;
  /** Who it wants its place back from, and until when (race time). */
  rival: number;
  answerUntil: number;
  /** The side it is pulling out to, and whether it does so in one sharp flick. */
  out: number;
  flick: boolean;
  /** Since when (race time), and how much of its line it still held then. */
  outSince: number;
  held: number;
}

type R = Race<StreetCar, StreetRace>;
type C = Car<StreetCar>;

/** Room to the edge of the road from the middle of a car (m), as in the engine. */
const EDGE = 1.1;
/** What the engine adds to `ffW` in a step. */
const STEP = 2.5 / 60;
/** And what it takes off when a car leaves its line. */
const LET_GO = 5 / 60;
/** A bend sharper than this (1/m) counts. */
const BEND = 1 / 250;

export const newBattling = (): Battling => ({ left: 0, right: 0, behind: 0, foe: -1, bend: '', nerve: 0, corner: 1, rival: -1, answerUntil: 0, out: 0, flick: false, outSince: 0, held: 0 });

/** On the lap and driving. */
const onLap = (car: C): boolean => car.path !== 'pit' && car.state === 'drive' && !car.finished && car.phaseT <= 0;

/** In charge of itself, and racing. */
const fighting = (car: C): boolean => onLap(car) && !car.ext.empty && car.off <= 0 && !car.ext.slide;

/** Is anyone beside it? */
export const beside = (car: C): boolean => car.ext.battle.left + car.ext.battle.right > 0;

/** The lanes these cars take: one for each that is a lane's width further out than the last one counted. */
function lanes(across: number[]): number {
  across.sort((a, b) => a - b);
  let count = 0;
  let last = -Infinity;
  for (const metres of across) {
    if (metres - last < numbers.across) continue;
    count++;
    last = metres;
  }
  return count;
}

/** Once a step: who is beside whom. */
export function findBattles(race: R): void {
  const lap = race.lapLength;
  const on = race.cars.filter(onLap);
  const foes = race.cars.map((car) => car.ext.battle.foe);
  for (const car of race.cars) Object.assign(car.ext.battle, { left: 0, right: 0, behind: 0, foe: -1, corner: 1 });
  for (const car of on) {
    const own = car.ext.battle;
    /** How far across the road the cars beside it are (m), by side. */
    const lefts: number[] = [];
    const rights: number[] = [];
    for (const other of on) {
      if (other === car || other.path !== car.path) continue;
      let along = other.s - car.s;
      if (car.path === 'main' && Math.abs(along) > lap / 2) along -= Math.sign(along) * lap;
      const across = other.d - car.d;
      if (Math.abs(along) > numbers.alongside || Math.abs(across) < numbers.across) continue;
      (across > 0 ? rights : lefts).push(Math.abs(across));
      if (along > own.behind) {
        own.behind = along;
        own.foe = other.idx;
      }
    }
    own.left = lanes(lefts);
    own.right = lanes(rights);
    // It was beside a car that has got away: now it wants the place back.
    const foe = foes[car.idx]!;
    if (foe >= 0 && !beside(car) && race.cars[foe]!.progress > car.progress) {
      own.rival = foe;
      own.answerUntil = race.t + numbers.answerFor * Math.max(0, 1 + (car.aggr - 60) / 60);
    }
  }
}

/**
 * As near to `d` as the cars alongside allow. The engine sees to that itself, but it then also stops the car from
 * moving across the road with its line, and the others move on. So: a hair less than it allows.
 */
function besides(race: R, car: C, d: number): number {
  const { length, width } = vehicle;
  const margin = width + 0.3 + 0.001;
  let [lo, hi] = [-Infinity, Infinity];
  for (const other of race.cars) {
    if (other === car || !race.racing(other) || race.apart(car, other)) continue;
    const [x, z] = [other.x - car.x, other.z - car.z];
    const along = x * car.tx + z * car.tz;
    const across = z * car.tx - x * car.tz;
    if (Math.abs(along) >= length + 1.2 || Math.abs(across) < width - 0.2 || Math.abs(across) >= 5) continue;
    if (across > 0) hi = Math.min(hi, car.d + across - margin);
    else lo = Math.max(lo, car.d + across + margin);
  }
  return lo <= hi ? Math.max(lo, Math.min(hi, d)) : (lo + hi) / 2;
}

/**
 * In `drive`: keep to a part of the road that leaves the others theirs. True when the driver backs out of it: too far
 * back to have a claim to the bend, it comes off the power and tucks in.
 */
export function battle(race: R, car: C, target: DriveTarget, mayAnswer: boolean): boolean {
  const own = car.ext.battle;
  if (!fighting(car)) return false;
  if (!beside(car)) {
    if (mayAnswer) answer(race, car);
    return false;
  }
  const line = race.line(car);
  const path = race.pathOf(car);
  const half = path.halfAt(car.s) - EDGE;
  // Share the road out: everyone takes the line they would, in the part that is left to them.
  const lo = Math.min(half, -half + own.left * numbers.room);
  const hi = Math.max(-half, half - own.right * numbers.room);
  const share = Math.max(0, hi - lo) / (2 * half);
  if (target.follow) {
    target.d = (lo + hi) / 2 + target.d * share;
    // A smaller part of the road is a smaller way across it, too: the engine adds a little to this every step.
    car.ffW = Math.max(0, share - STEP);
  } else target.d = Math.max(lo, Math.min(hi, target.d));
  target.d = besides(race, car, target.d);
  // The move is made: from here on they race side by side.
  car.passSide = 0;
  car.passTarget = -1;
  car.defendTimer = 0;

  const k = path.ks[car.i]!;
  const corner = line.corners.find(({ exit }) => exit > car.s) ?? line.corners[0];
  const bend = `${(corner?.exit ?? 0) > car.s ? car.lap : car.lap + 1}/${corner?.apex}`;
  if (own.bend !== bend) {
    own.bend = bend;
    // A steady driver takes every bend alike.
    own.nerve = (race.rng() + race.rng() - 1) * numbers.nerve * Math.max(0.2, 1 + (75 - car.entry.driver.ratings.consistency) / 50);
  }
  if (Math.abs(k) >= BEND) {
    // Half the road's difference each: the inside car goes slower, the outside one can go faster.
    const inside = Math.sign(k) * (own.left - own.right);
    // Within limits: in a tight bend with several lanes taken, the sum would halve one car's speed and add half to another's.
    own.corner = Math.max(numbers.cornerLeast, Math.min(numbers.cornerMost, 1 + own.nerve - (numbers.tighter * Math.abs(k) * inside * numbers.room) / 2));
    target.v *= own.corner;
  }
  // Unless it is still gaining on the other: then it brakes later and may yet be level by the bend.
  return own.behind > numbers.beaten && car.v < race.cars[own.foe]!.v + numbers.gaining && line.vCap[path.indexAt(car.s + car.v * 0.5)]! < car.v * 0.97;
}

/**
 * Pulling out for a pass. The engine lets go of the racing line in a fifth of a second. Where the line runs across the
 * road, as it does out of a corner, that turns the nose by up to 24 degrees at once. Some drivers do flick it out like
 * that, above all close behind the other car. The others take `pullOut` seconds. It costs no speed either way.
 */
export function pullOut(race: R, car: C): void {
  const own = car.ext.battle;
  if (car.passSide !== own.out) {
    own.out = car.passSide;
    own.flick = race.rng() < numbers.flicks * (car.aggr / 75);
    own.outSince = race.t;
    own.held = car.ffW;
  }
  if (!own.out || own.flick) return;
  // First it starts to move over, then it lets go of its line: both at once is the flick.
  const since = (race.t - own.outSince) / numbers.pullOut;
  const hold = own.held * Math.max(0, Math.min(1, (1 - since) / (1 - numbers.pullHold)));
  // The engine is about to take LET_GO off it.
  if (hold > 0) car.ffW = Math.min(1, hold + LET_GO);
}

/** Just beaten by the car ahead: out of the bend, pull out to the side they leave open. */
function answer(race: R, car: C): void {
  const own = car.ext.battle;
  if (race.t > own.answerUntil || car.passSide !== 0 || own.rival < 0) return;
  const rival = race.cars[own.rival]!;
  const along = (rival.x - car.x) * car.tx + (rival.z - car.z) * car.tz;
  if (!race.racing(rival) || rival.state !== 'drive' || along <= 0 || along > numbers.answerFrom || rival.path !== car.path) return;
  if (Math.abs(race.pathOf(car).ks[car.i]!) > BEND) return;
  car.passSide = rival.d > 0 ? -1 : 1;
  car.passTarget = rival.idx;
  car.passTimer = 5;
}

/**
 * The next car up the road in its own lane, or undefined: the one it queues behind. A car in another lane is one to
 * race, not to wait for.
 */
export function inLaneAhead(race: R, car: C): C | undefined {
  const line = race.line(car);
  const own = car.d - line.d[car.i]!;
  let next: C | undefined;
  let least = Infinity;
  for (const other of race.cars) {
    const metres = other.progress - car.progress;
    if (metres <= 0 || metres >= least || other.path !== car.path || !race.racing(other)) continue;
    // Measured from the racing line, which crosses the road between one car and the next.
    if (Math.abs(other.d - race.line(other).d[other.i]! - own) < numbers.across) [next, least] = [other, metres];
  }
  return next;
}

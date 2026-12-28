/**
 * The hip check. A driver who is alongside leans on the other car until the bodies touch, and one of them comes off
 * worse: the other car is pushed off its line, or the push comes back at the one who tried. Often nobody gives way.
 *
 * Each try says how it ended in a `lean-over` event: 'gained' (the leaner was behind and is now ahead), 'cost' (it
 * lost a place, or broke something) or 'held'.
 */
import { TICK, type Car, type DriveTarget, type Race } from 'race-manager-3d-engine';
import config from '../../config/street.json' with { type: 'json' };
import { breakPart, brokenness } from './damage.ts';
import { type StreetCar, type StreetRace } from './index.ts';
import { shoved } from './slides.ts';

const { vehicle, lean: numbers } = config;

export interface Leaning {
  /** The car it leans on. */
  car: number;
  /** Race time at which it began. */
  since: number;
  /** Seconds of bodies touching so far. */
  touch: number;
  /** The fastest the two came together sideways (m/s): how hard a hip check it is. */
  force: number;
  /** The push has been decided; what is left is to see who ends up ahead. */
  done: boolean;
  /** Was it behind the other car, in which place, and how broken, when it began? */
  behind: boolean;
  place: number;
  broken: number;
}

type R = Race<StreetCar, StreetRace>;
type C = Car<StreetCar>;

/** The other car seen from this one: metres ahead and metres to the right. */
export function seenFrom(car: C, other: C): { along: number; across: number } {
  const x = other.x - car.x;
  const z = other.z - car.z;
  return { along: x * car.tx + z * car.tz, across: x * -car.tz + z * car.tx };
}

/** Overlapping along the road, with less than `room` metres between the bodies. */
function alongside(car: C, other: C, room: number): boolean {
  const { along, across } = seenFrom(car, other);
  const gap = Math.abs(across) - vehicle.width;
  return Math.abs(along) < vehicle.length * numbers.overlap && gap > -0.3 && gap < room;
}

/** The nearest car it could lean on, or null. A team never calls for one on its other car. */
export function canLeanOn(race: R, car: C, called = false): C | null {
  if (car.ext.leaning || car.path !== 'main' || car.state !== 'drive' || car.finished || car.lap < 1) return null;
  let best: C | null = null;
  let least = Infinity;
  for (const other of race.cars) {
    if (other === car || other.path !== 'main' || other.state !== 'drive' || other.finished || !alongside(car, other, numbers.room)) continue;
    if (other.entry.driver.team === car.entry.driver.team && (called || car.ext.swap || other.ext.swap)) continue;
    const metres = Math.abs(seenFrom(car, other).across);
    if (metres < least) [best, least] = [other, metres];
  }
  return best;
}

export function startLeaning(race: R, car: C, other: C): void {
  car.ext.leaning = {
    car: other.idx,
    since: race.t,
    touch: 0,
    force: 0,
    done: false,
    behind: car.progress < other.progress,
    place: race.positionOf(car.idx),
    broken: brokenness(car),
  };
  race.event('lean', [car.idx, other.idx], car.lap);
}

/** Still behind, and not getting past by itself. */
const stuck = (car: C, other: C): boolean => other.progress > car.progress && car.v < other.v;

/** Once a step: drivers who are behind someone alongside may try it, and tries in progress go on. */
export function leanings(race: R): void {
  for (const car of race.cars) {
    const { leaning } = car.ext;
    if (leaning) follow(race, car, leaning);
    else if ((car.passSide || car.ext.battle.foe >= 0) && race.t > car.ext.calm) {
      const other = canLeanOn(race, car);
      if (other && stuck(car, other) && race.rng() < numbers.perSecond * (car.aggr / 75) * TICK) startLeaning(race, car, other);
    }
  }
}

/**
 * How fast the two come together (m/s), `across` being how far the other is to the right. Each car's own speed across the
 * road: side by side round a bend they point in different directions, and that is not a hit.
 */
export const closing = (car: Pick<C, 'dDot'>, other: Pick<C, 'dDot'>, across: number): number => (car.dDot - other.dDot) * Math.sign(across);

function follow(race: R, car: C, leaning: Leaning): void {
  const other = race.cars[leaning.car]!;
  if (!leaning.done) {
    const { along, across } = seenFrom(car, other);
    leaning.force = Math.max(leaning.force, closing(car, other, across));
    if (Math.abs(across) < vehicle.width + 0.12 && Math.abs(along) < vehicle.length) leaning.touch += TICK;
    if (leaning.touch >= numbers.touch) decide(race, car, other, across > 0 ? 1 : -1, leaning.force);
    if (leaning.touch >= numbers.touch || race.t - leaning.since > numbers.longest || !alongside(car, other, numbers.room + 1)) leaning.done = true;
    return;
  }
  if (race.t - leaning.since < numbers.settle && !car.finished && !other.finished) return;
  const ahead = !race.racing(other) || car.progress > other.progress;
  const cost = race.positionOf(car.idx) > leaning.place || brokenness(car) > leaning.broken || !race.racing(car);
  race.event('lean-over', [car.idx, other.idx], leaning.touch, leaning.behind && ahead ? 'gained' : cost ? 'cost' : 'held');
  car.ext.leaning = null;
  car.ext.calm = race.t + numbers.pause;
}

/** Who comes off worse? `side`: +1 if the other car is on the right. */
function decide(race: R, car: C, other: C, side: number, force: number): void {
  const edge = (car.entry.driver.ratings.racecraft - other.entry.driver.ratings.racecraft) / 100;
  const luck = race.rng();
  if (luck < numbers.works + edge) knock(race, other, side, force);
  else if (luck > 1 - numbers.backfires + edge) {
    knock(race, car, -side, force);
    // The wall is right there on a street circuit.
    if (race.rng() < numbers.wall) breakPart(race, car, side > 0 ? 'coverFL' : 'coverFR', 1);
  }
}

/** Pushed off its line: it has to catch the car and lift. What that looks like is in slides.ts. */
function knock(race: R, car: C, dir: number, force: number): void {
  shoved(race, car, dir, force, numbers.loss * (0.7 + 0.6 * race.rng()), numbers.knock);
  car.passSide = 0;
}

/** Steer into the other car while it lasts. */
export function leanInto(car: C, target: DriveTarget): void {
  const { leaning } = car.ext;
  if (leaning && !leaning.done) target.lean = { car: leaning.car, by: numbers.by };
}

/** Are these two leaning on each other right now? Then their touches are part of the game. */
export const isLeaning = (a: C, b: C): boolean =>
  (a.ext.leaning?.car === b.idx && !a.ext.leaning.done) || (b.ext.leaning?.car === a.idx && !b.ext.leaning.done);

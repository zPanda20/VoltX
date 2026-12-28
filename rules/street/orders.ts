/**
 * What a team can ask of a driver beside the energy calls: how hard to race, before the start and during the race, and to let
 * the teammate past. And the dive on the car ahead, which a driver decides on alone.
 */
import { TICK, type Car, type Race } from 'race-manager-3d-engine';
import config from '../../config/street.json' with { type: 'json' };
import { neutral } from './conditions/index.ts';
import { breakPart, brokenness } from './damage.ts';
import { seenFrom } from './lean.ts';
import type { StreetCar, StreetRace } from './index.ts';
import { runsWide } from './slides.ts';

const { aggression: hands, dive: numbers, swap, vehicle } = config;
/** Room to the edge of the road from the middle of a car, and how far beside another one the engine passes it (m). */
const EDGE = 1.1;
const LANE = 2.7;

type R = Race<StreetCar, StreetRace>;
type C = Car<StreetCar>;

/** How hard a team wants its driver to race. Balanced is the driver's own way. */
export const AGGRESSIONS = ['clean', 'balanced', 'hard'] as const;
export type Aggression = (typeof AGGRESSIONS)[number];

/** The driver's aggression for this race, 0 to 100. */
export const aggressionOf = (rating: number, asked: Aggression | undefined): number =>
  asked === 'clean' || asked === 'hard' ? Math.max(hands.least, Math.min(hands.most, rating + hands[asked])) : rating;

/** A dive on the car ahead. */
export interface Dive {
  /** The car it goes for. */
  car: number;
  since: number;
  /** Its place, and how broken it was, when it began. */
  place: number;
  broken: number;
  /** Null while it waits for a corner. Then: does the move stick, or does the car run wide? */
  sticks: boolean | null;
  /** It is out of control enough to bend its nose if it meets the other car. */
  hits: boolean;
  /** From the move on: progress (m) at the slowest point of the corner. */
  corner: number;
}

/** A team order to let the teammate past. */
export interface Swap {
  car: number;
}

/** The next corner heavy enough for a pass: metres until a car flat out brakes for it (below zero: it is braking), and until its slowest point. */
function heavy(race: R, car: C): { brake: number; end: number } {
  const lap = race.lapLength;
  const next = { brake: Infinity, end: Infinity };
  for (const zone of race.state.energy!.zones) {
    if (zone.drop < config.energy.passDrop) continue;
    const end = (((zone.end - car.s) % lap) + lap) % lap;
    if (end < next.end) Object.assign(next, { end, brake: end - ((((zone.end - zone.brake) % lap) + lap) % lap) });
  }
  return next;
}

const onRoad = (car: C): boolean => car.path === 'main' && car.state === 'drive' && !car.finished;
const mates = (a: C, b: C): boolean => a !== b && a.entry.driver.team === b.entry.driver.team;

/**
 * Does a driver who is going for the car ahead make a dive of it at this corner? By aggression: a clean one hardly ever,
 * one with its elbows out often. A team says how hard its driver races, never when to dive (Luke).
 */
function mayDive(race: R, car: C): void {
  // `lap` is 0 up to the line and 1 on the first lap.
  if (neutral(race) || !onRoad(car) || !car.ext.attacks || car.ext.empty || car.ext.call === 'save' || car.ext.swap || car.ext.series?.mode?.goes || car.lap < 2) return;
  const other = race.cars[car.ext.behind];
  if (!other || !onRoad(other) || mates(car, other) || inTruce(race, car, other) || other.progress - car.progress > numbers.near) return;
  const { brake } = heavy(race, car);
  if (brake > numbers.pullsOut || brake < numbers.brakes) return;
  const keen = car.aggr / 75;
  if (race.rng() >= numbers.perSecond * keen * keen * TICK) return;
  car.ext.dive = { car: other.idx, since: race.t, place: race.positionOf(car.idx), broken: brokenness(car), sticks: null, hits: false, corner: 0 };
}

/** Is it in the move itself, on the brakes later than the other? */
export const lunges = (car: C): boolean => car.ext.dive !== null && car.ext.dive.sticks !== null && car.progress < car.ext.dive.corner;

/** Has it been dived on, with a move that sticks? Then it has to leave the inside. */
export const divedOn = (race: R, car: C): boolean => race.cars.some((other) => other.ext.dive?.car === car.idx && other.ext.dive.sticks === true && lunges(other));

/** Once a step: who dives, and the dives that are on. */
export function dives(race: R): void {
  for (const car of race.cars) {
    const { dive } = car.ext;
    if (!dive) {
      mayDive(race, car);
      continue;
    }
    const other = race.cars[dive.car]!;
    const gap = other.progress - car.progress;
    if (dive.sticks !== null) {
      if (dive.hits && onRoad(car) && onRoad(other) && meets(car, other)) {
        dive.hits = false;
        race.event('contact', [car.idx, other.idx], Math.max(0, car.v - other.v), 'side');
        breakPart(race, car, 'nose', 1);
      }
      // It is judged a little after the corner: a car that runs wide may lose the place again.
      if (car.progress > dive.corner + numbers.judged || !onRoad(car)) over(race, car, dive);
      continue;
    }
    if (neutral(race) || !onRoad(car) || !onRoad(other) || gap < 0 || gap > numbers.lost || car.ext.call === 'save' || race.t - dive.since > numbers.waits) {
      over(race, car, dive);
      continue;
    }
    const { brake, end } = heavy(race, car);
    if (brake > numbers.pullsOut || brake < -numbers.brakes || gap > numbers.near) continue;
    // Up the inside, or round the outside when the other covers that.
    const corner = race.line(car).corners.find(({ exit }) => exit > (car.s + end) % race.lapLength) ?? race.line(car).corners[0]!;
    const { along, across } = seenFrom(car, other);
    const room = race.pathOf(car).halfAt(car.s) - EDGE;
    const side = Math.abs(car.d + across + corner.dir * LANE) <= room ? corner.dir : -corner.dir;
    Object.assign(car, { passSide: side, passTarget: other.idx, passTimer: 3 });
    // It only goes when it has pulled out and is close enough.
    if (brake > numbers.brakes || along > numbers.reach || Math.abs(across) < vehicle.width) continue;
    const { ratings } = car.entry.driver;
    // Good hands help, and so does going in with conviction. From further back it is a longer shot.
    const chance = numbers.sticks + (ratings.racecraft - other.entry.driver.ratings.racecraft) / 100 + ((car.aggr - 70) / 100) * numbers.nerve - (numbers.far * Math.max(0, along)) / numbers.reach;
    dive.sticks = race.rng() < chance;
    dive.corner = car.progress + end;
    race.event('dive', [car.idx, other.idx], car.lap);
    if (dive.sticks) continue;
    // Too late on the brakes: it runs out to the wall, and now and then into the other car, if that is still there.
    runsWide(race, car, -corner.dir, dive.corner, numbers.loss);
    dive.hits = race.rng() < numbers.hits;
  }
}

/** Its nose is against the other car, or as good as. */
function meets(car: C, other: C): boolean {
  const { along, across } = seenFrom(car, other);
  return along > 0 && along < vehicle.length + numbers.touch && Math.abs(across) < vehicle.width + numbers.touch;
}

function over(race: R, car: C, dive: Dive): void {
  const other = race.cars[dive.car]!;
  const ahead = race.racing(car) && (!race.racing(other) || car.progress > other.progress);
  const cost = !race.racing(car) || race.positionOf(car.idx) > dive.place || brokenness(car) > dive.broken;
  race.event('dive-over', [car.idx, other.idx], car.lap, dive.sticks === null ? 'off' : ahead ? 'gained' : cost ? 'cost' : 'held');
  car.ext.dive = null;
}

/** Let the teammate past, or (`false`) don't after all. True, or why not. */
export function callSwap(race: R, car: C, value: unknown): true | string {
  if (value === false) {
    if (!car.ext.swap) return 'it is not waiting for its teammate';
    swapped(race, car, 'off');
    return true;
  }
  const mate = race.cars.find((other) => mates(car, other));
  if (!mate || !race.racing(mate) || mate.ext.empty) return 'its teammate is out';
  if (!onRoad(car) || !onRoad(mate)) return 'one of them is not on the road';
  if (mate.progress > car.progress) return 'its teammate is ahead already';
  if (car.progress - mate.progress > swap.within * Math.max(swap.least, mate.v)) return 'its teammate is too far back';
  if (lunges(car)) return 'it is diving into the corner';
  if (car.ext.dive) over(race, car, car.ext.dive);
  if (!car.ext.swap) race.event('swap', [car.idx, mate.idx], car.lap);
  car.ext.swap = { car: mate.idx };
  return true;
}

function swapped(race: R, car: C, note: 'done' | 'off'): void {
  race.event('swap-over', [car.idx, car.ext.swap!.car], car.lap, note);
  car.ext.swap = null;
}

/** Once a step: the team orders. */
export function swaps(race: R): void {
  for (const car of race.cars) {
    if (!car.ext.swap) continue;
    const mate = race.cars[car.ext.swap.car]!;
    if (!race.racing(car) || !race.racing(mate) || car.finished || mate.ext.empty || car.path !== 'main' || mate.path !== 'main') swapped(race, car, 'off');
    else if (mate.progress > car.progress + swap.clear) {
      // Neither wants the place back.
      for (const c of [car, mate]) Object.assign(c.ext.battle, { rival: -1, answerUntil: 0 });
      Object.assign(car.ext, { truce: { car: mate.idx, until: race.t + swap.truce } });
      swapped(race, car, 'done');
    }
  }
}

/** Coming past on a team order: the car ahead is told to let it by. */
export const comesBy = (race: R, car: C): boolean => race.cars[car.ext.behind]?.ext.swap?.car === car.idx;

/** Off the power for the teammate: only once nobody else is between them, or those would come past as well. */
export function makesWay(race: R, car: C): boolean {
  if (!car.ext.swap) return false;
  const mate = race.cars[car.ext.swap.car]!;
  if (mate.ext.behind !== car.idx || mate.state !== 'drive') return false;
  const gap = car.progress - mate.progress;
  // Close or level it rolls. Further ahead it drives a little slower than the other, so that the rest of the field stays behind.
  return gap < swap.rolls || car.v > mate.v * swap.slower;
}

/** It has just let this one by. */
export const inTruce = (race: R, car: C, other: C | undefined): boolean => !!other && car.ext.truce?.car === other.idx && race.t < car.ext.truce.until;

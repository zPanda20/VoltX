/**
 * Full course yellow. When a car stops on the track, or a big part comes off, the marshals call one: a few seconds of
 * warning in which the whole field comes down to the same low speed, and then nobody may pass. Everyone keeps their distance to the
 * others, so nobody loses what they have built up. When the track is clear it goes green, and who wakes up first has a chance.
 *
 * Events: `yellow` (called; value: the seconds until it holds, note: `stopped` or `debris`), `yellow-ends` (value: the seconds until green)
 * and `green`.
 */
import { TICK, type Car, type DriveTarget, type Race } from 'race-manager-3d-engine';
import config from '../../../config/street.json' with { type: 'json' };
import type { StreetCar, StreetRace } from '../index.ts';
import { asked, drawn } from './index.ts';
import { behindSafetyCar, comesOut, leadsField, mustWait, OPEN, type SafetyCar } from './safetyCar.ts';

const { yellow: numbers } = config.conditions;

/** One yellow, by race time. */
export interface Yellow {
  /** When the marshals call it, from when it holds, and when it goes green. */
  calledAt: number;
  from: number;
  until: number;
  /** The car it is for, and why. */
  car: number;
  why: 'stopped' | 'debris';
  /** What has been said so far. */
  told: 'nothing' | 'called' | 'ends' | 'green';
  /** The order in which the cars stay, first to last: from the moment it holds. A car that goes to the pits leaves it. */
  order: number[] | null;
  /** There when a safety car leads the field instead of the low speed for all. Then `until` is only known once it goes in. */
  safety?: SafetyCar;
  /** For each car in the pit lane: the ones that were ahead of it when it went in, or when the yellow came. */
  inPits: Record<number, number[]>;
}

export interface YellowState {
  /** Cars that have stopped, and the big parts lost by each car: what the marshals have dealt with. */
  seen: number[];
  broken: number[];
  /** Numbers drawn so far. */
  draws: number;
  now: Yellow | null;
  /** One called for since the last went green: it gets its turn when that one is over. */
  next: Yellow | null;
  /** The cars that were in the pit lane while a safety car led the field: they come out behind the line. There once one has. */
  shut?: number[];
}

type R = Race<StreetCar, StreetRace>;
type C = Car<StreetCar>;

export const newYellows = (): YellowState => ({ seen: [], broken: [], draws: 0, now: null, next: null });

/** The yellow that is out or has been called, or null. */
export const underYellow = (race: R): Yellow | null => {
  const now = race.state.conditions?.yellow?.now;
  return now && now.told !== 'nothing' && now.told !== 'green' ? now : null;
};

/** Is racing off: slow, and no passing? Attack Mode, too, asks here. */
export const neutral = (race: R): boolean => {
  const now = underYellow(race);
  return now !== null && race.t >= now.from && race.t < now.until;
};

/** Parts that lie on the road once they are off. */
const lost = ({ ext: { parts } }: C): number => (parts.nose === 2 ? 1 : 0) + (parts.tail === 2 ? 1 : 0);

/** Once a step: is there something on the road, and how far is the yellow for it? */
export function watch(race: R, state: YellowState): void {
  const draw = (): number => drawn(race.setup.seed, 2, state.draws++);
  for (const car of race.cars) {
    const parts = lost(car);
    // Repaired in the pits it goes down again.
    const fell = parts > (state.broken[car.idx] ?? 0);
    state.broken[car.idx] = parts;
    if (car.state === 'retired' && !state.seen.includes(car.idx)) {
      state.seen.push(car.idx);
      if (car.path === 'main') call(race, state, car, 'stopped', draw);
    } else if (fell && race.racing(car) && car.path === 'main' && draw() < numbers.debris) call(race, state, car, 'debris', draw);
  }
  if (state.shut) state.shut = state.shut.filter((idx) => race.cars[idx]!.path === 'pit' && race.racing(race.cars[idx]!));
  const { now } = state;
  if (!now) return;
  if (now.told === 'nothing' && race.t >= now.calledAt) {
    // The leader may have got to the last laps in the meantime.
    if (late(race)) return void (state.now = null);
    now.told = 'called';
    race.event('yellow', [now.car], now.from - race.t, now.why);
    if (now.safety) race.event('safety-car', [now.car], now.from - race.t);
    // A stop is cheap now: whoever has just gone past the point where it is decided thinks again.
    const { track } = race;
    const way = track.branch('pit');
    for (const car of race.cars) if (way && car.path === 'main' && car.branch !== 'pit' && way.out.mainS - car.s > config.pit.lineUpAt / 2) delete car.branchDecided.pit;
  }
  if (now.safety && (now.told === 'called' || now.told === 'ends') && race.t >= now.from) leadsField(race, now, now.safety);
  if (now.told === 'called' && race.t >= now.until - (now.safety ? config.conditions.safety.ends : numbers.ends)) {
    now.told = 'ends';
    race.event('yellow-ends', [], now.until - race.t);
  }
  if (now.told === 'ends' && race.t >= now.until) {
    now.told = 'green';
    race.event('green', []);
  }
  if (now.told === 'green' && race.t >= now.until + 1) {
    state.now = state.next;
    state.next = null;
  }
  if (!neutral(race)) return;
  now.order ??= race.order.filter((idx) => race.racing(race.cars[idx]!) && race.cars[idx]!.path === 'main');
  now.order = now.order.filter((idx) => race.cars[idx]!.path === 'main' && race.racing(race.cars[idx]!));
  if (now.safety) {
    const shut = (state.shut ??= []);
    for (const car of race.cars) if (car.path === 'pit' && race.racing(car) && car.s < exitOf(race) && !shut.includes(car.idx)) shut.push(car.idx);
  }
  // Back from the pits a car joins the line where it comes out.
  for (const car of race.cars) {
    if (car.path !== 'main' || !race.racing(car)) {
      now.inPits[car.idx] ??= now.order.filter((idx) => race.cars[idx]!.progress > car.progress);
      continue;
    }
    delete now.inPits[car.idx];
    if (now.order.includes(car.idx)) continue;
    const behind = now.order.findIndex((idx) => race.cars[idx]!.progress < car.progress);
    now.order.splice(behind < 0 ? now.order.length : behind, 0, car.idx);
  }
  for (const { ext } of race.cars) {
    // Nobody starts leaning on another car, and nobody has a place to win back from before.
    ext.calm = Math.max(ext.calm, race.t + 1);
    ext.battle.answerUntil = 0;
  }
}

/** So near the end that the marshals leave it at waved flags: a race should be won at speed. */
const late = (race: R): boolean => race.cars.some((car) => car.finished || car.progress > (race.setup.laps - numbers.lastLaps) * race.lapLength);

function call(race: R, state: YellowState, car: C, why: Yellow['why'], draw: () => number): void {
  const between = ([from, to]: number[]): number => from! + (to! - from!) * draw();
  if (late(race) || race.t < race.startTime) return;
  const calledAt = race.t + between(numbers.reacts);
  const until = calledAt + numbers.counts + between(numbers.lasts);
  const { now } = state;
  const out = now && now.told !== 'green' ? now : state.next;
  if (!out) {
    const yellow: Yellow = { calledAt, from: calledAt + numbers.counts, until, car: car.idx, why, told: 'nothing', order: null, inPits: {} };
    if (asked(race.setup).safetyCar && why === 'stopped' && comesOut(race, draw())) {
      yellow.safety = { at: null, v: 0, cleared: until };
      yellow.until = OPEN;
    }
    if (now) state.next = yellow;
    else state.now = yellow;
    return;
  }
  // One more to clear while the first is still out: it takes longer.
  if (out.safety) {
    out.safety.cleared = Math.max(out.safety.cleared, until);
    out.until = OPEN;
  } else out.until = Math.max(out.until, until);
  if (out.told !== 'ends') return;
  // Green was seconds away, but it stays yellow.
  out.told = 'called';
  race.event('yellow', [car.idx], 0, why);
}

/** Seconds after green until this driver goes: better for good starters. */
const wakes = (race: R, car: C, now: Yellow): number =>
  numbers.greenBase + numbers.greenSpread * (1 - car.entry.driver.ratings.starts / 100 + 0.6 * drawn(race.setup.seed, 3 + car.idx, Math.round(now.until * 60)));

/**
 * In `drive`: true when the car drives under the yellow, slow and in its place. It follows its line, and still
 * goes round a car that stands in the way or crawls.
 */
export function drivesUnderYellow(race: R, car: C, target: DriveTarget): boolean {
  const now = race.state.conditions?.yellow?.now;
  if (!now || now.told === 'nothing') return false;
  if (race.t < now.from) {
    // During the warning everyone comes down together, to be at the low speed when it holds.
    target.v = Math.min(target.v, numbers.speed + numbers.slows * (now.from - race.t));
    return false;
  }
  if (race.t >= now.until + wakes(race, car, now)) return false;
  const e = car.ext;
  e.rolls = false;
  e.attacks = false;
  const { safety } = now;
  if (safety) behindSafetyCar(race, car, target, now, safety);
  else target.v = Math.min(target.v, Math.max(numbers.speed, car.v - numbers.slows * TICK));
  if (e.empty) target.v = Math.min(target.v, 8);
  if (!neutral(race)) return true;
  if (car.passSide && !crawls(race.cars[car.passTarget])) car.passSide = 0;
  const place = now.order?.indexOf(car.idx) ?? -1;
  for (let i = 0; i < place; i++) {
    const other = race.cars[now.order![i]!]!;
    const ahead = other.progress - car.progress;
    if (crawls(other) || ahead > config.vehicle.length + 1 || ahead < -numbers.holds) continue;
    // Beside or past a car that was ahead: let it go first.
    target.v = Math.min(target.v, other.v * numbers.gives);
  }
  return true;
}

/** Where cars wait in the pit lane when its end is shut: just before the speed limit ends. */
const exitOf = (race: R): number => (race.track.def.data as { pitLimit: { to: number } }).pitLimit.to - 3;

/**
 * What a stop costs a driver who comes to the pits now, under a yellow or behind a safety car, in seconds of racing. `usual`: what it costs
 * while the others race, `stands`: how long the car is in its box, `box`: how far down the lane that is (m). Null when there is no yellow.
 *
 * Nobody is told how long it will last, so a driver reckons with the usual time until the end is announced.
 */
export function stopUnderYellow(race: R, car: C, usual: number, stands: number, box: number): number | null {
  const now = underYellow(race);
  const lane = race.track.branch('pit');
  if (!now || !lane) return null;
  const lasts = now.told === 'ends' ? now.until - race.t : Math.max(numbers.ends, now.from - race.t + (now.safety ? config.conditions.safety.usual : (numbers.lasts[0]! + numbers.lasts[1]!) / 2));
  const togo = (((lane.out.mainS - car.s) % race.lapLength) + race.lapLength) % race.lapLength;
  const speed = now.safety ? config.conditions.safety.speed : numbers.speed;
  // What is left of it when the car turns in, and the seconds before the box and from there to the end of the speed limit.
  const left = lasts - togo / speed;
  const [before, after] = [box / speed, Math.max(1, exitOf(race) - box) / speed];
  const under = (from: number, takes: number): number => Math.max(0, Math.min(1, (left - from) / takes));
  if (!now.safety) {
    // The others do few metres meanwhile, and each is worth less than a second. What falls after the green costs what it always does.
    const pace = race.lapLength / race.state.lapTime!;
    const through = Math.max(0, lane.path.length - lane.bypassed) / 2;
    const { pitLoss } = race.state;
    // From when, how long, metres lost under it, and its part of the usual cost.
    const parts = [
      [0, before, through, pitLoss / 2],
      [before, stands, speed * (stands + numbers.halts), stands],
      [before + stands, after, through, pitLoss / 2],
    ] as const;
    return parts.reduce((sum, [from, takes, metres, part]) => {
      const share = under(from, takes);
      return sum + (share * metres) / pace + ((1 - share) * usual * part) / (pitLoss + stands);
    }, 0);
  }
  if (left <= 0) return usual;
  // The end of the lane is shut until the line has gone by: it costs every place, whatever is done in the box.
  const order = now.order ?? race.order.filter((idx) => race.racing(race.cars[idx]!) && race.cars[idx]!.path === 'main');
  const behind = Math.max(0, order.length - 1 - order.indexOf(car.idx));
  return Math.min(usual, behind * config.conditions.safety.place + (1 - under(before, stands)) * stands);
}

/** In `drive`, for a car in the pit lane: no faster than those on the lap, also on its way out, or a stop would win places. */
export function pitsUnderYellow(race: R, car: C, target: DriveTarget): void {
  const exit = exitOf(race);
  const shut = race.state.conditions?.yellow?.shut;
  if (shut?.includes(car.idx)) {
    const waits = mustWait(race, car);
    // Standing there, or behind one that does, isn't a jam.
    if (car.ext.stop !== null && car.ext.stop <= 0) car.parked = waits && car.v < 0.2;
    if (waits) {
      target.v = Math.min(target.v, car.s > exit - 0.3 ? 0 : Math.max(1.5, race.brakingSpeed(car, exit - car.s)));
      return;
    }
    // At the exit with a free road: go, and don't stop again on the way out. Until then it is held, also when those behind have nudged it over the line.
    if (car.s > exit - 5) shut.splice(shut.indexOf(car.idx), 1);
  }
  const now = underYellow(race);
  if (!now) return;
  // Behind a safety car the others hurry to catch up.
  const usual = now.safety ? config.conditions.safety.catches : numbers.speed;
  const most = race.t < now.from ? numbers.speed + numbers.slows * (now.from - race.t) : Math.max(usual, car.v - numbers.slows * TICK);
  target.v = Math.min(target.v, most);
  // On some tracks the pit lane is the shorter way. There it waits for whoever was ahead.
  for (const idx of now.inPits[car.idx] ?? []) {
    const other = race.cars[idx]!;
    if (other.path !== 'main' || !race.racing(other) || crawls(other)) continue;
    const ahead = other.progress - car.progress;
    if (ahead < config.vehicle.length + 1 && ahead > -numbers.holds * 5) target.v = Math.min(target.v, other.v * numbers.waits);
  }
}

/** A car that others may go round, yellow or not. */
export const crawls = (car: C | undefined): boolean => !car || car.state !== 'drive' || car.ext.empty;

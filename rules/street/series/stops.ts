/**
 * The compulsory stop: a charge (pit boost), or a change to a second car. It has to be made within a window after half distance.
 * When exactly is the team's or the driver's choice; at the end of the window every driver comes in.
 */
import type { Car, Race } from 'race-manager-3d-engine';
import config from '../../../config/street.json' with { type: 'json' };
import { saves, type EnergyMap } from '../energy.ts';
import type { StreetCar, StreetRace } from '../index.ts';
import { TIMINGS, type Timing } from './index.ts';

const { stop: numbers, pitBoost, carSwap } = config.series;

type R = Race<StreetCar, StreetRace>;
type C = Car<StreetCar>;

export type StopKind = 'boost' | 'swap';
export interface StopState {
  /** At the end of which lap it means to come in, or came in (1 is the first). */
  at: number;
  /** Laps done, counted in work, when it was made, or null before. */
  made: number | null;
  /** On its way through the pits to make it. */
  serves: boolean;
}

/** The laps at whose end the stop can be made. */
export function stopWindow(laps: number): { from: number; to: number } {
  const from = Math.max(2, Math.ceil(numbers.opens * laps));
  return { from, to: Math.max(from, Math.min(laps - 1, Math.floor(numbers.closes * laps))) };
}

/** Everyone gets a lap. The cars of a team share a box, so for a charge they come in on different laps. */
export function planStops(race: R): void {
  const { kind, from, to } = race.state.series!.stop!;
  const lapOf: Record<Timing, number> = { early: from, middle: Math.round((from + to) / 2), late: to };
  const taken = new Map<string, number>();
  for (const car of race.cars) {
    const drawn = race.rng();
    const asked = (car.entry.calls as { stop?: unknown } | undefined)?.stop;
    const timing = TIMINGS.find((t) => t === asked);
    const { team } = car.entry.driver;
    const mate = taken.get(team);
    let at = timing ? lapOf[timing] : kind === 'swap' && drawn < numbers.middle ? lapOf.middle : from + Math.floor(drawn * (to - from + 1) * 0.999);
    if (!timing && kind === 'boost' && at === mate) at = at < to ? at + 1 : Math.max(from, at - 1);
    taken.set(team, at);
    car.ext.series!.stop = { at, made: null, serves: false };
  }
}

/** The lap at whose end it can next turn into the pits: past the way in it is the lap after. */
const nextChance = (race: R, car: C): number => car.lap + (car.s < race.track.branch('pit')!.out.mainS ? 0 : 1);

/**
 * At the end of which lap it makes its compulsory stop, or made it. A call from the team moves it, for as long as the call
 * stands: the battery is then planned for that lap.
 */
export function stopsAt(race: R, car: C): number {
  const { at, made } = car.ext.series!.stop!;
  if (made !== null || car.path !== 'main' || !car.ext.told) return at;
  const { from, to } = race.state.series!.stop!;
  const next = nextChance(race, car);
  return Math.min(to, car.ext.told === 'box' ? Math.max(from, next) : Math.max(at, next + 1));
}

/** Laps from here that the battery in the car has to last: to the flag, or to the change of cars. */
export function lapsOfBattery(race: R, car: C): number {
  const swaps = stopDue(car) && race.state.series!.stop!.kind === 'swap';
  return (swaps ? stopsAt(race, car) - 1 + outOf(race) : race.setup.laps) - car.progress / race.lapLength;
}

/** Has this car's compulsory stop still to come? */
export const stopDue = (car: C): boolean => car.ext.series?.stop != null && car.ext.series.stop.made === null;

/** Laps from here to the end of the first one on which it can make its stop: what is broken can wait for that. Null when no stop is due. */
export const untilStop = (race: R, car: C): number | null => (stopDue(car) ? Math.max(0, race.state.series!.stop!.from - car.progress / race.lapLength) : null);

/** The pit entry comes up. Does it come in for its compulsory stop? `slower`: what is broken costs it this share of its speed. `cheap`: is a stop far cheaper now than later? */
export function wantsStop(race: R, car: C, told: 'box' | 'stay' | null, slower: number, cheap: () => boolean): boolean {
  if (!stopDue(car)) return false;
  const { from, to, kind } = race.state.series!.stop!;
  const stop = car.ext.series!.stop!;
  const { lap } = car;
  if (lap < from) return false;
  // The last chance, or a battery that won't last another lap: whatever the team has said.
  if (lap >= to || (kind === 'swap' && car.ext.energy < needsForLap(race, car))) return true;
  if (told) return told === 'box';
  if (cheap()) return true;
  const mate = race.cars.some((c) => c !== car && c.entry.driver.team === car.entry.driver.team && (c.path === 'pit' || (race.racing(c) && c.ext.series!.stop!.at === lap && c.branchDecided.pit === c.lap && c.lap === car.lap)));
  // A teammate in the box: once round again. For a change of cars both can stand there.
  return (slower >= numbers.hurt || lap >= stop.at) && !(mate && kind === 'boost');
}

/** Told to come in before the window opens: the stop would not count, so it waits for the first lap on which it does. */
export const tooEarly = (race: R, car: C): boolean => stopDue(car) && car.lap < race.state.series!.stop!.from;

/** It stays out this time round: the battery has to last a lap longer than it thought. */
export function staysOut(race: R, car: C): void {
  const stop = car.ext.series?.stop;
  if (stopDue(car) && stop && car.lap >= stop.at) stop.at = Math.min(race.state.series!.stop!.to, car.lap + 1);
}

/**
 * What has to be in the battery to go round once more, as a share of it: what a lap takes at the very least. To a lap that is
 * further than a battery reaches with all the saving there is, it takes `enough` times that.
 */
export function needsForLap(race: R, car: C): number {
  const { shares, lap, battery } = race.state.energy!;
  const least = (shares.at(-1)! * lap) / battery;
  return least * car.ext.uses * ((car.lap + outOf(race)) * least > 1 ? carSwap.enough : 1);
}

/** Into the pit lane, for whatever reason: within the window it makes its stop there too. */
export function intoPits(race: R, car: C): void {
  // On some tracks the lap ends before the box: this is the lap it came in on.
  if (stopDue(car) && car.lap >= race.state.series!.stop!.from) Object.assign(car.ext.series!.stop!, { at: car.lap, serves: true });
}
const serves = (car: C): boolean => car.ext.series?.stop?.serves === true;

/** Is it in to change to its second car? */
export const swapsCar = (race: R, car: C): boolean => serves(car) && race.state.series!.stop!.kind === 'swap';

/** Seconds the car stands, when `repairs` is what mending it takes with the stop's own few seconds. */
export function stands(race: R, car: C, repairs: number): number {
  return serves(car) ? compulsory(race, repairs) : repairs;
}
/** The same for the compulsory stop, made or still to come. */
export const compulsory = (race: R, repairs: number): number => (race.state.series!.stop!.kind === 'swap' ? carSwap.stand : Math.max(repairs, chargeTime(race)));

/** A charge gives `gain` of the race's battery, at the charger's power. So it takes as long for its race as a real one for a full race. */
export const chargeTime = (race: R): number => {
  const { usable, raceKm } = config.energy;
  return config.pit.stand + (pitBoost.gain * usable * 3600 * race.setup.laps * race.lapLength) / (raceKm * 1000) / pitBoost.kilowatts;
};

/** The stop is over: the battery is fuller, or it is another car. `work`: laps done, counted in work. */
export function served(race: R, car: C, work: number): void {
  if (!serves(car)) return;
  const e = car.ext;
  const { kind } = race.state.series!.stop!;
  e.energy = refilled(kind, e.energy, race.setup.laps - work, race.setup.laps);
  if (kind === 'swap') Object.assign(e, { attacked: 0, owes: false });
  e.empty = false;
  Object.assign(e.series!.stop!, { made: work, serves: false });
  race.event(kind === 'swap' ? 'car-swap' : 'pit-boost', [car.idx], e.series!.stop!.at);
}

/** At the flag: the stop was not made. */
export function unserved(race: R, car: C): void {
  if (stopDue(car)) race.addPenalty(car, numbers.penalty, 'no stop');
}

/** The battery as a driver plans with it: how much is left of it, how far through the stretch it has to last the car is, and what that stretch takes. */
export interface Tank {
  left: number;
  done: number;
  laps: number;
  map: EnergyMap;
}

/** The same track with another battery for another distance. `finale`: does it end with the race? */
function stretch(map: EnergyMap, battery: number, laps: number, last: boolean): EnergyMap {
  return { ...map, ...saves(map.lap * laps, battery), finale: last ? config.energy.finale : 0 };
}

/** A compulsory stop as far as planning goes. `out`: how far round the lap the way into the pits begins, as a share of it. */
export interface StopPlan extends Pick<StopState, 'at' | 'made'> {
  kind: StopKind;
  out: number;
}
/** This car's stop, or null when the race has none. */
export function stopOf(race: R, car: C): StopPlan | null {
  const stop = car.ext.series?.stop;
  return stop ? { kind: race.state.series!.stop!.kind, at: stopsAt(race, car), made: stop.made, out: outOf(race) } : null;
}
/** How far round the lap the pit lane begins. */
export const outOf = (race: R): number => race.track.branch('pit')!.out.mainS / race.lapLength;

/**
 * - Without a compulsory stop: the battery and the race.
 * - A charge counts from the start: a driver knows it is coming.
 * - With a second car there are two batteries, one to the stop and one from there to the flag. What is left in the first car is lost,
 *   and the second one is charged for the laps that are left.
 */
export function tankAt(map: EnergyMap, laps: number, stop: StopPlan | null, left: number, work: number): Tank {
  if (!stop) return { left, done: work, laps, map };
  if (stop.kind === 'boost') {
    const all = 1 + pitBoost.gain;
    return { left: (left + (stop.made === null ? pitBoost.gain : 0)) / all, done: work, laps, map: stretch(map, map.battery * all, laps, true) };
  }
  if (stop.made !== null) {
    const togo = laps - stop.made;
    const charge = secondCar(togo, laps);
    return { left: left / charge, done: work - stop.made, laps: togo, map: stretch(map, map.battery * charge, togo, true) };
  }
  // The way into the pits begins before the line. A little more than that, or a car that has fought rolls the last metres.
  const to = Math.max(work + 0.03, stop.at - 1 + stop.out + carSwap.margin);
  return { left, done: work, laps: to, map: stretch(map, map.battery, to, false) };
}
export const tankOf = (race: R, car: C, work: number): Tank => tankAt(race.state.energy!, race.setup.laps, stopOf(race, car), car.ext.energy, work);

/** What is in the second car, as a share of the battery: enough for the laps that are left, with as much saving to do as in the first car. */
const secondCar = (togo: number, laps: number): number => Math.min(1, (carSwap.charge * togo) / laps);
/** What is in the battery after the stop, from what was in it before. `togo`: laps from there to the flag, of the race's `laps`. */
export const refilled = (kind: StopKind, left: number, togo: number, laps: number): number => (kind === 'swap' ? secondCar(togo, laps) : left + pitBoost.gain);
/** Batteries a race takes. */
export const batteries = (stop: StopPlan | null, laps: number): number => 1 + (stop ? refilled(stop.kind, 0, laps - (stop.made ?? stop.at - 1 + stop.out), laps) : 0);

/**
 * The compulsory stop: a charge (pit boost), or a change to a second car. It has to be made within a window. On which lap of
 * it is the team's choice, and with a charge how long the car stands for it. Drivers without a team's word pick a lap just
 * after half distance; at the end of the window every driver comes in.
 */
import type { Car, Race } from 'race-manager-3d-engine';
import config from '../../../config/street.json' with { type: 'json' };
import { saves, type EnergyMap } from '../energy.ts';
import type { StreetCar, StreetRace } from '../index.ts';
import { TIMINGS } from './index.ts';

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
  /** Has the team picked the lap? Then a cheap stop under a yellow doesn't move it. */
  picked: boolean;
  /** Pit boost: how long it charges. */
  charge: Charge;
}

/** How long a car stands to charge. The longer, the more it gets, but the first seconds bring the most. */
export const CHARGES = ['short', 'medium', 'long'] as const;
export type Charge = (typeof CHARGES)[number];
/**
 * Seconds in the box for each, and what they put in the battery, as a share of it. A battery that is still fairly full takes less in the
 * same time: the later in the race, the more. `gain` in the config is for a stop in the middle of the laps that drivers pick from.
 */
export const secondsOf = (charge: Charge): number => pitBoost.seconds[CHARGES.indexOf(charge)]!;
export const chargeOf = (charge: Charge, lap: number, laps: number): { seconds: number; gain: number } => {
  const usual = (pitBoost.drivers[0]! + pitBoost.drivers[1]!) / 2;
  return { seconds: secondsOf(charge), gain: Math.max(pitBoost.least, pitBoost.gain[CHARGES.indexOf(charge)]! + pitBoost.later * (lap / laps - usual)) };
};

/** The laps at whose end the stop can be made. */
export interface StopWindow {
  from: number;
  to: number;
  /** The part of it that drivers pick from by themselves. */
  drivers: { from: number; to: number };
}
export function stopWindow(laps: number, kind: StopKind): StopWindow {
  const { opens, closes, drivers } = kind === 'boost' ? pitBoost : carSwap;
  const from = Math.max(2, Math.ceil(opens * laps));
  const to = Math.max(from, Math.min(laps - 1, Math.floor(closes * laps)));
  const first = Math.max(from, Math.min(to, Math.ceil(drivers[0]! * laps)));
  return { from, to, drivers: { from: first, to: Math.max(first, Math.min(to, Math.floor(drivers[1]! * laps))) } };
}
/** The battery the cars have in them, as a share of the usual one. In a short race one car does well over half of the laps, and gets more. */
export const batteryOf = (laps: number, kind: StopKind): number => (kind === 'boost' ? pitBoost.battery : carSwap.battery * Math.max(1, stopWindow(laps, kind).drivers.to / laps / carSwap.drivers[1]!));
/** The lap a team asked for: a lap of the window, or early, middle or late among those the drivers pick from. */
export function lapAsked(asked: unknown, { from, to, drivers }: StopWindow): number | null {
  if (typeof asked === 'number') return Math.max(from, Math.min(to, Math.round(asked)));
  const timing = TIMINGS.find((t) => t === asked);
  return timing ? { early: drivers.from, middle: Math.round((drivers.from + drivers.to) / 2), late: drivers.to }[timing] : null;
}

/** Everyone gets a lap. The cars of a team share a box, so for a charge they come in on different laps. */
export function planStops(race: R): void {
  const window = race.state.series!.stop!;
  const { kind, drivers: { from, to } } = window;
  const taken = new Map<string, number>();
  for (const car of race.cars) {
    const drawn = race.rng();
    const asked = car.entry.calls as { stop?: unknown; charge?: unknown } | undefined;
    const lap = lapAsked(asked?.stop, window);
    const { team } = car.entry.driver;
    const mate = taken.get(team);
    let at = lap ?? from + Math.floor(drawn * (to - from + 1) * 0.999);
    if (lap === null && kind === 'boost' && at === mate) at = at < to || at === window.from ? Math.min(window.to, at + 1) : at - 1;
    taken.set(team, at);
    const picks = CHARGES[Math.floor(race.rng() * CHARGES.length)]!;
    car.ext.series!.stop = { at, made: null, serves: false, picked: lap !== null, charge: CHARGES.find((c) => c === asked?.charge) ?? picks };
  }
}

/** The lap at whose end it can next turn into the pits: past the way in it is the lap after. */
export const nextChance = (race: R, car: C): number => car.lap + (car.s < race.track.branch('pit')!.out.mainS ? 0 : 1);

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

/** The pit entry comes up. Does it come in for its compulsory stop? `costs`: seconds that what is broken costs over so many laps. `cheap`: is a stop far cheaper now than later? */
export function wantsStop(race: R, car: C, told: 'box' | 'stay' | null, costs: (laps: number) => number, cheap: () => boolean): boolean {
  if (!stopDue(car)) return false;
  const { from, to, kind } = race.state.series!.stop!;
  const stop = car.ext.series!.stop!;
  const { lap } = car;
  if (lap < from) return false;
  // The last chance, or a battery that won't last another lap: whatever the team has said.
  if (lap >= to || (kind === 'swap' && car.ext.energy < needsForLap(race, car))) return true;
  if (told) return told === 'box';
  if (!stop.picked && cheap()) return true;
  const mate = race.cars.some((c) => c !== car && c.entry.driver.team === car.entry.driver.team && (c.path === 'pit' || (race.racing(c) && c.ext.series!.stop!.at === lap && c.branchDecided.pit === c.lap && c.lap === car.lap)));
  // A teammate in the box: once round again. For a change of cars both can stand there.
  return (lap >= stop.at || costs(stop.at - lap) >= numbers.pays) && !(mate && kind === 'boost');
}

/** Driving on would cost it this much a lap (s): with a puncture, say. Its compulsory stop can be made now, so it doesn't wait for the lap it had picked. */
export const limpsIn = (race: R, car: C, costs: number): boolean => stopDue(car) && car.lap >= race.state.series!.stop!.from && costs >= numbers.limps;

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
  return serves(car) ? compulsory(race, car, repairs) : repairs;
}
/** The same for the compulsory stop, made or still to come. */
export const compulsory = (race: R, car: C, repairs: number): number => (race.state.series!.stop!.kind === 'swap' ? carSwap.stand : Math.max(repairs, secondsOf(car.ext.series!.stop!.charge)));

/** The stop is over: the battery is fuller, or it is another car. `work`: laps done, counted in work. */
export function served(race: R, car: C, work: number): void {
  if (!serves(car)) return;
  const e = car.ext;
  const { kind } = race.state.series!.stop!;
  e.energy = refilled({ kind, gain: chargeOf(e.series!.stop!.charge, e.series!.stop!.at, race.setup.laps).gain }, e.energy);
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
  /** What a charge puts in, as a share of the battery. 0 for a change of cars. */
  gain: number;
}
/** This car's stop, or null when the race has none. */
export function stopOf(race: R, car: C): StopPlan | null {
  const stop = car.ext.series?.stop;
  if (!stop) return null;
  const { kind } = race.state.series!.stop!;
  const at = stopsAt(race, car);
  return { kind, at, made: stop.made, out: outOf(race), gain: kind === 'boost' ? chargeOf(stop.charge, at, race.setup.laps).gain : 0 };
}
/** How far round the lap the pit lane begins. */
export const outOf = (race: R): number => race.track.branch('pit')!.out.mainS / race.lapLength;

/**
 * - Without a compulsory stop: the battery and the race.
 * - A charge counts from the start: a driver knows it is coming.
 * - With a second car there are two batteries, one to the stop and one from there to the flag. What is left in the first car is lost,
 *   and the second one starts full.
 */
export function tankAt(map: EnergyMap, laps: number, stop: StopPlan | null, left: number, work: number): Tank {
  if (!stop) return { left, done: work, laps, map };
  if (stop.kind === 'boost') {
    const all = 1 + stop.gain;
    return { left: (left + (stop.made === null ? stop.gain : 0)) / all, done: work, laps, map: stretch(map, map.battery * all, laps, true) };
  }
  if (stop.made !== null) {
    const togo = laps - stop.made;
    return { left, done: work - stop.made, laps: togo, map: stretch(map, map.battery, togo, true) };
  }
  // The way into the pits begins before the line. A little more than that, or a car that has fought rolls the last metres.
  const to = Math.max(work + 0.03, stop.at - 1 + stop.out + carSwap.margin);
  return { left, done: work, laps: to, map: stretch(map, map.battery, to, false) };
}
export const tankOf = (race: R, car: C, work: number): Tank => tankAt(race.state.energy!, race.setup.laps, stopOf(race, car), car.ext.energy, work);

/** What is in the battery after the stop, from what was in it before. It can't be more than full. */
export const refilled = ({ kind, gain }: Pick<StopPlan, 'kind' | 'gain'>, left: number): number => (kind === 'swap' ? 1 : Math.min(1, left + gain));
/** Batteries a race takes. */
export const batteries = (stop: StopPlan | null): number => (!stop ? 1 : stop.kind === 'swap' ? 2 : 1 + stop.gain);

/** The live call about the lap of the stop: at the end of which one, in the window and still to come. */
export function callStopLap(race: R, car: C, value: unknown): true | string {
  if (!stopDue(car)) return 'it has no stop to come';
  const { from, to } = race.state.series!.stop!;
  if (typeof value !== 'number' || !Number.isInteger(value) || value < Math.max(from, nextChance(race, car)) || value > to) return `lap ${Math.max(from, nextChance(race, car))} to ${to}`;
  Object.assign(car.ext.series!.stop!, { at: value, picked: true });
  // The last call counts: an earlier one to come in or to stay out is over.
  car.ext.told = null;
  return true;
}

/** The live call about how long to charge. */
export function callCharge(car: C, value: unknown): true | string {
  const stop = car.ext.series?.stop;
  if (!stop || stop.made !== null) return 'it has no charge to come';
  const asked = CHARGES.find((c) => c === value);
  if (!asked) return 'short, medium or long';
  stop.charge = asked;
  return true;
}

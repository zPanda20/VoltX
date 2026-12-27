/**
 * The battery. Flat out it doesn't reach the flag, so drivers lift: they come off the power before a braking zone and
 * roll into it. A car in a tow meets less air and uses less, so leading costs more.
 *
 * Energy is counted per kilogram (m²/s²) and kept as a share of the full battery. What a lap costs, and how much a lift
 * saves, is worked out for the track before the start by driving one car round it on paper.
 */
import { TICK, type Car, type Race, type RacingLine } from 'race-manager-3d-engine';
import config from '../../config/street.json' with { type: 'json' };
import type { StreetCar, StreetRace } from './index.ts';

const { vehicle, energy: numbers } = config;
const G = 9.81;
const SLICES = 60;

/** How a driver spreads the energy over the race. */
export const PLANS = ['even', 'early', 'late'] as const;
export type EnergyPlan = (typeof PLANS)[number];
const LEAN: Record<EnergyPlan, number> = { even: 0, early: 1, late: -1 };

/** A team's live call. Hold is the plan; save keeps more in the battery than the plan wants, attack spends it. */
export const CALLS = ['save', 'hold', 'attack'] as const;
export type EnergyCall = (typeof CALLS)[number];
const KEEPS: Record<EnergyCall, number> = { save: 1, hold: 0, attack: -1 };
/** Battery a call wants above the plan: below it for attack. */
export const callKeeps = (call: EnergyCall): number => KEEPS[call] * numbers.callKeeps;

/** A place where cars brake hard: from where flat out, to the slowest point, and the speed there. */
interface Zone {
  brake: number;
  end: number;
  speed: number;
  /** How much speed goes there (m/s). */
  drop: number;
  /** The share of a driver's lift that is worth it here: all of it at the end of a fast straight, none where the cars arrive slowly. */
  worth: number;
  /** The road from the corner before it to where the cars brake (m): nobody rolls for more than a share of that. */
  room: number;
}

/** What driving this track costs, for one set of lifts. */
export interface EnergyMap {
  zones: Zone[];
  /** Energy for a lap flat out (m²/s²), and the full battery. */
  lap: number;
  battery: number;
  /** For lifts of 0, 1, 2... steps before each zone: the share of a flat-out lap's energy it takes. */
  shares: number[];
  /** Share of a flat-out lap's energy spent by the start of each equal slice of the lap: the climb costs more than the way down. */
  spent: number[];
  /** What a slower car loses: seconds a lap for each step of `SLOWER` in its speed. */
  loses: number[];
}

const SLOWER = 0.05;

/** Deceleration of a car that rolls: air and tyres (m/s²). `tow`: 0 in clean air, 1 right behind another car. */
const drag = (v: number, tow = 0) => numbers.rolling + numbers.air * (v / vehicle.maxSpeed) * (v / vehicle.maxSpeed) * (1 - numbers.towSaving * tow);

/** What the motor gives at full power (m/s²). The car's own top speed is that of a car in a tow: in clean air the wind takes some of it. */
const pull = (v: number, tow: number) => vehicle.accel * (1 - (1 + numbers.airSlows * (1 - tow)) * (v / vehicle.maxSpeed) * (v / vehicle.maxSpeed));

/** What a climb adds to that; a way down takes it off (m/s²). */
const climbAt = (car: Car): number => G * (car.lines.lines[car.path]?.slopes?.climb[car.i] ?? 0);

/** Energy per metre at this push (m/s²): used when positive, partly won back when braking. */
const cost = (push: number) => (push > 0 ? push : -numbers.regen * Math.min(-push, numbers.regenMost));

/**
 * The zone a car at this place and speed should roll into, if it lifts `lift` metres before it brakes. A slower car
 * brakes later: the way it needs is worked out from what a car on its own, flat out, takes. Only the next zone counts,
 * and only at speed: rolling saves most there, and a slow car that rolls holds everyone up and wins little back.
 */
function zoneAt(zones: Zone[], s: number, v: number, lift: number, length: number): Zone | undefined {
  let next: Zone | undefined;
  let left = Infinity;
  for (const zone of zones) {
    const to = (((zone.end - s) % length) + length) % length;
    if (to < left) [next, left] = [zone, to];
  }
  if (!next) return undefined;
  const { brake, end, speed, drop, worth, room } = next;
  if (v <= speed + Math.max(1, numbers.liftAbove * drop)) return undefined;
  const way = (((end - brake) % length) + length) % length;
  const full = speed + drop;
  return left <= Math.min(lift * worth, numbers.liftShare * room) + (way * (v * v - speed * speed)) / (full * full - speed * speed) ? next : undefined;
}

/** Drive a lap on paper, lifting `lift` metres before each zone. `each` sees the speed at every sample. */
function lapOf(line: RacingLine, zones: Zone[], lift: number, each?: (i: number, v: number, braking: boolean, used: number) => void): number {
  const count = line.vCap.length;
  const h = line.path.length / count;
  let v = 0;
  let used = 0;
  // The first time round is only to arrive at the line at speed.
  for (let k = 0; k < 2 * count; k++) {
    const i = k % count;
    const next = line.vCap[(i + 1) % count]!;
    const climb = G * (line.slopes?.climb[i] ?? 0);
    const rolls = lift > 0 && zoneAt(zones, i * h, v, lift, line.path.length);
    const push = rolls ? -drag(v) - climb : pull(v, 0) - climb;
    const free = Math.sqrt(Math.max(1, v * v + 2 * push * h));
    const to = Math.min(free, next);
    if (k >= count) {
      each?.(i, v, to < free && to < v, used);
      used += rolls && to === free ? 0 : cost((to * to - v * v) / (2 * h) + drag(v) + climb) * h;
    }
    v = to;
  }
  return used;
}

export function mapEnergy(line: RacingLine, laps: number): EnergyMap {
  const h = line.path.length / line.vCap.length;
  const speeds: number[] = [];
  const braking: boolean[] = [];
  lapOf(line, [], 0, (i, v, brakes) => {
    speeds[i] = v;
    braking[i] = brakes;
  });
  const zones: Zone[] = [];
  const count = speeds.length;
  for (let i = 0; i < count; i++) {
    if (!braking[i] || braking[(i + count - 1) % count]) continue;
    let end = i;
    while (braking[end % count] && end < i + count) end++;
    const speed = speeds[end % count]!;
    const worth = Math.max(0, Math.min(1, (speeds[i]! - numbers.liftFrom) / (numbers.liftFull - numbers.liftFrom)));
    if (speeds[i]! - speed > numbers.zoneDrop) zones.push({ brake: i * h, end: (end % count) * h, speed, drop: speeds[i]! - speed, worth, room: 0 });
  }
  const length = line.path.length;
  zones.forEach((zone, k) => {
    const before = zones[(k + zones.length - 1) % zones.length]!;
    zone.room = zones.length > 1 ? (((zone.brake - before.end) % length) + length) % length : length;
  });
  const spent: number[] = [];
  const lap = lapOf(line, [], 0, (i, _v, _brakes, used) => {
    if (i >= (spent.length * count) / SLICES) spent.push(used);
  });
  for (let k = 0; k < spent.length; k++) spent[k]! /= lap;
  spent.push(1);
  const shares: number[] = [];
  for (let lift = 0; lift <= numbers.longestLift; lift += numbers.liftStep) shares.push(lapOf(line, zones, lift) / lap);
  const whole = secondsFor(line, zones, 0);
  const loses: number[] = [];
  for (let k = 0; k <= 10; k++) loses.push(secondsFor(line, zones, k * SLOWER) - whole);
  return { zones, lap, battery: lap * laps * numbers.budget, shares, spent, loses };
}

/**
 * Seconds for a lap on paper at racing power, by a car that is this share slower. Where the track asks for power, what
 * is broken hardly matters; in corners it does. `each` sees every sample: the speed there and the seconds so far.
 */
export function secondsFor(line: RacingLine, zones: Zone[], slower: number, each?: (i: number, v: number, seconds: number) => void): number {
  const count = line.vCap.length;
  const h = line.path.length / count;
  let v = 0;
  let seconds = 0;
  for (let k = 0; k < 2 * count; k++) {
    const i = k % count;
    if (k === count) seconds = 0;
    if (k >= count) each?.(i, v, seconds);
    const to = Math.min(racingOn(line, zones, i, v), line.vCap[(i + 1) % count]! * (1 - slower));
    seconds += (2 * h) / (v + to);
    v = to;
  }
  return seconds;
}

/** The speed one sample on at racing power, corners left aside. */
export function racingOn(line: RacingLine, zones: Zone[], i: number, v: number): number {
  const h = line.path.length / line.vCap.length;
  const climb = G * (line.slopes?.climb[i] ?? 0);
  const rolls = zoneAt(zones, i * h, v, numbers.leastLift, line.path.length);
  const push = rolls ? -drag(v) - climb : pull(v, 0);
  return Math.sqrt(Math.max(1, v * v + 2 * push * h));
}

/** Seconds a lap that this much less speed costs on this track. */
export function losesALap({ loses }: EnergyMap, slower: number): number {
  const at = Math.min(loses.length - 1.001, slower / SLOWER);
  const from = Math.floor(at);
  return loses[from]! + (loses[from + 1]! - loses[from]!) * (at - from);
}

/** The lift (m) that brings a lap down to this share of a flat-out one. */
function liftFor({ shares }: EnergyMap, share: number): number {
  if (share >= shares[0]!) return 0;
  for (let i = 1; i < shares.length; i++) {
    const [more, less] = [shares[i - 1]!, shares[i]!];
    if (share >= less) return (i - 1 + (more - share) / Math.max(1e-6, more - less)) * numbers.liftStep;
  }
  return numbers.longestLift;
}

/**
 * What the plan wants left after this share of the race: enough for the finale, whose laps cost `keep` times an average
 * one, and next to nothing at the flag. The plans differ in how they get to the finale.
 */
function planned(plan: EnergyPlan, done: number, laps: number): number {
  const start = Math.max(0.1, 1 - numbers.finale / laps);
  const keep = Math.min(0.9, numbers.keep * (1 - start));
  if (done >= start) return numbers.reserve + ((keep - numbers.reserve) * (1 - done)) / (1 - start);
  const part = done / start;
  return 1 - (1 - keep) * part - LEAN[plan] * numbers.planLean * 4 * part * (1 - part);
}

/** Spend and win back energy for the step just driven, and work out how far to lift from here. */
export function useEnergy(race: Race<StreetCar, StreetRace>, car: Car<StreetCar>): void {
  const map = race.state.energy!;
  const e = car.ext;
  const push = (car.v - e.speed) / TICK;
  e.speed = car.v;
  e.behind = nextAhead(race, car);
  e.tow += (towOf(race, car) - e.tow) * 0.05;
  if (!race.racing(car) || car.state !== 'drive' || race.t < race.startTime) return;
  // A knock changes the speed at once, and isn't the motor's work.
  if (Math.abs(push) < 20) {
    const used = cost(push + drag(car.v, e.tow) + climbAt(car));
    e.energy -= ((used > 0 ? used * e.uses : used) * car.v * TICK) / map.battery;
  }
  if (e.energy <= 0) {
    e.energy = 0;
    if (!e.empty) race.event('empty', [car.idx], car.lap);
    e.empty = true;
  }
  // Counted in work, not in metres.
  const { laps } = race.setup;
  const lap = Math.max(0, car.progress / race.lapLength);
  const at = (lap % 1) * SLICES;
  const from = map.spent[Math.floor(at)]!;
  const work = Math.floor(lap) + from + (map.spent[Math.floor(at) + 1]! - from) * (at % 1);
  const ahead = Math.max(0.03, Math.min(1, laps - work));
  e.spare = e.energy - planned(e.plan, Math.min(1, work / laps), laps);
  // A call moves what the driver lifts for, less and less over the last `keepFor` laps and a lap: nothing is worth saving past the flag.
  const kept = callKeeps(e.call) * Math.max(0, Math.min(1, (laps - work - ahead) / numbers.keepFor));
  const share = ((e.energy - kept - planned(e.plan, Math.min(1, (work + ahead) / laps), laps)) * map.battery) / (ahead * map.lap);
  // A driver knows how thirsty the car is today.
  const lift = liftFor(map, (share * mood(race, car, laps - work, e.spare)) / e.uses);
  // Told to attack, a driver forgets the plan and lifts for a share of what it would, until the finale: then it wants to get home. Told to save, it lifts for more.
  e.lift = e.call === 'attack' && !inFinale(race, car) ? lift * numbers.attackLift : e.call === 'save' ? lift + numbers.saveLift : lift;
}

/**
 * How a driver bends the plan to the race around it. Nobody wants to lead: with clean air ahead a driver eases off, and
 * lets the others do the work or come past. A driver who is losing the tow spends more to get back to it. Towards the
 * end everyone races, with what they have kept. `spare`: battery above the plan.
 */
function mood(race: Race<StreetCar, StreetRace>, car: Car<StreetCar>, lapsLeft: number, spare: number): number {
  car.ext.leading = false;
  if (inFinale(race, car) || lapsLeft > race.setup.laps - 0.5) return 1;
  const ahead = race.cars[car.ext.behind];
  const gap = ahead ? ahead.progress - car.progress : Infinity;
  car.ext.leading = gap === Infinity;
  if (car.ext.leading) return spare > numbers.most ? 1 : 1 - numbers.ease;
  return gap > numbers.losing && spare > -numbers.chaseUnder ? 1 + numbers.chase : 1;
}

/** The next car up the road, or -1. */
function nextAhead(race: Race<StreetCar, StreetRace>, car: Car<StreetCar>): number {
  let next = -1;
  let least = Infinity;
  for (const other of race.cars) {
    const metres = other.progress - car.progress;
    if (metres > 0 && metres < least && race.racing(other)) [next, least] = [other.idx, metres];
  }
  return next;
}

/** 0 in clean air, up to 1 close behind another car. */
function towOf(race: Race<StreetCar, StreetRace>, car: Car<StreetCar>): number {
  let most = 0;
  // The hole in the air is as long as the cars are fast.
  const reach = Math.max(numbers.towReach, numbers.towFor * car.v);
  for (const other of race.cars) {
    const gap = other.progress - car.progress;
    if (other === car || gap <= 2 || gap >= reach || !race.racing(other) || Math.abs(other.d - car.d) > numbers.towWide) continue;
    most = Math.max(most, 1 - gap / reach);
  }
  return Math.min(1, most * 1.5);
}

/** What the car slows to in this step when it only rolls (m/s). */
export const rolling = (car: Car<StreetCar>): number => car.v - (drag(car.v, car.ext.tow) + climbAt(car)) * TICK;

/** What the car gets to in this step at full power (m/s): more in a tow than in clean air. */
export const driving = (car: Car<StreetCar>): number => car.v + pull(car.v, car.ext.tow) * TICK;

/** The same for a car alone on the road, as in qualifying. */
export const alone = (v: number): number => v + pull(v, 0) * TICK;

/** The last part of the race, when everyone goes with what is left. */
export const inFinale = (race: Race<StreetCar, StreetRace>, car: Car<StreetCar>): boolean => car.progress > (race.setup.laps - numbers.finale) * race.lapLength;

/** The run to the first corner: nobody saves anything yet. */
export const opening = (race: Race<StreetCar, StreetRace>): boolean => race.t < race.startTime + numbers.opening;

/** Is it time to come off the power for the next corner, `lift` metres before braking? */
export const lifts = (race: Race<StreetCar, StreetRace>, car: Car<StreetCar>, lift: number): boolean =>
  car.path === 'main' && !!zoneAt(race.state.energy!.zones, car.s, car.v, lift, race.lapLength);

/** How far it is to the next braking zone worth a pass (m). */
export function toPassing(race: Race<StreetCar, StreetRace>, car: Car<StreetCar>): number {
  let least = Infinity;
  if (car.path !== 'main') return least;
  for (const { brake, drop } of race.state.energy!.zones) {
    if (drop >= numbers.passDrop) least = Math.min(least, (((brake - car.s) % race.lapLength) + race.lapLength) % race.lapLength);
  }
  return least;
}

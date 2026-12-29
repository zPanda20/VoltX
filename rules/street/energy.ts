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
import { extraPower } from './series/attackMode.ts';
import { lapsOfBattery, tankOf } from './series/stops.ts';

const { vehicle, energy: numbers } = config;
const G = 9.81;
const SLICES = 60;

/**
 * What a driver has in hand is a share of the whole race's battery, but what it can still spend or save near the flag is laps' worth.
 * So the numbers that say how far it may be over or under the plan there are for a race of `tunedFor` laps, and shrink by this for a longer one.
 */
export const forLaps = (laps: number): number => Math.min(1, numbers.tunedFor / laps);

/** How a driver spreads the energy over the race. */
export const PLANS = ['even', 'early', 'late'] as const;
export type EnergyPlan = (typeof PLANS)[number];
/** Which way a plan leans, and how far. Saving first pays at the flag, where the field is close, so a saver saves less than an early attacker spends. */
const LEAN: Record<EnergyPlan, number> = { even: 0, early: 1, late: -numbers.lateLean };

/** A team's live call. Hold is the plan; save keeps more in the battery than the plan wants, attack spends it. */
export const CALLS = ['save', 'hold', 'attack'] as const;
export type EnergyCall = (typeof CALLS)[number];
const KEEPS: Record<EnergyCall, number> = { save: 1, hold: 0, attack: -1 };
/** Battery a call wants above the plan, as a share of what the race makes everyone save: below the plan for attack. */
export const callKeeps = (call: EnergyCall, laps: number): number => KEEPS[call] * numbers.callKeeps * forLaps(laps);

/** A place where cars brake hard: from where flat out, to the slowest point, and the speed there. */
export interface Zone {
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

/** Within this many metres two braking zones can be for the same corner. */
const SAME = 40;
/** The zone among these for the same corner as this one, on a wetter or drier road. Corners can be close together, so it is the nearest. */
export function sameCorner(zones: Zone[], { brake, end }: Pick<Zone, 'brake' | 'end'>): Zone | undefined {
  const off = (zone: Zone): number => Math.abs(zone.brake - brake) + Math.abs(zone.end - end);
  const near = zones.filter((zone) => Math.abs(zone.brake - brake) < SAME && Math.abs(zone.end - end) < SAME);
  return near.sort((a, b) => off(a) - off(b))[0];
}

/** What driving this track costs, for one set of lifts. */
export interface EnergyMap {
  zones: Zone[];
  /** Energy for a lap flat out (m²/s²), and the full battery. */
  lap: number;
  battery: number;
  /** What the race would take flat out, as a multiple of the battery. At least 1. */
  flat: number;
  /** The share of that which has to be saved here: what a driver has in hand, or is short of, is counted against it. */
  saving: number;
  /** For lifts of 0, 1, 2... steps before each zone: the share of a flat-out lap's energy it takes. */
  shares: number[];
  /** Share of a flat-out lap's energy spent by the start of each equal slice of the lap: the climb costs more than the way down. */
  spent: number[];
  /** What a slower car loses: seconds a lap for each step of `SLOWER` in its speed. */
  loses: number[];
  /** Laps at the end in which everyone races with what is left. Left out: `finale` of the config. 0 when a battery only has to last to a stop. */
  finale?: number;
  /** How many times as much further than usual a driver who is short of the plan rolls (`owesLift`). Left out: once. */
  owes?: number;
}

const SLOWER = 0.05;

/** What the air takes for each (m/s)² of speed (1/m): half the air's density times the car's drag area, per kilogram. */
const air = () => (0.5 * 1.2 * numbers.dragArea) / vehicle.mass;

/** Deceleration of a car that rolls: air and tyres (m/s²). `tow`: 0 in clean air, 1 right behind another car. */
const drag = (v: number, tow = 0) => numbers.rolling + air() * v * v * (1 - numbers.towSaving * tow);

/** What the motor gives on this many kilowatts (m/s²): all the tyres hold at low speed, less and less as the speed rises. */
const motor = (v: number, kw: number) => Math.min(vehicle.accel, (kw * 1000) / (vehicle.mass * Math.max(1, v)));

/** What is left of that to gain speed with on the level (m/s²). In a tow the air takes less, so a towed car pulls harder and tops out higher. */
export const pull = (v: number, tow: number, kw = numbers.racePower) => motor(v, kw) - drag(v, tow);

/** What a climb adds to that; a way down takes it off (m/s²). */
const climbAt = (car: Car): number => G * (car.lines.lines[car.path]?.slopes?.climb[car.i] ?? 0);

/** Energy per metre at this push (m/s²): used when positive. Braking wins `regen` of it back, as far as the motors can take it at this speed. */
const cost = (push: number, v: number) => (push > 0 ? push : -numbers.regen * Math.min(-push, (numbers.regenPower * 1000) / (vehicle.mass * Math.max(1, v))));

/**
 * The zone a car at this place and speed should roll into, if it lifts `lift` metres before it brakes. A slower car
 * brakes later: the way it needs is worked out from what a car on its own, flat out, takes. Only the next zone counts,
 * and only at speed: rolling saves most there, and a slow car that rolls holds everyone up and wins little back.
 */
function zoneAt(zones: Zone[], s: number, v: number, lift: number, length: number, most = numbers.liftShare): Zone | undefined {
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
  return left <= Math.min(lift * worth, most * room) + (way * (v * v - speed * speed)) / (full * full - speed * speed) ? next : undefined;
}

/** A lap on paper: the energy it takes from the battery (m²/s² for each kilogram), what the motor put in before braking won some back, and the seconds. */
export interface PaperLap {
  used: number;
  gross: number;
  seconds: number;
}

/**
 * The speeds a car may have along the line when what is broken takes this share off its speed in the corners. It still
 * brakes as hard as a whole car, so it brakes later for a corner: only the corner itself is slower.
 */
function slowerCaps(line: RacingLine, slower: number): ArrayLike<number> {
  if (slower <= 0) return line.vCap;
  const count = line.vCap.length;
  const h = line.path.length / count;
  const caps = Array.from(line.vCap);
  // Where the whole car's limit falls this fast it is braking, not cornering.
  const braking = caps.map((cap, i) => (cap * cap - caps[(i + 1) % count]! * caps[(i + 1) % count]!) / (2 * h));
  for (let i = 0; i < count; i++) if (braking[i]! < BRAKING) caps[i] = caps[i]! * (1 - slower);
  for (let k = 2 * count - 1; k >= 0; k--) {
    const [i, next] = [k % count, (k + 1) % count];
    if (braking[i]! >= BRAKING) caps[i] = Math.min(line.vCap[i]!, Math.sqrt(caps[next]! * caps[next]! + 2 * braking[i]! * h));
  }
  return caps;
}
/** A fall in the speed limit along the line that only brakes explain (m/s²). */
const BRAKING = 8;

/** Drive a lap on paper, lifting `lift` metres before each zone. `each` sees the speed at every sample. */
export function paperLap(line: RacingLine, zones: Zone[], lift: number, each?: (i: number, v: number, braking: boolean, used: number) => void, kw = numbers.racePower, slower = 0): PaperLap {
  const count = line.vCap.length;
  const h = line.path.length / count;
  let v = 0;
  const lap = { used: 0, gross: 0, seconds: 0 };
  // The first time round is only to arrive at the line at speed.
  const caps = slowerCaps(line, slower);
  for (let k = 0; k < 2 * count; k++) {
    const i = k % count;
    const next = caps[(i + 1) % count]!;
    const climb = G * (line.slopes?.climb[i] ?? 0);
    const rolls = lift > 0 && zoneAt(zones, i * h, v, lift, line.path.length);
    const push = rolls ? -drag(v) - climb : pull(v, 0, kw) - climb;
    const free = Math.sqrt(Math.max(1, v * v + 2 * push * h));
    const to = Math.min(free, next);
    if (k >= count) {
      each?.(i, v, to < free && to < v, lap.used);
      const work = rolls && to === free ? 0 : cost((to * to - v * v) / (2 * h) + drag(v) + climb, v) * h;
      lap.used += work;
      lap.gross += Math.max(0, work);
      lap.seconds += (2 * h) / (v + to);
    }
    v = to;
  }
  return lap;
}
const lapOf = (line: RacingLine, zones: Zone[], lift: number, each?: (i: number, v: number, braking: boolean, used: number) => void): number => paperLap(line, zones, lift, each).used;

/** The battery for a race of this many metres (m²/s² for each kilogram): the real one's share for that part of a full race. */
export const batteryFor = (metres: number): number => (((numbers.usable * 3.6e6) / vehicle.mass) * (metres / (numbers.raceKm * 1000))) / numbers.thirst;

/** `dry`: on a wet road, the zones of the dry one. Cars come to every corner slower there, but a corner is as good to roll into as it was. */
export function mapEnergy(line: RacingLine, laps: number, dry?: Zone[]): EnergyMap {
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
    const at = { brake: i * h, end: (end % count) * h };
    const worth = (dry && sameCorner(dry, at))?.worth ?? Math.max(0, Math.min(1, (speeds[i]! - numbers.liftFrom) / (numbers.liftFull - numbers.liftFrom)));
    if (speeds[i]! - speed > numbers.zoneDrop) zones.push({ ...at, speed, drop: speeds[i]! - speed, worth, room: 0 });
  }
  const length = line.path.length;
  zones.forEach((zone, k) => {
    const before = zones[(k + zones.length - 1) % zones.length]!;
    zone.room = zones.length > 1 ? (((zone.brake - before.end) % length) + length) % length : length;
  });
  const spent: number[] = [];
  const paper = lapOf(line, [], 0, (i, _v, _brakes, used) => {
    if (i >= (spent.length * count) / SLICES) spent.push(used);
  });
  for (let k = 0; k < spent.length; k++) spent[k]! /= paper;
  // In the race a lap takes a little more than on paper. A test holds the two together.
  const lap = paper * numbers.paper;
  spent.push(1);
  const shares: number[] = [];
  for (let lift = 0; lift <= numbers.longestLift; lift += numbers.liftStep) shares.push(lapOf(line, zones, lift) / paper);
  const battery = batteryFor(line.path.length * laps);
  // A slower car takes less from the battery out of the corners, so it lifts less for the same battery, and that wins
  // back part of what the corners cost it. Each is driven on paper with the lift its own battery asks for.
  const loses: number[] = [];
  let whole = 0;
  for (let k = 0; k <= 10; k++) {
    // Longer lifts take less: the shortest one that fits is found by halves, to the step the drivers lift by.
    const drive = (lift: number) => paperLap(line, zones, lift, undefined, numbers.racePower, k * SLOWER);
    const fits = (lift: number) => drive(lift).used * numbers.paper * laps <= battery;
    let [low, high] = [0, numbers.longestLift];
    if (fits(low)) high = low;
    else if (fits(high)) while (high - low > numbers.liftStep) fits((low + high) / 2) ? (high = (low + high) / 2) : (low = (low + high) / 2);
    const seconds = drive(high).seconds;
    if (k === 0) whole = seconds;
    loses.push(seconds - whole);
  }
  return { zones, lap, ...saves(lap * laps, battery), shares, spent, loses };
}
/** How much a battery makes a car save over a distance that takes `flatOut` without any lifting. */
export function saves(flatOut: number, battery: number): Pick<EnergyMap, 'battery' | 'flat' | 'saving'> {
  const flat = Math.max(1, flatOut / battery);
  return { battery, flat, saving: Math.max(numbers.leastSaving, 1 - 1 / flat) };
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
  const push = rolls ? -drag(v) - climb : pull(v, 0) - climb;
  return Math.sqrt(Math.max(1, v * v + 2 * push * h));
}

/** Seconds a lap that this much less speed costs on this track. */
export function losesALap({ loses }: EnergyMap, slower: number): number {
  const at = Math.min(loses.length - 1.001, slower / SLOWER);
  const from = Math.floor(at);
  return loses[from]! + (loses[from + 1]! - loses[from]!) * (at - from);
}

/** The lift (m) that brings a lap down to this share of a flat-out one. */
export function liftFor({ shares }: EnergyMap, share: number): number {
  if (share >= shares[0]!) return 0;
  for (let i = 1; i < shares.length; i++) {
    const [more, less] = [shares[i - 1]!, shares[i]!];
    if (share >= less) return (i - 1 + (more - share) / Math.max(1e-6, more - less)) * numbers.liftStep;
  }
  return numbers.longestLift;
}

/**
 * What the plan wants left after this share of the race: enough for the finale, and next to nothing at the flag. A lap
 * flat out costs `flat` times an average one; a lap of the finale is planned at `keep` of the way from an average lap to that. The plans differ in how they get to the finale.
 */
export function planned(plan: EnergyPlan, done: number, laps: number, { flat, saving, finale = numbers.finale }: EnergyMap): number {
  const reserve = numbers.reserve * forLaps(laps);
  const start = finale === 0 ? 1 : Math.max(0.1, 1 - finale / laps);
  const keep = finale === 0 ? reserve : Math.min(0.9, (1 + numbers.keep * (flat - 1)) * (1 - start));
  if (done >= start && start < 1) return reserve + ((keep - reserve) * (1 - done)) / (1 - start);
  const part = done / start;
  return 1 - (1 - keep) * part - LEAN[plan] * numbers.planLean * forLaps(laps) * saving * 4 * part * (1 - part);
}

/** Laps driven, counted in the work they took: a climb early in the lap is work done. */
export function workDone(map: EnergyMap, driven: number): number {
  const lap = Math.max(0, driven);
  const at = (lap % 1) * SLICES;
  const from = map.spent[Math.floor(at)]!;
  return Math.floor(lap) + from + (map.spent[Math.floor(at) + 1]! - from) * (at % 1);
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
  if (Math.abs(push) < 40) {
    const used = cost(push + drag(car.v, e.tow) + climbAt(car), car.v);
    e.energy -= (used * e.uses * (1 + (used > 0 && e.onAttack ? numbers.attackHeat * tired(e.attacked) : 0)) * car.v * TICK) / map.battery;
  }
  if (e.energy <= 0) {
    e.energy = 0;
    if (!e.empty) race.event('empty', [car.idx], car.lap);
    e.empty = true;
  }
  // Counted in work, not in metres.
  const done = workDone(map, car.progress / race.lapLength);
  // The whole race on one battery, unless there is a compulsory stop.
  const { left, done: work, laps, map: tank } = tankOf(race, car, done);
  const ahead = Math.max(0.03, Math.min(1, laps - work));
  e.spare = (left - planned(e.plan, Math.min(1, work / laps), laps, tank)) / tank.saving;
  // In the finale only a car with something in hand goes on attacking. Once that is gone it needs a little more before it goes again.
  e.onAttack = e.call === 'attack' && (!inFinale(race, car) || e.spare > (e.onAttack ? 0 : numbers.attackAgain * forLaps(race.setup.laps)));
  e.attacked = Math.max(0, e.attacked + ((e.onAttack ? 1 : -1) * car.v * TICK) / race.lapLength);
  // Whoever has attacked has to make up for it before anything else.
  if (e.spare >= 0) e.owes = false;
  else if (e.call === 'attack') e.owes = true;
  // A call moves what the driver lifts for, less and less over the last `keepFor` laps and a lap: nothing is worth saving past the flag.
  const kept = (e.owes ? 0 : callKeeps(e.call, race.setup.laps)) * tank.saving * Math.max(0, Math.min(1, (laps - work - ahead) / numbers.keepFor));
  const share = ((left - kept - planned(e.plan, Math.min(1, (work + ahead) / laps), laps, tank)) * tank.battery) / (ahead * tank.lap);
  // A driver knows how thirsty the car is today.
  const lift = liftFor(map, (share * mood(race, car, race.setup.laps - done, e.spare)) / e.uses);
  // Told to attack, a driver forgets the plan and lifts for a share of what it would, until the finale: then it wants to get home.
  e.lift = attacksOn(car) ? lift * attackLift(e.attacked) : lift;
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
  if (car.ext.leading) return spare > leaderKeeps(car) ? 1 : 1 - numbers.ease;
  // After a compulsory stop the next car can be half a lap away: nobody spends the battery on that.
  if (car.ext.series?.stop && gap > numbers.chaseTo) return 1;
  return gap > numbers.losing && spare > -numbers.chaseUnder ? 1 + numbers.chase : 1;
}

/** Battery above the plan with which a leader stops easing off. More with Attack Mode: while the others fight over the zone it would get away. */
const leaderKeeps = (car: Car<StreetCar>): number => (car.ext.series?.mode ? config.series.attackMode.leaderSpare : numbers.most);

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
export const driving = (car: Car<StreetCar>): number => car.v + (pull(car.v, car.ext.tow, numbers.racePower + extraPower(car)) - climbAt(car)) * TICK;

/** The same for a car alone on the road in qualifying, where the motor gives more than in the race. */
export const alone = (car: Car): number => car.v + (pull(car.v, 0, numbers.qualifyingPower) - climbAt(car)) * TICK;

/** The last part of the race, when everyone goes with what is left. */
export const inFinale = (race: Race<StreetCar, StreetRace>, car: Car<StreetCar>): boolean => car.progress > (race.setup.laps - numbers.finale) * race.lapLength;

export const tired = (attacked: number): number => Math.max(0, Math.min(1, (attacked - numbers.attackFresh) / numbers.attackFades));

/**
 * The share of the usual lift that an attacker keeps. A short attack can be paid for; one that goes on past `attackFresh` laps
 * takes ever more out of the battery, down to `attackLast` after `attackFades` more.
 */
export const attackLift = (attacked: number): number =>
  numbers.attackLift + (numbers.attackLast - numbers.attackLift) * tired(attacked);

/** Told to attack, and still doing so: in the finale only a car that has saved for it. */
export const attacksOn = (car: Car<StreetCar>): boolean => car.ext.call === 'attack' && car.ext.onAttack;

/** The run to the first corner: nobody saves anything yet. */
export const opening = (race: Race<StreetCar, StreetRace>): boolean => race.t < race.startTime + numbers.opening;

/** Is it time to come off the power for the next corner, `lift` metres before braking? */
export const lifts = (race: Race<StreetCar, StreetRace>, car: Car<StreetCar>, lift: number): boolean =>
  car.path === 'main' && !!zoneAt(race.state.energy!.zones, car.s, car.v, lift, race.lapLength, mostRolled(race, car));

/** The same for the leader with the series rules: longer while there is no pack behind it. */
function leaderRolls(race: Race<StreetCar, StreetRace>, car: Car<StreetCar>): number {
  const { rolls, alone, pack, within } = config.series.leader;
  const close = race.cars.filter((other) => other !== car && race.racing(other) && car.progress - other.progress < within).length;
  return close < pack ? alone : rolls;
}

/**
 * The most of the road to a corner that a driver rolls for. For whoever is behind its plan, after an attack or not, it is more
 * than usual: the more there is to make up in every lap that is left, the longer.
 */
function mostRolled(race: Race<StreetCar, StreetRace>, car: Car<StreetCar>): number {
  // Nobody wants to lead a race that these rules pull apart: with clean air ahead a driver rolls long and lets the field close up.
  if (car.ext.series && car.ext.leading && !attacksOn(car) && car.ext.spare <= leaderKeeps(car)) return leaderRolls(race, car);
  // So it is for anyone who is short.
  if (attacksOn(car)) return numbers.liftShare;
  const lapsLeft = Math.max(0.5, lapsOfBattery(race, car));
  return Math.min(numbers.owesMost, numbers.liftShare + (numbers.owesLift * (race.state.energy!.owes ?? 1) * Math.max(0, -car.ext.spare)) / forLaps(race.setup.laps) / lapsLeft);
}

/** How far it is to the next braking zone worth a pass (m). */
export function toPassing(race: Race<StreetCar, StreetRace>, car: Car<StreetCar>): number {
  let least = Infinity;
  if (car.path !== 'main') return least;
  for (const { brake, drop } of race.state.energy!.zones) {
    if (drop >= numbers.passDrop) least = Math.min(least, (((brake - car.s) % race.lapLength) + race.lapLength) % race.lapLength);
  }
  return least;
}

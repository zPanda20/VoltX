/**
 * Rain: when it falls and how hard, how wet that makes the road, and what a wet road does to the cars. The cars have one
 * tire for all weather, as in Formula E, so rain costs everyone grip and nobody has to stop for it.
 *
 * The plan is drawn before the start, by laps of the leader. Nobody in the race knows it: teams get the forecast, which
 * is right about the next lap and less and less sure of the timing further on.
 */
import { TICK, type Race, type SurfaceGrip } from 'race-manager-3d-engine';
import config from '../../../config/street.json' with { type: 'json' };
import { mapEnergy, sameCorner, type EnergyMap, type Zone } from '../energy.ts';
import type { StreetCar, StreetRace } from '../index.ts';
import { ownBattery } from '../series/index.ts';

const { rain: numbers } = config.conditions;

/** What a race can be asked for. `any` leaves it to the seed. */
export const RAINS = ['dry', 'showers', 'wet', 'any'] as const;
export type RainCall = (typeof RAINS)[number];

export interface RainPlan {
  /** How hard it rains (0 none, 1 pouring) at moments of the race (0 the start, 1 the flag), in order. In between it changes evenly. */
  rain: [share: number, amount: number][];
  /** Water on the road at the start, 0 to 1. */
  water: number;
  /** The water the organisers count on when they set the energy for the race: in a race that is wet all the way, else none. */
  counts: number;
  /** How wrong the forecast is: 0.2 has everything coming a fifth sooner than it will. */
  drift: number;
}

export interface RainState {
  plan: RainPlan;
  /** Now: water on the road and how hard it rains, 0 to 1. */
  water: number;
  rain: number;
  /** The water that the cars' grip was last worked out for, in steps. */
  step: number;
  /** When teams next hear about the weather, and what they heard last. */
  reportAt: number;
  told: string;
}

/** The `note` of a `weather` event, as JSON: the weather now, and how hard it is expected to rain in this lap and the ones to come. */
export interface RainReport {
  rain: number;
  water: number;
  /** From the leader's lap on. */
  laps: { lap: number; rain: number }[];
}

type R = Race<StreetCar, StreetRace>;

const mix = (from: number, to: number, share: number): number => from + (to - from) * share;
const round = (value: number): number => Math.round(value * 100) / 100;

/** Draws a race's rain. `draw(n)` is the n-th number of its own stream. Null: a dry race. */
export function drawRain(call: RainCall, draw: (nth: number) => number): RainPlan | null {
  let nth = 0;
  const next = (from = 0, to = 1): number => mix(from, to, draw(nth++));
  // Always drawn, so that a race asked to be wet is the wet race the seed has.
  const [any, sort] = [next(), next()];
  const kind = call !== 'any' ? call : any < numbers.dryShare ? 'dry' : sort < numbers.showersShare ? 'showers' : 'wet';
  if (kind === 'dry') return null;
  const drift = next(-numbers.drift, numbers.drift);
  if (kind === 'wet') {
    // It never stops, but it eases and gets worse.
    const rain: RainPlan['rain'] = [[0, next(0.5, 1)]];
    for (let at = next(0.15, 0.35); at < 1; at += next(0.2, 0.4)) rain.push([at, next(0.35, 1)]);
    const plan = { rain, water: rain[0]![1], counts: 0, drift };
    return { ...plan, counts: usualWater(plan.rain) };
  }
  // One in three starts on a wet road, with the rain about to stop.
  if (next() < 1 / 3) {
    const [amount, stops] = [next(0.4, 0.9), next(0.05, 0.3)];
    return { rain: [[0, amount], [stops, amount * 0.6], [stops + 0.06, 0]], water: amount, counts: 0, drift };
  }
  const rain: RainPlan['rain'] = [[0, 0]];
  let from = next(0.1, 0.55);
  do {
    const [amount, lasts] = [next(0.3, 1), next(0.12, 0.35)];
    rain.push([from, 0], [from + 0.04, amount], [from + 0.04 + lasts, amount * next(0.5, 1)], [from + 0.1 + lasts, 0]);
    from += 0.1 + lasts + next(0.15, 0.4);
  } while (from < 0.8 && next() < 0.5);
  return { rain, water: 0, counts: 0, drift };
}

/** How hard it rains on average over the race. When it never stops the road is about as wet as that. */
function usualWater(rain: RainPlan['rain']): number {
  let sum = 0;
  for (let i = 0; i < 100; i++) sum += along(rain, (i + 0.5) / 100);
  return sum / 100;
}

export const newRain = (plan: RainPlan): RainState => ({ plan, water: plan.water, rain: plan.rain[0]![1], step: -1, reportAt: 0, told: '' });

/** The value at `at` of a line through these points, level before the first and after the last. */
function along(points: readonly (readonly number[])[], at: number): number {
  const next = points.findIndex(([x]) => x! > at);
  if (next < 0) return points.at(-1)![1]!;
  if (next === 0) return points[0]![1]!;
  const [[a, from], [b, to]] = [points[next - 1] as [number, number], points[next] as [number, number]];
  return mix(from, to, (at - a) / (b - a));
}

/** The share of the dry road's grip with this much water on it. */
export const gripIn = (water: number): number => along(numbers.grip, water);

/** The rain a team expects at `share` of the race, asked at `now`. */
export const forecastRain = ({ rain, drift }: RainPlan, now: number, share: number): number => along(rain, now + Math.max(0, share - now) * (1 + drift));

/** Once a step: the rain, the road, the cars' grip, and news for the teams. */
export function runRain(race: R, state: RainState): void {
  const { laps } = race.setup;
  const done = Math.max(0, ...race.cars.map((car) => car.progress)) / race.lapLength;
  state.rain = along(state.plan.rain, done / laps);
  // The road gets as wet as it rains, and dries more slowly.
  if (state.rain > state.water) state.water += ((state.rain - state.water) * TICK) / numbers.soak;
  else state.water = Math.max(state.rain, state.water - TICK / numbers.dries);
  // The engine works out the speeds for each new grip, so the grip goes in steps.
  const step = Math.round(state.water * numbers.steps);
  if (step !== state.step) {
    state.step = step;
    const water = step / numbers.steps;
    const grip = { asphalt: gripIn(water) };
    race.state.energy = ownBattery(race, mapIn(race, water, state.plan.counts));
    for (const car of race.cars) race.setGrip(car, grip);
  }
  if (race.t < state.reportAt) return;
  state.reportAt = race.t + numbers.reportEvery;
  const lap = Math.min(laps, Math.floor(done) + 1);
  const report: RainReport = {
    rain: round(state.rain),
    water: round(state.water),
    laps: Array.from({ length: laps - lap + 1 }, (_, i) => ({ lap: lap + i, rain: round(forecastRain(state.plan, done / laps, Math.max(done, lap + i - 0.5) / laps)) })),
  };
  const note = JSON.stringify(report);
  if (note === state.told) return;
  state.told = note;
  race.event('weather', [], report.water, note);
}

/** Maps for a few amounts of water, by the dry line they belong to: only worked out once for each race's length. */
const known = new WeakMap<object, Map<number, EnergyMap[]>>();

/**
 * What the track costs with this much water on it: slower corners take less from the battery, so drivers lift less.
 * Working that out takes too long to do in the middle of a race. So it is done before the start for a few amounts of water, and what lies between them is mixed.
 *
 * With a full battery a wet race would hardly need saving, and then there is no reason to sit in a tow or to pass. So for a
 * race that is wet all the way (`counts`) every car gets less, by `lessEnergy` of what a wet lap takes less than a dry one. Lifting
 * saves less in the wet, so there whoever falls short of the plan also makes up for it sooner (`owes`), or cars run dry.
 */
function mapIn(race: R, water: number, counts: number): EnergyMap {
  const car = race.cars[0]!;
  const own = car.grip;
  const mapWith = (grip: SurfaceGrip, dry?: EnergyMap): EnergyMap => {
    race.setGrip(car, grip);
    return mapEnergy(car.lines.lines.main!, race.setup.laps, dry?.zones);
  };
  const key = race.ctx.lines.main!;
  const byLaps = known.get(key) ?? new Map<number, EnergyMap[]>();
  known.set(key, byLaps);
  let maps = byLaps.get(race.setup.laps);
  if (!maps) {
    const dry = mapWith({ asphalt: gripIn(0) });
    maps = [dry, ...Array.from({ length: numbers.maps - 1 }, (_, i) => mapWith({ asphalt: gripIn((i + 1) / (numbers.maps - 1)) }, dry))];
    byLaps.set(race.setup.laps, maps);
    race.setGrip(car, own);
  }
  const between = (at: number): EnergyMap => {
    const from = Math.min(maps.length - 2, Math.floor(at));
    return mixed(maps[from]!, maps[from + 1]!, at - from);
  };
  const map = between(water * (maps.length - 1));
  if (!counts) return map;
  const battery = map.battery * mix(1, between(counts * (maps.length - 1)).lap / maps[0]!.lap, numbers.lessEnergy);
  const flat = Math.max(1, (map.lap * race.setup.laps) / battery);
  return { ...map, battery, flat, owes: numbers.owes, saving: Math.max(config.energy.leastSaving, 1 - 1 / flat) };
}

function mixed(a: EnergyMap, b: EnergyMap, share: number): EnergyMap {
  const each = (x: number[], y: number[]): number[] => x.map((value, i) => mix(value, y[i]!, share));
  return {
    zones: mixedZones(share < 0.5 ? a : b, share < 0.5 ? b : a, Math.min(share, 1 - share)),
    lap: mix(a.lap, b.lap, share),
    battery: a.battery,
    flat: mix(a.flat, b.flat, share),
    saving: mix(a.saving, b.saving, share),
    shares: each(a.shares, b.shares),
    spent: each(a.spent, b.spent),
    loses: each(a.loses, b.loses),
  };
}

/** The braking zones of the nearer map, each moved towards the same one of the other: on a wetter road cars brake earlier. */
const mixedZones = (near: EnergyMap, far: EnergyMap, share: number): Zone[] =>
  near.zones.map((zone) => {
    const other = far.zones.find((z) => sameCorner(z, zone));
    if (!other) return zone;
    const both = (key: keyof Zone): number => mix(zone[key], other[key], share);
    return { brake: both('brake'), end: both('end'), speed: both('speed'), drop: both('drop'), worth: both('worth'), room: both('room') };
  });

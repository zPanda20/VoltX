/**
 * The series rules that a race can switch on: Attack Mode, a compulsory charge in the pits (pit boost), or a compulsory change
 * to a second car. They come with the race's setup as `series`, all off when left out, and then nothing in here does anything.
 *
 * What each number in `series` of config/street.json does is in docs/street-rules.md.
 */
import type { Race, RaceSetup } from 'race-manager-3d-engine';
import config from '../../../config/street.json' with { type: 'json' };
import { saves } from '../energy.ts';
import type { StreetCar, StreetRace } from '../index.ts';
import { findZone, modes, planModes, type ModeUse, type ModeZone } from './attackMode.ts';
import { planStops, type StopKind, type StopState, stopWindow } from './stops.ts';

export interface SeriesSwitches {
  /** A zone off the racing line gives more power for a while. */
  attackMode?: boolean;
  /** Everyone stops once to charge. Not together with `carSwap`. */
  pitBoost?: boolean;
  /** Everyone changes once to a second car with a full battery. */
  carSwap?: boolean;
}
/** The setup of a street race: the engine keeps what it doesn't know, in records too. */
export interface StreetSetup extends RaceSetup {
  series?: SeriesSwitches;
}

/** How early in the race a team wants something done. Left out, the driver picks. */
export const TIMINGS = ['early', 'middle', 'late'] as const;
export type Timing = (typeof TIMINGS)[number];

/** State per car, only there when something is switched on. */
export interface SeriesCar {
  mode: ModeUse | null;
  stop: StopState | null;
}
/** State per race, likewise. */
export interface SeriesRace {
  zone: ModeZone | null;
  stop: { kind: StopKind; from: number; to: number } | null;
}

export function switchesOf(setup: RaceSetup): SeriesSwitches {
  const { series = {} } = setup as StreetSetup;
  if (series.pitBoost && series.carSwap) throw new Error('a race has either pit boost or car swaps, not both');
  return series;
}

/** In the first step, once the track's energy map is there: draws everyone's plan. Draws nothing when all is off. */
export function startSeries(race: Race<StreetCar, StreetRace>): void {
  const { attackMode, pitBoost, carSwap } = switchesOf(race.setup);
  if (!attackMode && !pitBoost && !carSwap) return;
  const kind = pitBoost ? 'boost' : carSwap ? 'swap' : null;
  const canStop = kind !== null && race.track.branch('pit') !== undefined;
  race.state.series = {
    zone: attackMode ? findZone(race) : null,
    stop: canStop ? { kind, ...stopWindow(race.setup.laps) } : null,
  };
  // From here on the battery is the one a car starts with.
  const energy = race.state.energy!;
  const share = (canStop ? config.series[pitBoost ? 'pitBoost' : 'carSwap'].battery : 1) * (race.state.series.zone ? config.series.attackMode.battery : 1);
  Object.assign(energy, saves(energy.lap * race.setup.laps, energy.battery * share));
  for (const car of race.cars) car.ext.series = { mode: null, stop: null };
  if (race.state.series.zone) planModes(race);
  if (canStop) planStops(race);
}

/** Once a step. */
export function series(race: Race<StreetCar, StreetRace>): void {
  if (race.state.series?.zone) modes(race);
}

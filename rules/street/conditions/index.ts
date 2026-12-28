/**
 * Conditions: full course yellows, rain and tire wear. Each is asked for in the race's setup, as `setup.conditions`, and
 * is off when it is left out: then nothing here runs, nothing is drawn and the race is the same as without this folder.
 *
 * What rain and a yellow draw comes from a stream of their own, so the same seed has the same grid, plans and starts.
 */
import { hash2, type Race, type RaceSetup } from 'race-manager-3d-engine';
import config from '../../../config/street.json' with { type: 'json' };
import type { StreetCar, StreetRace } from '../index.ts';
import { drawRain, newRain, runRain, type RainCall, type RainState } from './rain.ts';
import { wearTires } from './wear.ts';
import { newYellows, watch, type YellowState } from './yellow.ts';

export { drivesUnderYellow, neutral, pitsUnderYellow, stopUnderYellow, underYellow, type Yellow } from './yellow.ts';
export { forecastRain, RAINS, type RainCall, type RainReport } from './rain.ts';
export { bentHubs, knockHub, punctureChance, WHEELS, type Wheel } from './punctures.ts';
export { changeTime, tiresHold } from './wear.ts';

const { rain } = config.conditions;

/** What a race can be asked for. */
export interface StreetConditions {
  /** Marshals call a full course yellow when a car stops on the track or loses a big part. */
  yellows?: boolean;
  /** With yellows: for some of the stops a safety car comes out instead, and the field closes up behind it. */
  safetyCar?: boolean;
  /** `any` leaves it to the seed. */
  rain?: RainCall;
  /** Tires wear, hold less in the corners as they do, and can puncture. */
  wear?: boolean;
}

/** Their part of `race.state`: there only when at least one is on. Plain JSON data. */
export interface ConditionsState {
  yellow?: YellowState;
  rain?: RainState;
}

type R = Race<StreetCar, StreetRace>;

/** The engine passes on what it doesn't know. */
export const asked = (setup: RaceSetup): StreetConditions => (setup as RaceSetup & { conditions?: StreetConditions }).conditions ?? {};

/**
 * A number from 0 to 1 that depends on the race's seed and on what it is for, and on nothing that has happened on the road.
 */
export const drawn = (seed: number, what: number, nth = 0): number => hash2(seed * 31 + what, nth);

/** In `createState`. Undefined when everything is off, so that it leaves no trace in the race's state. */
export function conditionsFor(setup: RaceSetup): ConditionsState | undefined {
  const { yellows, rain: call } = asked(setup);
  const plan = call && drawRain(call, (nth) => drawn(setup.seed, 1, nth));
  if (!yellows && !plan) return undefined;
  return {
    ...(yellows && { yellow: newYellows() }),
    ...(plan && { rain: newRain(plan) }),
  };
}

/** Once a step, before the cars are looked at. */
export function runConditions(race: R): void {
  const { conditions } = race.state;
  if (conditions?.rain) runRain(race, conditions.rain);
  if (conditions?.yellow) watch(race, conditions.yellow);
  if (asked(race.setup).wear) for (const car of race.cars) wearTires(race, car);
}

/** How many times as likely a poor start is on this road. 1 on a dry one. */
export const slippery = (setup: RaceSetup): number => 1 + rain.wheelspin * (conditionsFor(setup)?.rain?.water ?? 0);

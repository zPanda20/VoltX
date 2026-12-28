/**
 * Tire wear. A set is made for one race distance, whatever that is: at 1 it is worn out. Attacking and fighting wear it
 * faster, saving and a wet road slower, and a slide leaves a flat spot. Worn tires hold less in the corners.
 */
import { TICK, type Car, type Race } from 'race-manager-3d-engine';
import config from '../../../config/street.json' with { type: 'json' };
import { beside } from '../battle.ts';
import type { StreetCar, StreetRace } from '../index.ts';
import { riskPuncture } from './punctures.ts';

const { wear: numbers } = config.conditions;

type R = Race<StreetCar, StreetRace>;
type C = Car<StreetCar>;

/** Once a step. */
export function wearTires(race: R, car: C): void {
  const e = car.ext;
  e.wear ??= 0;
  if (!race.racing(car) || car.state !== 'drive') return;
  const water = race.state.conditions?.rain?.water ?? 0;
  const call = e.onAttack ? numbers.attack : e.call === 'save' ? numbers.save : 1;
  const fights = e.attacks || beside(car) ? numbers.fights : 1;
  // A driver with 75 for consistency is the average one.
  const hands = 1 + (numbers.consistency * (75 - car.entry.driver.ratings.consistency)) / 100;
  const share = (car.v * TICK) / (race.lapLength * race.setup.laps);
  e.wear += share * call * fights * hands * (1 - numbers.wet * water);
  // The moment a slide begins.
  if (e.slide && race.t - e.slide.since < TICK / 2) e.wear += numbers.flatSpot;
  riskPuncture(race, car, share);
}

/** With tire wear on, every stop puts on new ones: the seconds that takes, while others mend the car or charge it. */
export const changeTime = ({ ext }: C): number => (ext.wear === undefined ? 0 : numbers.change);

/** The share of its speed in the corners that a car has left on these tires. */
export const tiresHold = ({ ext: { wear = 0 } }: C): number => 1 - numbers.loses * Math.min(numbers.most, wear);

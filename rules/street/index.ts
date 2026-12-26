/**
 * VoltX's race rules, as one plug-in for the engine. Imports only the engine
 * and its own config, so Parc Fermé can take this folder as it is.
 *
 * Skeleton (M0): cars race on driver ratings alone. Energy and leaning are M1.
 * The numbers in config/street.json are untuned starting points.
 */
import { drawStart, type RulesPlugin } from 'race-manager-3d-engine';
import config from '../../config/street.json' with { type: 'json' };

const { vehicle, asphalt, knobs, paceSpread } = config;

/** State per car. Plain JSON data. Empty until M1. */
export type StreetCar = Record<string, never>;
/** State per race. */
export type StreetRace = Record<string, never>;

export const street: RulesPlugin<StreetCar, StreetRace> = {
  id: 'voltx-street',
  // Change this whenever the same race would come out differently.
  version: '1',
  vehicle,
  surfaces: { asphalt },
  knobs,
  // Real hills (Luke): climbs and descents change speed and grip.
  slopes: true,

  createState: () => ({}),
  setupCar: ({ entry, rng }) => ({
    pace: { asphalt: 1 + (paceSpread * (entry.driver.ratings.pace - 75)) / 25 },
    grip: { asphalt: 1 },
    aggression: entry.driver.ratings.aggression,
    style: 'balanced',
    start: drawStart(knobs, rng, entry.driver.ratings.starts),
    ext: {},
  }),

  /** Once the winner is home, everyone finishes at the line. */
  isFinished: (race, car) => car.lap >= race.setup.laps || race.cars.some((other) => other.finished),
};

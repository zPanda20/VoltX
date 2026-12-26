/**
 * VoltX's race rules, as one plug-in for the engine. Imports only the engine
 * and its own config, so Parc Fermé can take this folder as it is.
 *
 * So far: energy, tow, lift and coast, and when to go for a pass (energy.ts). Leaning, damage and live calls come next.
 * What each number in config/street.json does is in docs/street-rules.md.
 */
import { drawStart, type Car, type Race, type RulesPlugin } from 'race-manager-3d-engine';
import config from '../../config/street.json' with { type: 'json' };
import { driving, inFinale, lifts, mapEnergy, powerOf, toPassing, PLANS, rolling, useEnergy, type EnergyMap, type EnergyPlan } from './energy.ts';

const { vehicle, asphalt, knobs, paceSpread } = config;

/** State per car. Plain JSON data. */
export interface StreetCar {
  /** Share of the battery left. */
  energy: number;
  plan: EnergyPlan;
  /** How far before a braking zone it has to come off the power to make the battery last (m). */
  lift: number;
  /** 0 in clean air to 1 right behind another car. */
  tow: number;
  /** Battery above what the plan wants by now. */
  spare: number;
  /** Speed a step ago. */
  speed: number;
  empty: boolean;
  /** Off the power for a corner. */
  rolls: boolean;
  /** The next car up the road, or -1. */
  behind: number;
  /** In front, and in no hurry: see mood(). */
  leading: boolean;
}
/** State per race. */
export interface StreetRace {
  /** Worked out in the first step. */
  energy: EnergyMap | null;
}

/** Would it go for the car ahead here? */
const attacks = (race: Race<StreetCar, StreetRace>, car: Car<StreetCar>, other: Car<StreetCar>): boolean =>
  toPassing(race, car) <= config.energy.passFrom &&
  car.ext.spare > other.ext.spare + (inFinale(race, car) ? config.energy.finaleSpare : config.energy.passSpare);

export const street: RulesPlugin<StreetCar, StreetRace> = {
  id: 'voltx-street',
  // Change this whenever the same race would come out differently.
  version: '2',
  vehicle,
  surfaces: { asphalt },
  knobs,
  // Real hills (Luke): climbs and descents change speed and grip.
  slopes: true,

  channels: ['energy'],
  lapSeconds: 105,
  maxLapSeconds: 240,

  createState: () => ({ energy: null }),
  setupCar: ({ entry, rng }) => ({
    pace: { asphalt: 1 + (paceSpread * (entry.driver.ratings.pace - 75)) / 25 },
    grip: { asphalt: 1 },
    aggression: entry.driver.ratings.aggression,
    style: 'balanced',
    start: drawStart(knobs, rng, entry.driver.ratings.starts),
    ext: { energy: 1, plan: PLANS[Math.floor(rng() * PLANS.length)]!, lift: 0, spare: 0, tow: 0, speed: 0, empty: false, rolls: false, behind: -1, leading: false },
  }),

  beforeTick(race) {
    race.state.energy ??= mapEnergy(race.cars[0]!.lines.lines.main!, race.setup.laps);
    for (const car of race.cars) useEnergy(race, car);
  },
  drive(race, car, target) {
    if (car.finished) return;
    // Not alongside by the corner: tuck in behind again.
    if (car.passSide && toPassing(race, car) > config.energy.passFrom) {
      const other = race.cars[car.passTarget]!;
      if (other.state === 'drive' && !other.ext.empty && other.progress - car.progress > config.vehicle.length / 2) car.passSide = 0;
    }
    // What the corner ahead allows. The rules only ever take off the power: nothing below slows a car harder than rolling does.
    const allowed = target.v;
    const ahead = race.cars[car.ext.behind];
    const attacking = !!ahead && (car.passSide !== 0 || (ahead.progress - car.progress < config.energy.attackGap && attacks(race, car, ahead)));
    target.v = Math.min(target.v, driving(car, powerOf(race, car, attacking)));
    // In a train a driver keeps the tow but not the bumper: it closes in gently, and rolls when it gets too close.
    if (ahead && !attacking && car.path === ahead.path) {
      const { trainGap, closing } = config.energy;
      const room = ahead.progress - car.progress - trainGap * car.v;
      target.v = Math.min(target.v, ahead.v + closing * room);
    }
    // Off the power before the corner, and as soon as the car ahead is: the whole train rolls in together.
    // Rolling into a corner is cheap in time, so a driver does some of it anyway, unless there is a place to win or the end is near.
    const alone = lifts(race, car, attacking ? car.ext.lift * config.energy.passLift : Math.max(inFinale(race, car) ? config.energy.finaleLift : config.energy.leastLift, car.ext.lift));
    car.ext.rolls = alone || (!!ahead?.ext.rolls && !attacking && car.v > ahead.v - 1 && ahead.progress - car.progress < config.energy.chain * car.v);
    if (car.ext.rolls) target.v = 0;
    if (car.ext.empty) target.v = Math.min(target.v, 8);
    target.v = Math.min(allowed, Math.max(target.v, rolling(car)));
  },
  /**
   * Passes are made on the way into a heavy braking zone. Until the end nears, going past costs the tow, so only a
   * driver with energy to spare over the other one does it.
   */
  mayPass: (race, car, other) => other.state !== 'drive' || other.ext.empty || attacks(race, car, other),
  channelValues: (_race, car) => [car.ext.energy],
  result: (_race, car) => ({ energy: car.ext.energy, plan: car.ext.plan }),

  /** Once the winner is home, everyone finishes at the line. */
  isFinished: (race, car) => car.lap >= race.setup.laps || race.cars.some((other) => other.finished),
};

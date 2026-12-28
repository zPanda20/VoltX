/**
 * Punctures, with tire wear on. Any tire can pick one up from bad luck. From `from` of its life on the danger grows with
 * the wear, and a bent wheel hub multiplies it. The danger is counted by share of the race, like the wear, so a race has about as many
 * whatever its distance.
 *
 * Each set of tires has its luck drawn when it goes on, from a stream of its own, and goes flat once the danger it has been through adds up to that.
 */
import { dmath, type Car, type Race } from 'race-manager-3d-engine';
import config from '../../../config/street.json' with { type: 'json' };
import type { StreetCar, StreetRace } from '../index.ts';
import { drawn } from './index.ts';

const { punctures: numbers } = config.conditions;

type R = Race<StreetCar, StreetRace>;
type C = Car<StreetCar>;

/** In the order of the bits in `ext.hubs`. */
export const WHEELS = ['FL', 'FR', 'RL', 'RR'] as const;
export type Wheel = (typeof WHEELS)[number];

/** The wheels whose hub is bent. */
export const bentHubs = (hubs: number): Wheel[] => WHEELS.filter((_, i) => hubs & (1 << i));

/** How much likelier a puncture is for the hubs that are bent. */
const byHubs = (hubs = 0): number => 1 + numbers.hub * bentHubs(hubs).length;
/** How far into the dangerous part of its life a set is: 0 before it, 1 worn out. */
const late = (wear: number): number => Math.max(0, wear - numbers.from) / (1 - numbers.from);

/** Multiplied out: `**` may differ from one browser to the next. */
const power = (x: number, n: 2 | 3): number => (n === 2 ? x * x : x * x * x);

/** Once a step, for a car that has driven this share of the race. */
export function riskPuncture(race: R, car: C, share: number): void {
  const e = car.ext;
  e.risk ??= 0;
  if (car.puncture || car.path !== 'main') return;
  e.risk += share * (numbers.luck + numbers.worn * power(late(e.wear!), 2)) * byHubs(e.hubs);
  if (dmath.exp(-e.risk) < drawn(race.setup.seed, 100 + car.idx, e.stops)) race.fail(car, 'puncture');
}

/** The chance of a puncture on a set worn this much, over this share of the race from here on. */
export function punctureChance(wear: number, hubs: number, share: number): number {
  const grown = power(late(wear + share), 3) - power(late(wear), 3);
  return 1 - dmath.exp(-(numbers.luck * share + (numbers.worn * (1 - numbers.from) * grown) / 3) * byHubs(hubs));
}

/** A knock that has bent (1) or broken (2) the cover of a wheel can bend its hub too. */
export function knockHub(race: R, car: C, wheel: Wheel, level: number): void {
  const e = car.ext;
  const bit = 1 << WHEELS.indexOf(wheel);
  if (e.wear === undefined || (e.hubs ?? 0) & bit) return;
  if (drawn(race.setup.seed, 200 + car.idx, race.tick * 4 + WHEELS.indexOf(wheel)) >= numbers.bends[level - 1]!) return;
  e.hubs = (e.hubs ?? 0) | bit;
  race.event('hub', [car.idx], car.lap, wheel);
}

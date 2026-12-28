/**
 * Contact and what it breaks. Side knocks are normal and cost a little time. Hard hits, mostly nose to tail, bend a part
 * or break it off, and that slows the car until it is repaired in the pits (pits.ts).
 */
import { defaultContact, type Car, type ContactInfo, type Race } from 'race-manager-3d-engine';
import config from '../../config/street.json' with { type: 'json' };
import { bentHubs, knockHub, type Wheel } from './conditions/index.ts';
import type { StreetCar, StreetRace } from './index.ts';
import { isLeaning, seenFrom } from './lean.ts';

const { vehicle, damage: numbers } = config;
/** The engine's own number for a car with a puncture (healthFactor). */
export const PUNCTURE = 0.16;

/** In the order of the bits in the `damage` channel. Every chassis has these parts; what they look like is its own. */
export const PARTS = ['nose', 'coverFL', 'coverFR', 'coverRL', 'coverRR', 'tail'] as const;
export type Part = (typeof PARTS)[number];
/** 0 whole, 1 bent, 2 broken off. */
export type Level = 0 | 1 | 2;
export type Parts = Record<Part, Level>;

type R = Race<StreetCar, StreetRace>;
type C = Car<StreetCar>;

export const whole = (): Parts => ({ nose: 0, coverFL: 0, coverFR: 0, coverRL: 0, coverRR: 0, tail: 0 });

const kindOf = (part: Part): 'nose' | 'cover' | 'tail' => (part === 'nose' || part === 'tail' ? part : 'cover');

/** What broken parts cost: a share of the car's speed. */
export const partsSlow = (parts: Parts): number => PARTS.reduce((sum, part) => sum + (parts[part] ? numbers.slows[kindOf(part)][parts[part] - 1]! : 0), 0);

/** The same with a puncture, which the engine takes off the speed by itself. */
export const slowed = (car: C): number => 1 - (1 - partsSlow(car.ext.parts)) * (car.puncture ? 1 - PUNCTURE : 1);

/** Seconds in the box to put it all right, with a new tire for a puncture and new hubs for bent ones. */
export const repairTime = (car: C): number =>
  PARTS.reduce((sum, part) => sum + (car.ext.parts[part] ? numbers.repair[kindOf(part)][car.ext.parts[part] - 1]! : 0), (car.puncture ? numbers.tire : 0) + numbers.hub * bentHubs(car.ext.hubs ?? 0).length);

export const brokenness = (car: C): number => PARTS.reduce((sum, part) => sum + car.ext.parts[part], 0);

const BITS = [1, 4, 16, 64, 256, 1024];
/** Where the bent hubs begin, above the parts. */
export const HUBS = 4096;
/** Two bits per part, the first part lowest, then one for each bent hub. A frame's numbers hold this exactly. */
export const packParts = (parts: Parts, hubs = 0): number => PARTS.reduce((sum, part, i) => sum + parts[part] * BITS[i]!, hubs * HUBS);

export function breakPart(race: R, car: C, part: Part, by: Level): void {
  const level = Math.min(2, car.ext.parts[part] + by) as Level;
  // The wheel is right behind its cover, also when that has gone already.
  if (part.startsWith('cover')) knockHub(race, car, part.slice(5) as Wheel, level);
  if (level === car.ext.parts[part]) return;
  car.ext.parts[part] = level;
  race.event('damage', [car.idx], level, part);
}

/** Where on `car` did `other` hit it? */
function partHit(car: C, other: C): Part {
  const { along, across } = seenFrom(car, other);
  if (Math.abs(along) > vehicle.length * numbers.ends) return along > 0 ? 'nose' : 'tail';
  if (along > 0) return across > 0 ? 'coverFR' : 'coverFL';
  return across > 0 ? 'coverRR' : 'coverRL';
}

export function contact(race: R, hit: ContactInfo<StreetCar>): void {
  const { hitter, victim, closing, kind } = hit;
  if (kind === 'side' && isLeaning(hitter, victim)) {
    race.event('contact', [hitter.idx, victim.idx], closing, 'side');
    return;
  }
  defaultContact(race, hit);
  // The parts say what is broken, not the engine's single number.
  hitter.damage = victim.damage = 0;
  for (const [car, other] of [[hitter, victim], [victim, hitter]] as const) {
    const part = partHit(car, other);
    // The car that runs into the other takes the worst of it. Wheel covers are made for rubbing.
    const force = closing * (car === hitter ? 1 : numbers.victim) * (part.startsWith('cover') ? numbers.side : 1) * (0.7 + 0.6 * race.rng());
    if (force >= numbers.breaks) breakPart(race, car, part, 2);
    else if (force >= numbers.bends) breakPart(race, car, part, 1);
    if (force >= numbers.retires && race.racing(car)) race.fail(car, 'retired');
  }
}

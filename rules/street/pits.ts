/**
 * The pit lane: a speed limit, one box for each team, and repairs that take time. The two cars of a team share a box,
 * so the second waits behind the first. Tracks without a branch called `pit` have no stops.
 */
import { TICK, type Car, type DriveTarget, type Race } from 'race-manager-3d-engine';
import config from '../../config/street.json' with { type: 'json' };
import { repairTime, slowed, whole } from './damage.ts';
import { losesALap } from './energy.ts';
import type { StreetCar, StreetRace } from './index.ts';

const { vehicle, pit: numbers } = config;

type R = Race<StreetCar, StreetRace>;
type C = Car<StreetCar>;

interface PitLane {
  boxes: { from: number; spacing: number; side: number };
  limit: { from: number; to: number };
}
const laneOf = (race: R): PitLane => {
  const { pitBoxes, pitLimit } = race.track.def.data as { pitBoxes: PitLane['boxes']; pitLimit: PitLane['limit'] };
  return { boxes: pitBoxes, limit: pitLimit };
};

/** Teams have their boxes in the order in which they stand in the entries. */
function boxAt(race: R, car: C): number {
  const teams = [...new Set(race.cars.map((c) => c.entry.driver.team))];
  const { from, spacing } = laneOf(race).boxes;
  return from + teams.indexOf(car.entry.driver.team) * spacing;
}

/** What staying out and what stopping costs this driver by the flag, in seconds. */
export function choice(race: R, car: C): { stay: number; stop: number } {
  const lapsLeft = race.setup.laps - car.progress / race.lapLength;
  return { stay: losesALap(race.state.energy!, slowed(car)) * lapsLeft, stop: numbers.lane + numbers.stand + repairTime(car) };
}

/** A stop pays if what is broken would cost more until the flag. */
export function wantsRepair(race: R, car: C): boolean {
  if (car.ext.told === 'box') return true;
  // On the last lap there is nothing to win back.
  if (car.ext.told === 'stay' || car.lap >= race.setup.laps - 1) return false;
  const { stay, stop } = choice(race, car);
  return stay > stop;
}

export function driveInPit(race: R, car: C, target: DriveTarget): void {
  const { boxes, limit } = laneOf(race);
  if (car.s < limit.to) target.v = Math.min(target.v, car.s > limit.from ? numbers.speed : Math.max(numbers.speed, race.brakingSpeed(car, limit.from - car.s, numbers.speed)));
  if (car.ext.stop !== null && car.ext.stop <= 0) return;
  const box = boxAt(race, car);
  // A teammate in the box: stop behind it.
  const busy = race.cars.some((c) => c !== car && c.entry.driver.team === car.entry.driver.team && c.path === car.path && c.s > car.s && c.s < box + 2 && !(c.ext.stop !== null && c.ext.stop <= 0));
  const at = busy ? box - vehicle.length - 1.2 : box;
  if (car.s < at - 40) return;
  if (car.s > at - 25) target.d = boxes.side;
  target.follow = false;
  target.v = Math.min(target.v, car.s > at - 0.3 ? 0 : Math.max(1.5, race.brakingSpeed(car, at - car.s)));
}

/** Once a step: stand, repair and go. */
export function stops(race: R): void {
  for (const car of race.cars) {
    const e = car.ext;
    if (car.path !== 'pit') continue;
    const box = boxAt(race, car);
    if (e.stop === null && car.v < 0.2 && car.s > box - vehicle.length - 2) {
      // Standing still behind a teammate isn't a jam either.
      car.parked = true;
      if (car.s < box - 1.5) {
        const free = !race.cars.some((c) => c !== car && c.path === 'pit' && c.parked && c.s > car.s && c.s < box + 2);
        if (free) car.parked = false;
        continue;
      }
      e.stop = numbers.stand + repairTime(car);
    }
    if (e.stop !== null && e.stop > 0) {
      e.stop -= TICK;
      if (e.stop > 0) continue;
      e.parts = whole();
      car.puncture = false;
      e.stops++;
      car.parked = false;
    }
  }
}

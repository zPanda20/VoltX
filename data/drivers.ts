/**
 * The drivers, and who drives which car: two seats a team, in the order of data/makes.json. The number belongs to the
 * seat, as a painted livery does. A driver's id never has a team in it, so that a driver can move. Those without a seat
 * wait for one. A season begins like this and then goes its own way (src/season/).
 */
import type { Entry } from 'race-manager-3d-engine';
import file from './drivers.json' with { type: 'json' };
import { GARAGE_ONLY } from './makes.ts';

export interface Driver {
  id: string;
  name: string;
  /** Three letters for the timing tower. */
  code: string;
  /** Three letters, as in sport. */
  country: string;
  age: number;
  ratings: Record<'pace' | 'racecraft' | 'aggression' | 'consistency' | 'starts', number>;
}
export interface Seat {
  team: string;
  number: number;
  driver: string;
}

export const DRIVERS: readonly Driver[] = file.drivers;
export const SEATS: readonly Seat[] = file.seats;
/** The race numbers of a make's two cars, on the grid or not. */
export const numbersOf = (make: string): readonly number[] => GARAGE_ONLY.find(({ id }) => id === make)?.numbers ?? SEATS.filter(({ team }) => team === make).map(({ number }) => number);
export const driverOf = (id: string): Driver => DRIVERS.find((driver) => driver.id === id)!;

/** The field, for an event's `entries`. New objects every time: a plan goes into an entry's `calls`. */
export const field = (seats = SEATS, drivers = DRIVERS): Entry[] =>
  seats.map(({ team, number, driver }) => {
    const { id, name, code, ratings } = drivers.find((d) => d.id === driver)!;
    return { driver: { id, name, code, team, number, ratings: { ...ratings } }, calls: {} };
  });

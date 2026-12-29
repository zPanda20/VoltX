/**
 * The drivers, and who drives which car: two seats a team, in the order of data/makes.json. The number belongs to the
 * seat, as a painted livery does. A driver's id never has a team in it, so that a driver can move.
 */
import type { Entry } from 'race-manager-3d-engine';
import file from './drivers.json' with { type: 'json' };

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
export const driverOf = (id: string): Driver => DRIVERS.find((driver) => driver.id === id)!;

/** The field, for an event's `entries`. New objects every time: a plan goes into an entry's `calls`. */
export const field = (): Entry[] =>
  SEATS.map(({ team, number, driver }) => {
    const { id, name, code, ratings } = driverOf(driver);
    return { driver: { id, name, code, team, number, ratings: { ...ratings } }, calls: {} };
  });

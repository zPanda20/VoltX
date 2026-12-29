/**
 * The powertrain makes: one team of two cars each, on the chassis it chose. The order is the grid's for now.
 *
 * `"names": "standIn"` in makes.json swaps every real name at once. Code goes by the ids, which are never a real name.
 */
import type { Chassis } from '../assets/cars/cars.ts';
import file from './makes.json' with { type: 'json' };

export interface Make {
  id: string;
  name: string;
  chassis: Chassis;
  colors: [string, string];
}

/** A make that has cars in the garage but never races. No seats, so its race numbers are here. */
export interface GarageMake extends Make {
  numbers: [number, number];
}

const named = <T extends { name: string; standIn: string }>({ name, standIn, ...make }: T) => ({ ...make, name: file.names === 'real' ? name : standIn });
/** Those on the grid. */
export const MAKES = file.makes.map(named) as Make[];
export const GARAGE_ONLY = file.garageOnly.map(named) as GarageMake[];
export const makeOf = (team: string): Make => [...MAKES, ...GARAGE_ONLY].find(({ id }) => id === team)!;

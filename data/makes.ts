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

/** A make that waits in the garage until a season gives it a place on the grid (src/season/grid.ts). No seats, so its race numbers are here. */
export interface GarageMake extends Make {
  numbers: [number, number];
}

const named = <T extends { name: string; standIn: string }>({ name, standIn, ...make }: T) => ({ ...make, name: file.names === 'real' ? name : standIn });
/** Those on the grid of single races, and of a season until the player changes it. */
export const MAKES = file.makes.map(named) as Make[];
export const GARAGE_ONLY = file.garageOnly.map(named) as GarageMake[];
export const ALL_MAKES: readonly Make[] = [...MAKES, ...GARAGE_ONLY];
export const makeOf = (team: string): Make => ALL_MAKES.find(({ id }) => id === team)!;

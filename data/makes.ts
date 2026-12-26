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

export const MAKES = file.makes.map(({ name, standIn, ...make }) => ({ ...make, name: file.names === 'real' ? name : standIn })) as Make[];
export const makeOf = (team: string): Make => MAKES.find(({ id }) => id === team)!;

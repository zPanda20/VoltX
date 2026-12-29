/** What a car puts on. Browser only: the pictures come through Vite. */
import type { Livery } from 'race-manager-3d-engine/render';
import type { Chassis } from '../assets/cars/cars.ts';
import { makeOf } from '../data/makes.ts';
import { fileOf, liveryOf } from './liveries.ts';

const PICTURES = import.meta.glob<string>('./*.webp', { query: '?url', import: 'default', eager: true });

/**
 * Its painted livery if it has one, else its team's two colours: what `RaceCar.applyLivery` takes.
 * @param chassis the body it is for. A painting is drawn for its make's own, and would lie wrong on another.
 */
export function outfit(team: string, number: number | string, chassis: Chassis = makeOf(team).chassis): Livery {
  const painted = chassis === makeOf(team).chassis ? liveryOf(team, number) : undefined;
  const [paint, paint2] = painted?.colors ?? makeOf(team).colors;
  return { image: painted && PICTURES[`./${fileOf(painted)}`], paint, paint2 };
}

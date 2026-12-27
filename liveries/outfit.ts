/** What a car puts on. Browser only: the pictures come through Vite. */
import type { Livery } from 'race-manager-3d-engine/render';
import { makeOf } from '../data/makes.ts';
import { fileOf, liveryOf } from './liveries.ts';

const PICTURES = import.meta.glob<string>('./*.webp', { query: '?url', import: 'default', eager: true });

/** Its painted livery if it has one, else its team's two colours: what `RaceCar.applyLivery` takes. */
export function outfit(team: string, number: number | string): Livery {
  const painted = liveryOf(team, number);
  const [paint, paint2] = painted?.colors ?? makeOf(team).colors;
  return { image: painted && PICTURES[`./${fileOf(painted)}`], paint, paint2 };
}

/** Which cars are in the garage. Plain data, so that the tests can read it. */
import type { Chassis } from '../../assets/cars/cars.ts';
import { numbersOf } from '../../data/drivers.ts';
import { ALL_MAKES, makeOf, MAKES, type Make } from '../../data/makes.ts';
import { chassisOf, type Season } from '../season/season.ts';

export interface Stand {
  make: Make;
  /** The race numbers of its two cars. */
  numbers: readonly number[];
  /** Does it have a place on the grid? */
  races: boolean;
  /** The make's own, but for the player's team in a season. */
  chassis: Chassis;
}

/** Those on the grid first: a season's, or without one that of single races. */
export function standsOf(season: Season | null): Stand[] {
  const grid = season ? season.teams : MAKES.map(({ id }) => id);
  const stand = (races: boolean) => (make: Make): Stand => ({ make, numbers: numbersOf(make.id), races, chassis: season ? chassisOf(season, make.id) : make.chassis });
  return [...grid.map(makeOf).map(stand(true)), ...ALL_MAKES.filter(({ id }) => !grid.includes(id)).map(stand(false))];
}

export const CHASSIS_WORDS: Record<Chassis, { name: string; look: string }> = {
  arrow: { name: 'Arrow chassis', look: 'Pointed nose and flowing wheel covers.' },
  bruiser: { name: 'Bruiser chassis', look: 'Wide blunt nose, boxy side pods and one big rear wing.' },
  delta: { name: 'Delta chassis', look: 'Split nose, twin tail fins, and a bridge that joins the rear covers.' },
};

/** What the page's address asks for: `#ashcombe`, or `#ashcombe/51` for one car. Anything unknown gives the first stand. */
export function standAt(stands: readonly Stand[], hash: string): { stand: Stand; car: number | null } {
  const [id, number] = hash.replace(/^#/, '').split('/');
  const stand = stands.find(({ make }) => make.id === id);
  if (!stand) return { stand: stands[0]!, car: null };
  const car = stand.numbers.indexOf(Number(number));
  return { stand, car: car < 0 ? null : car };
}
export const addressOf = ({ make, numbers }: Stand, car: number | null): string => `#${make.id}${car === null ? '' : `/${numbers[car]}`}`;

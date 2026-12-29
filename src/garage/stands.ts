/** Which cars are in the garage. Plain data, so that the tests can read it. */
import type { Chassis } from '../../assets/cars/cars.ts';
import { SEATS } from '../../data/drivers.ts';
import { GARAGE_ONLY, MAKES, type Make } from '../../data/makes.ts';

export interface Stand {
  make: Make;
  /** The race numbers of its two cars. */
  numbers: readonly number[];
  /** False for a make that never races. */
  races: boolean;
}

export const STANDS: readonly Stand[] = [
  ...MAKES.map((make) => ({ make, numbers: SEATS.filter((seat) => seat.team === make.id).map((seat) => seat.number), races: true })),
  ...GARAGE_ONLY.map((make) => ({ make, numbers: make.numbers, races: false })),
];

export const CHASSIS_WORDS: Record<Chassis, { name: string; look: string }> = {
  arrow: { name: 'Arrow chassis', look: 'Pointed nose and flowing wheel covers.' },
  bruiser: { name: 'Bruiser chassis', look: 'Wide blunt nose, boxy side pods and one big rear wing.' },
  delta: { name: 'Delta chassis', look: 'Split nose, twin tail fins, and a bridge that joins the rear covers.' },
};

/** What the page's address asks for: `#ashcombe`, or `#ashcombe/51` for one car. Anything unknown gives the first stand. */
export function standAt(hash: string): { stand: Stand; car: number | null } {
  const [id, number] = hash.replace(/^#/, '').split('/');
  const stand = STANDS.find(({ make }) => make.id === id);
  if (!stand) return { stand: STANDS[0]!, car: null };
  const car = stand.numbers.indexOf(Number(number));
  return { stand, car: car < 0 ? null : car };
}
export const addressOf = ({ make, numbers }: Stand, car: number | null): string => `#${make.id}${car === null ? '' : `/${numbers[car]}`}`;

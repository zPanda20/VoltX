/**
 * The painted liveries. A livery belongs to a team's seat: `<team id>-<seat>.webp` in this folder, on the template of the
 * box in assets/cars/cars.ts. The paintings carry their maker's name and badge (Luke), so they are worn only while
 * data/makes.json has the real names. No versions for the stand-ins are painted yet.
 *
 * Plain data, so that tests and scripts can read it. The pictures themselves come through outfit.ts.
 */
import makes from '../data/makes.json' with { type: 'json' };

export interface Livery {
  team: string;
  seat: 1 | 2;
  /** The race number it was painted for. */
  number: number;
  /** The two colours under the painting: the game lets a little of them show on the front corners. */
  colors: [string, string];
}

const pair = (team: string, numbers: [number, number], colors: [[string, string], [string, string]]): Livery[] =>
  ([0, 1] as const).map((i) => ({ team, seat: i === 0 ? 1 : 2, number: numbers[i], colors: colors[i] }));

export const LIVERIES: Livery[] = [
  ...pair('aurelle', [8, 9], [['#ffd60a', '#141518'], ['#141518', '#ffd60a']]),
  ...pair('ashcombe', [20, 51], [['#111416', '#38dcd7'], ['#38dcd7', '#111416']]),
  ...pair('yunfeng', [88, 68], [['#5a5e63', '#62c8f0'], ['#62c8f0', '#5a5e63']]),
  ...pair('wyvern', [6, 7], [['#f6f6f4', '#131416'], ['#131416', '#f6f6f4']]),
  ...pair('eisenwald', [33, 66], [['#f6f6f4', '#e2231a'], ['#f6f6f4', '#ffc800']]),
  ...pair('isarwerk', [27, 28], [['#f7f7f6', '#f5301f'], ['#f7f7f6', '#1f86e0']]),
];

/** The livery of a team's car with this number, or undefined: then the car wears its team's colours. */
export const liveryOf = (team: string, number: number | string, names: string = makes.names): Livery | undefined =>
  names === 'real' ? LIVERIES.find((livery) => livery.team === team && livery.number === number) : undefined;

export const fileOf = ({ team, seat }: Livery): string => `${team}-${seat}.webp`;

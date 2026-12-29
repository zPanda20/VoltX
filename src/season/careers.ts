/** The drivers from one season to the next: what they earn, how they grow and fade, who stops and who comes in. */
import type { Driver } from '../../data/drivers.ts';
import market from '../../data/market.json' with { type: 'json' };

export interface Contract {
  /** The last season it counts for. */
  until: number;
  /** A season, in credits. */
  salary: number;
}

/** A random number from 0 to 1 with a name of its own, so that one change does not reshuffle the others. */
export function chance(seed: number, name: string): number {
  let h = (0x811c9dc5 ^ seed) >>> 0;
  for (const letter of name) h = Math.imul(h ^ letter.codePointAt(0)!, 0x01000193);
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 2 ** 32;
}

/** How good a driver is, for the teams. All drivers have the same racecraft and starts. */
export const strength = ({ ratings }: Driver): number => ratings.pace + (ratings.consistency - 75) / 5;

/** Salaries are kept in tenths of a credit. */
export const tenths = (v: number): number => Math.round(v * 10) / 10;

const { careers, newcomers, salary } = market;

/** What a driver at this place among all of them, from the worst (0) to the best (1), usually earns: as in the engine's market. */
export const usualSalary = (place: number): number => tenths(salary.min + (salary.max - salary.min) * place ** 3);

/**
 * The first contracts. Of each team's two drivers one is free after this season and the other a season later, so that
 * every team has something to decide in every winter.
 */
export function firstContracts(drivers: readonly Driver[], seats: readonly string[], seed: number, season: number): Record<string, Contract> {
  const order = [...drivers].sort((a, b) => strength(a) - strength(b) || (a.id < b.id ? 1 : -1)).map(({ id }) => id);
  return Object.fromEntries(
    seats.map((id, i) => {
      const first = chance(seed, `contract/${Math.floor(i / 2)}`) < 0.5 ? 0 : 1;
      return [id, { until: season + (i % 2 === first ? 0 : 1), salary: usualSalary(order.indexOf(id) / (order.length - 1)) }];
    }),
  );
}

export interface NewYear {
  /** Everyone who can race next season, a year older. */
  drivers: Driver[];
  retired: Driver[];
  /** The ids of those who are new. */
  arrived: string[];
}

/** A winter in the drivers' lives. `seats`: who raced last season. `known`: ids that are taken for good, as the champions' are. */
export function newYear(drivers: readonly Driver[], seats: readonly string[], known: readonly string[], seed: number, season: number): NewYear {
  const luck = (what: string, id: string) => chance(seed, `${season}/${what}/${id}`);
  const { grows, fades, retires, givesUp, pace } = careers;
  const goingOn: Driver[] = [];
  const retired: Driver[] = [];
  for (const driver of drivers) {
    const age = driver.age + 1;
    const stops = age >= 39 ? 1 : ((retires as Record<string, number>)[age] ?? 0);
    const tired = !seats.includes(driver.id) && age >= givesUp.from ? givesUp.chance : 0;
    if (luck('retires', driver.id) < Math.max(stops, tired)) {
      retired.push(driver);
      continue;
    }
    const change = age <= grows.until && luck('grows', driver.id) < grows.chance ? 1 : age >= fades.from && luck('fades', driver.id) < fades.chance ? -1 : 0;
    goingOn.push({ ...driver, age, ratings: { ...driver.ratings, pace: Math.min(pace.max, Math.max(pace.min, driver.ratings.pace + change)) } });
  }
  const arrived = retired.map((_, i) => {
    const driver = newcomer([...drivers, ...goingOn], known, (what) => luck(what, `new-${i}`));
    goingOn.push(driver);
    return driver.id;
  });
  return { drivers: goingOn, retired, arrived };
}

const plain = (text: string): string => text.normalize('NFD').replace(/\p{M}/gu, '');

/** Someone new, with a name and code nobody has. */
function newcomer(present: readonly Driver[], known: readonly string[], luck: (what: string) => number): Driver {
  const everyName = newcomers.flatMap(({ country, first, last, ...more }) =>
    last.flatMap((family) => first.map((given) => ({ country, family, name: 'familyFirst' in more ? `${family} ${given}` : `${given} ${family}` }))),
  );
  const idOf = (name: string) => plain(name).toLowerCase().replaceAll(' ', '-');
  const codeOf = (family: string) => plain(family).slice(0, 3).toUpperCase();
  const free = everyName.filter(({ name, family }) => !known.includes(idOf(name)) && !present.some((d) => d.id === idOf(name) || d.code === codeOf(family)));
  const { country, family, name } = free[Math.floor(luck('name') * free.length)]!;
  const { age, pace, temper } = careers.newcomer;
  const between = ([from, to]: number[], what: string) => from! + Math.floor(luck(what) * (to! - from! + 1));
  const [aggression, consistency] = temper[Math.floor(luck('temper') * temper.length)] as [number, number];
  return { id: idOf(name), name, code: codeOf(family), country, age: between(age, 'age'), ratings: { pace: between(pace, 'pace'), racecraft: 75, aggression, consistency, starts: 75 } };
}

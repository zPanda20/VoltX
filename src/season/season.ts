/** A season: twelve rounds on six circuits, points, and the two championships. No page here, so the tests can read it. */
import type { CarResult } from 'race-manager-3d-engine';
import race from '../../config/street.json' with { type: 'json' };
import { DRIVERS, field, SEATS } from '../../data/drivers.ts';
import { MAKES } from '../../data/makes.ts';
import data from '../../data/season.json' with { type: 'json' };
import type { EventSetup, SeriesSwitches, StreetConditions } from '../../shared/street.ts';

export interface Round {
  track: string;
  circuit: string;
  /** First or second race of the double-header. */
  race: number;
}
export const ROUNDS: readonly Round[] = data.circuits.flatMap(({ name, tracks }) => tracks.map((track, i) => ({ track, circuit: name, race: i + 1 })));
export const roundName = ({ circuit, race }: Round): string => `${circuit}, race ${race}`;

/** What is kept of a race. Drivers by their id. The points are worked out from it. */
export interface RoundResult {
  /** Those who finished, the winner first. */
  classified: string[];
  /** Those who did not. */
  out: string[];
  pole: string;
  /** Who set the fastest lap, or null when nobody finished one. */
  fastest: string | null;
}

/** Plain JSON, as the browser keeps it. */
export interface Season {
  format: 1;
  /** 1 is the first. */
  number: number;
  seed: number;
  /** The player's team, or null to watch. */
  team: string | null;
  /** The rules, the same in every round. */
  series: SeriesSwitches;
  conditions: StreetConditions;
  rounds: RoundResult[];
  /** Who won the seasons before this one. */
  champions: { season: number; driver: string; team: string }[];
}

/** Largest seed a season may begin with: a round's has to stay under 2^27, as the engine's are made of sixteen times that. */
export const SEEDS = 2 ** 22;

export const newSeason = (seed: number, team: string | null, series: SeriesSwitches, conditions: StreetConditions): Season => ({ format: 1, number: 1, seed: seed % SEEDS, team, series, conditions, rounds: [], champions: [] });

export const isOver = ({ rounds }: Season): boolean => rounds.length >= ROUNDS.length;
/** The round to race next, or null after the last. */
export const nextRound = (season: Season): Round | null => ROUNDS[season.rounds.length] ?? null;

/** The next season, once this one is over: the same drivers, team and rules. */
export function seasonAfter(season: Season): Season {
  const [driver, team] = [driverTable(season)[0]!.id, teamTable(season)[0]!.id];
  return { ...season, number: season.number + 1, seed: (season.seed + 1) % SEEDS, rounds: [], champions: [...season.champions, { season: season.number, driver, team }] };
}

/** The next round as an event: the same season always gives the same one. */
export const eventOf = (season: Season, laps: number = race.race.laps): EventSetup => ({ seed: season.seed * ROUNDS.length + season.rounds.length, laps, entries: field(), conditions: season.conditions });

/** @param drivers the race's drivers by their id, in the order of the grid */
export function resultOf(drivers: readonly string[], results: readonly CarResult[]): RoundResult {
  const of = (status: CarResult['status']) => results.filter((r) => r.status === status).map((r) => drivers[r.car]!);
  const best = Math.min(...results.map((r) => r.bestLap ?? Infinity));
  // Laps are whole ticks, so two can be equal: then it goes to the one who finished ahead.
  const fastest = results.find((r) => r.bestLap === best);
  return { classified: of('finished'), out: of('dnf'), pole: drivers[0]!, fastest: fastest ? drivers[fastest.car]! : null };
}

/** The points of one round, for those who have any. The fastest lap counts only for a driver in the points. */
export function pointsOf({ classified, pole, fastest }: RoundResult): Map<string, number> {
  const points = new Map<string, number>();
  const add = (driver: string, more: number) => points.set(driver, (points.get(driver) ?? 0) + more);
  classified.slice(0, data.points.length).forEach((driver, i) => add(driver, data.points[i]!));
  if (fastest !== null && points.has(fastest)) add(fastest, data.fastestLap);
  add(pole, data.pole);
  return points;
}

export interface Standing {
  /** A driver's id, or a team's. */
  id: string;
  points: number;
  /** How often it finished in each place: wins first. */
  places: number[];
}

function table(season: Season, ids: readonly string[], ownerOf: (driver: string) => string): Standing[] {
  const lines = new Map(ids.map((id) => [id, { id, points: 0, places: new Array<number>(SEATS.length).fill(0) }]));
  for (const round of season.rounds) {
    for (const [driver, points] of pointsOf(round)) lines.get(ownerOf(driver))!.points += points;
    round.classified.forEach((driver, i) => lines.get(ownerOf(driver))!.places[i]!++);
  }
  // Equal on points: more wins, then more second places, and so on.
  return [...lines.values()].sort((a, b) => b.points - a.points || a.places.reduce((found, n, i) => found || b.places[i]! - n, 0));
}

export const teamOf = (driver: string): string => SEATS.find((seat) => seat.driver === driver)!.team;
export const driverTable = (season: Season): Standing[] => table(season, SEATS.map(({ driver }) => driver), (driver) => driver);
export const teamTable = (season: Season): Standing[] => table(season, MAKES.map(({ id }) => id), teamOf);

/** Has the leader of a table won it, whatever happens in the rounds left? `cars`: how many of its cars score. */
export function decided(season: Season, [first, second]: readonly Standing[], cars: 1 | 2): boolean {
  const most = data.pole + data.fastestLap + data.points.slice(0, cars).reduce((sum, p) => sum + p, 0);
  return isOver(season) || first!.points - second!.points > most * (ROUNDS.length - season.rounds.length);
}

const KEY = 'voltx-season';
type Store = Pick<Storage, 'getItem' | 'setItem'>;

/** The season the browser keeps, or null: there is none, or it is not one we can read. */
export function load(store: Store): Season | null {
  try {
    const season = JSON.parse(store.getItem(KEY) ?? 'null') as Season | null;
    const known = (id: string) => DRIVERS.some((driver) => driver.id === id);
    const good = season?.format === 1 && (season.team === null || MAKES.some(({ id }) => id === season.team)) && season.rounds.every((r) => [...r.classified, ...r.out, r.pole].every(known));
    return good ? season : null;
  } catch {
    return null;
  }
}

/** @returns false when the browser won't keep it */
export function save(store: Store, season: Season): boolean {
  try {
    store.setItem(KEY, JSON.stringify(season));
    return true;
  } catch {
    return false;
  }
}

/**
 * Add a round's result to the season and keep it. A result counts once: another tab may have raced this round already.
 * @param season as it was before the race
 */
export function record(store: Store, season: Season, result: RoundResult): boolean {
  const kept = load(store);
  if (!kept || kept.seed !== season.seed || kept.number !== season.number || kept.rounds.length !== season.rounds.length) return false;
  return save(store, { ...kept, rounds: [...kept.rounds, result] });
}

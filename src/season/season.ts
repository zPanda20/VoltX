/** A season: twelve rounds on six circuits, points, and the two championships. No page here, so the tests can read it. */
import type { CarResult } from 'race-manager-3d-engine';
import type { MarketDecision } from 'race-manager-3d-engine/market';
import { CHASSIS, type Chassis } from '../../assets/cars/cars.ts';
import race from '../../config/street.json' with { type: 'json' };
import { driverOf, DRIVERS, field, numbersOf, SEATS, type Driver, type Seat } from '../../data/drivers.ts';
import { ALL_MAKES, makeOf, MAKES } from '../../data/makes.ts';
import data from '../../data/season.json' with { type: 'json' };
import type { EventSetup, SeriesSwitches, StreetConditions } from '../../shared/street.ts';
import { firstContracts, type Contract } from './careers.ts';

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

/** A driver who changed team in the winter before a season, came in, or lost the seat. */
export interface Transfer {
  driver: string;
  /** They may be gone from the season's drivers. */
  name: string;
  /** Team ids. null: without a seat. */
  from: string | null;
  to: string | null;
  /** `new`: the first season they are around. */
  how: 'moved' | 'new' | 'retired';
}

/** Plain JSON, as the browser keeps it. */
export interface Season {
  format: 3;
  /** 1 is the first. */
  number: number;
  seed: number;
  /** The player's team, or null to watch. */
  team: string | null;
  /** The makes on the grid, two seats each. A make takes over a place with its drivers and their contracts (grid.ts). */
  teams: string[];
  /** The chassis the player picked for their team, or null: the make's own. */
  chassis: Chassis | null;
  /** The rules, the same in every round. */
  series: SeriesSwitches;
  conditions: StreetConditions;
  rounds: RoundResult[];
  /** Everyone who can race this season, with a seat or without. */
  drivers: Driver[];
  /** Who drives, by id: two for each of `teams`. */
  seats: string[];
  /** For everyone with a seat. */
  contracts: Record<string, Contract>;
  /** Once the season is over and the winter has begun: what the player has decided so far, step by step (market.ts). */
  winter: MarketDecision[][] | null;
  /** The moves of the winter before. */
  moves: Transfer[];
  /** The player's team in that winter: its place may have gone to another make since. null: none, or no winter yet. */
  movedFrom: string | null;
  /** Who won the seasons before this one. */
  champions: { season: number; driver: string; name: string; team: string }[];
}

/** Largest seed a season may begin with: a round's has to stay under 2^27, as the engine's are made of sixteen times that. */
export const SEEDS = 2 ** 22;

/** The grid that single races have, too. */
const firstTeams = (): Pick<Season, 'teams' | 'chassis'> => ({ teams: MAKES.map(({ id }) => id), chassis: null });
/** The drivers and seats of data/drivers.json, with contracts that run from this season on. */
function firstField(seed: number, number: number): Pick<Season, 'drivers' | 'seats' | 'contracts' | 'winter' | 'moves'> {
  const seats = SEATS.map(({ driver }) => driver);
  return { drivers: [...DRIVERS], seats, contracts: firstContracts(DRIVERS, seats, seed, number), winter: null, moves: [] };
}

export const newSeason = (seed: number, team: string | null, series: SeriesSwitches, conditions: StreetConditions): Season => ({
  format: 3,
  number: 1,
  seed: seed % SEEDS,
  team,
  ...firstTeams(),
  movedFrom: null,
  series,
  conditions,
  rounds: [],
  ...firstField(seed % SEEDS, 1),
  champions: [],
});

export const isOver = ({ rounds }: Season): boolean => rounds.length >= ROUNDS.length;
/** The round to race next, or null after the last. */
export const nextRound = (season: Season): Round | null => ROUNDS[season.rounds.length] ?? null;

/** The seats as they are this season. */
export const seatsOf = ({ seats, teams }: Season): Seat[] => teams.flatMap((team, t) => numbersOf(team).map((number, i) => ({ team, number, driver: seats[2 * t + i]! })));
export const seatOf = (season: Season, driver: string): Seat => seatsOf(season).find((seat) => seat.driver === driver)!;
export const teamOf = (season: Season, driver: string): string => seatOf(season, driver).team;
/** The body a team races with this season. */
export const chassisOf = (season: Season, team: string): Chassis => (team === season.team && season.chassis) || makeOf(team).chassis;
/** Did a driver come to the player's team in the winter, or leave it? */
export const isOwnMove = ({ team, movedFrom }: Season, { from, to }: Transfer): boolean => (team !== null && to === team) || (movedFrom !== null && from === movedFrom);
export const driverIn = (season: Season, id: string): Driver => season.drivers.find((driver) => driver.id === id)!;

/** The next round as an event: the same season always gives the same one. */
export const eventOf = (season: Season, laps: number = race.race.laps): EventSetup => ({ seed: season.seed * ROUNDS.length + season.rounds.length, laps, entries: field(seatsOf(season), season.drivers), conditions: season.conditions });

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

export const driverTable = (season: Season): Standing[] => table(season, season.seats, (driver) => driver);
export function teamTable(season: Season): Standing[] {
  const teams = new Map(seatsOf(season).map(({ driver, team }) => [driver, team]));
  return table(season, season.teams, (driver) => teams.get(driver)!);
}

/** Has the leader of a table won it, whatever happens in the rounds left? `cars`: how many of its cars score. */
export function decided(season: Season, [first, second]: readonly Standing[], cars: 1 | 2): boolean {
  const most = data.pole + data.fastestLap + data.points.slice(0, cars).reduce((sum, p) => sum + p, 0);
  return isOver(season) || first!.points - second!.points > most * (ROUNDS.length - season.rounds.length);
}

const KEY = 'voltx-season';
export type Store = Pick<Storage, 'getItem' | 'setItem'>;

/** A season saved by an older version goes on as it was. In format 1 drivers could not move yet, so everyone gets a contract. */
function upgraded(old: Season, format: 1 | 2): Season {
  const field = format === 1 && { ...firstField(old.seed, old.number), champions: old.champions.map((c) => ({ ...c, name: driverOf(c.driver).name })) };
  return { ...old, ...firstTeams(), movedFrom: old.moves?.length ? old.team : null, ...field, format: 3 };
}

/** The season the browser keeps, or null: there is none, or it is not one we can read. */
export function load(store: Store): Season | null {
  try {
    const kept = JSON.parse(store.getItem(KEY) ?? 'null') as (Omit<Season, 'format'> & { format: number }) | null;
    if (!kept || !Number.isInteger(kept.number) || !Number.isInteger(kept.seed)) return null;
    const season = kept.format === 1 || kept.format === 2 ? upgraded(kept as unknown as Season, kept.format) : (kept as Season);
    const make = (id: string) => ALL_MAKES.some((m) => m.id === id);
    const object = (value: unknown) => typeof value === 'object' && value !== null;
    const text = (...values: unknown[]) => values.every((value) => typeof value === 'string');
    const drivers = new Set(season.drivers.map(({ id }) => id));
    const racing = (id: string) => season.seats.includes(id);
    const good =
      season.format === 3 &&
      season.teams.length === MAKES.length &&
      new Set(season.teams).size === MAKES.length &&
      season.teams.every(make) &&
      (season.team === null ? season.chassis === null : season.teams.includes(season.team)) &&
      (season.chassis === null || CHASSIS.includes(season.chassis)) &&
      object(season.series) &&
      object(season.conditions) &&
      season.drivers.every((d) => text(d.id, d.name, d.code, d.country) && [d.age, ...Object.keys(DRIVERS[0]!.ratings).map((name) => d.ratings[name as keyof Driver['ratings']])].every(Number.isFinite)) &&
      drivers.size === season.drivers.length &&
      season.seats.length === SEATS.length &&
      new Set(season.seats).size === SEATS.length &&
      season.seats.every((id) => drivers.has(id) && season.contracts[id]!.until >= season.number && Number.isFinite(season.contracts[id]!.salary)) &&
      season.rounds.every((r) => [...r.classified, ...r.out, r.pole].every(racing) && (r.fastest === null || racing(r.fastest))) &&
      (season.winter === null || (isOver(season) && season.winter.every(Array.isArray))) &&
      season.moves.every((m) => text(m.name) && [m.from, m.to].every((id) => id === null || make(id))) &&
      (season.movedFrom === null || make(season.movedFrom)) &&
      season.champions.every((c) => text(c.name) && make(c.team));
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

/** Is this still the season the browser keeps, as far along? Another tab may have gone on with it, changed its grid, or begun a new one. */
export function isCurrent(store: Store, season: Season): boolean {
  const kept = load(store);
  const mark = ({ seed, number, rounds, winter, teams, chassis }: Season) => JSON.stringify([seed, number, rounds.length, winter?.length, teams, chassis]);
  return kept !== null && mark(kept) === mark(season);
}

/**
 * Add a round's result to the season and keep it. A result counts once.
 * @param season as it was before the race
 */
export const record = (store: Store, season: Season, result: RoundResult): boolean => !isOver(season) && isCurrent(store, season) && save(store, { ...season, rounds: [...season.rounds, result] });

/** What a race's address says, so that it races this round and never a later one: an old address, or a reload, finds its round done. */
export const addressOfRound = ({ seed, rounds }: Season): { season: string; of: string; round: string } => ({ season: 'race', of: String(seed), round: String(rounds.length + 1) });
export const isRoundAt = (season: Season, address: URLSearchParams): boolean => !isOver(season) && Object.entries(addressOfRound(season)).every(([name, value]) => address.get(name) === value);

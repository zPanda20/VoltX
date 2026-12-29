/**
 * The off-season: contracts end, and drivers and teams find each other again. The market in race-manager-3d-engine
 * does the dealing. This file turns a finished season into that market and back, and lets the player decide for the own
 * team. No page here, so the tests can read it.
 *
 * Only the player's decisions are saved: everything else follows from the season, so a winter is worked out again
 * whenever a page needs it.
 */
import { DEFAULT_MARKET, offerScore, startOffSeason, stepOffSeason, type MarketConfig, type MarketDecision, type MarketDriver, type MarketState, type MarketTeam, type Offer } from 'race-manager-3d-engine/market';
import { SEATS, type Driver } from '../../data/drivers.ts';
import data from '../../data/market.json' with { type: 'json' };
import { MAKES } from '../../data/makes.ts';
import { chance, newYear, strength, usualSalary, type NewYear } from './careers.ts';
import { driverTable, isCurrent, isOver, save, SEEDS, teamOf, teamTable, type Season, type Store, type Transfer } from './season.ts';

/** Every team is its make's own, all cars are equal, and nothing is spent on cars: only drivers cost money. */
const CONFIG: MarketConfig = {
  ...DEFAULT_MARKET,
  effects: { pace: false, reliability: false, fuel: false },
  salary: data.salary,
  prize: data.budget,
  maxSeasons: data.maxSeasons,
  bidRounds: data.bidRounds,
  restless: data.restless,
};
export const MOST_SEASONS = CONFIG.maxSeasons;
export const BID_ROUNDS = CONFIG.bidRounds;
/** The market wants an oil partner for every team. Until VoltX has them, these pay nothing and never leave. */
const NO_OIL = ['none', 'no-one'];
const NEVER_ENDS = 1e6;

/** What a driver is like to deal with. It stays the same for good, so it is not saved. */
function character(id: string): Pick<MarketDriver, 'loyalty' | 'ambition' | 'brandTies'> {
  const percent = (what: string) => Math.floor(chance(0, `${what}/${id}`) * 101);
  const make = MAKES[Math.floor(chance(0, `make/${id}`) * MAKES.length)]!.id;
  return { loyalty: percent('loyalty'), ambition: percent('ambition'), brandTies: chance(0, `ties/${id}`) < 0.3 ? { [make]: 50 + percent('tie') / 2 } : {} };
}
/** The team a driver would love to race for, if any. */
export const favourite = (driver: string): string | null => Object.keys(character(driver).brandTies)[0] ?? null;

/** What came of an offer of the player's. `to`: the team the driver has signed for, or null while still free. */
export interface Answer {
  offer: Offer;
  to: string | null;
}

export interface Winter extends NewYear {
  season: Season;
  state: MarketState;
  /** The player's decisions so far. */
  steps: MarketDecision[][];
  /** From the worst of all drivers (0) to the best (1), as the market sees them. */
  places: Map<string, number>;
  /** What became of the player's latest offers. */
  answers: Answer[];
}

/** How the teams rate a driver: speed first, and how last season went. */
function market(season: Season, drivers: readonly Driver[]): MarketState {
  const table = driverTable(season).map(({ id }) => id);
  const form = (id: string) => (table.includes(id) ? data.form * (1 - (2 * table.indexOf(id)) / (table.length - 1)) : 0);
  const boss = (team: string) => Math.floor(chance(0, `boss/${team}`) * 101);
  const standings = teamTable(season).map(({ id }) => id);
  /** What contracts leave a team that had a good year and then a bad one: enough for somebody, always. */
  const extra = (team: string) => {
    const { first, last } = CONFIG.prize;
    const budget = 2 * (first + ((last - first) * standings.indexOf(team)) / (standings.length - 1));
    const promised = season.seats.filter((id) => teamOf(season, id) === team && season.contracts[id]!.until > season.number).reduce((sum, id) => sum + season.contracts[id]!.salary, 0);
    return Math.max(0, promised + data.atLeast - budget);
  };
  const teams = MAKES.map(
    ({ id }): MarketTeam => ({
      id,
      kind: 'factory',
      manufacturer: id,
      manufacturerUntil: NEVER_ENDS,
      setupKnowledge: 1,
      brandHistory: {},
      oil: { partner: NO_OIL[0]!, until: NEVER_ENDS },
      tyre: 'control',
      // Nothing is left over from the year before: a team's money for drivers comes from its place in the championship.
      // The hair makes up for left(), which stays below what the market counts.
      money: extra(id) + 0.015,
      region: (data.homes as Record<string, string>)[id]!,
      boss: { patience: 50, loyalty: boss(id) },
      seats: SEATS.flatMap((seat, i) => (seat.team === id ? [{ id: seatId(i), driver: season.seats[i]! }] : [])),
    }),
  );
  return {
    version: 1,
    seed: season.seed,
    season: season.number,
    // The market makes everyone a year older, which the winter has done already.
    drivers: drivers.map((d) => ({ id: d.id, overall: strength(d) + form(d.id), age: d.age - 1, region: d.country, backing: 0, ...character(d.id) })),
    teams,
    manufacturers: MAKES.map(({ id }) => ({ id, carLevel: 50, price: 0, support: 50, customerSlots: 0 })),
    oilPartners: NO_OIL.map((id) => ({ id, type: 'budget', cash: 0 })),
    contracts: season.seats.map((driver) => {
      const team = teamOf(season, driver);
      const { until, salary } = season.contracts[driver]!;
      return { driver, holder: { type: 'manufacturer', id: team }, placedAt: team, from: season.number, until, salary, buyout: 0, status: 'equal' };
    }),
    standings: [standings],
    inSeason: null,
    offSeason: null,
    moves: [],
  };
}
const seatId = (place: number): string => `${SEATS[place]!.team}/${(place % 2) + 1}`;

const ownTeam = ({ season, state }: Winter): MarketTeam => state.teams.find(({ id }) => id === season.team)!;
export const openSeats = (winter: Winter): string[] => ownTeam(winter).seats.filter((seat) => seat.driver === null).map(({ id }) => id);
const signed = ({ state }: Winter): Set<string> => new Set(state.contracts.map(({ driver }) => driver));

/** The player's drivers whose contracts have ended, and who have not signed anywhere. */
export function ending(winter: Winter): { seat: string; driver: string }[] {
  const [open, taken] = [openSeats(winter), signed(winter)];
  return Object.entries(winter.state.offSeason?.from ?? {})
    .filter(([driver, seat]) => open.includes(seat) && !taken.has(driver) && winter.drivers.some(({ id }) => id === driver))
    .map(([driver, seat]) => ({ driver, seat }))
    .sort((a, b) => (a.seat < b.seat ? -1 : 1));
}

/** Everyone without a contract, the best first. */
export function freeAgents(winter: Winter): Driver[] {
  const taken = signed(winter);
  return winter.drivers.filter(({ id }) => !taken.has(id)).sort((a, b) => winter.places.get(b.id)! - winter.places.get(a.id)!);
}

/** What the player has to decide now. `retain`: about the team's own drivers. `bid`: about free agents. null: nothing. */
export function question(winter: Winter): 'retain' | 'bid' | null {
  const { season, state } = winter;
  if (season.team === null) return null;
  if (state.offSeason?.phase === 'retain') return ending(winter).length ? 'retain' : null;
  return state.offSeason?.phase === 'bid' && openSeats(winter).length ? 'bid' : null;
}

function step(winter: Winter, decisions: MarketDecision[]): void {
  const { state, season } = winter;
  const { phase, offers } = state.offSeason!;
  const { state: next, rejected } = stepOffSeason(state, decisions, CONFIG);
  if (rejected.length) throw new Error(`The market refused ${JSON.stringify(rejected)}`);
  winter.state = next;
  if (season.team === null || !phase.endsWith('answers')) return;
  const teams = new Map(next.contracts.map((c) => [c.driver, c.placedAt!]));
  const own = offers.filter(({ seat }) => seat.startsWith(`${season.team}/`));
  if (own.length) winter.answers = own.map((offer) => ({ offer, to: teams.get(offer.driver) ?? null }));
}
/** On to the next thing the player has to decide, or to the end. */
function goOn(winter: Winter): void {
  while (winter.state.offSeason && question(winter) === null) step(winter, []);
}
function decide(winter: Winter, decisions: MarketDecision[]): void {
  if (question(winter) === null) throw new Error('There is nothing to decide');
  winter.answers = [];
  winter.steps.push(decisions);
  step(winter, decisions);
  goOn(winter);
}

/** The winter after a season that is over, as far as the player has got. */
export function winterOf(season: Season): Winter {
  const year = newYear(season.drivers, season.seats, season.champions.map(({ driver }) => driver), season.seed, season.number);
  const begin = (): Winter => {
    const state = market(season, year.drivers);
    const order = [...state.drivers].sort((a, b) => a.overall - b.overall || (a.id < b.id ? 1 : -1));
    const winter: Winter = { ...year, season, state: startOffSeason(state, CONFIG), steps: [], places: new Map(order.map(({ id }, i) => [id, i / (order.length - 1)])), answers: [] };
    goOn(winter);
    return winter;
  };
  const winter = begin();
  try {
    for (const decisions of season.winter ?? []) decide(winter, decisions);
    return winter;
  } catch {
    // A newer version of the game may deal differently. The winter then starts again.
    return begin();
  }
}

/** What a driver usually earns. */
export const usual = (winter: Winter, driver: string): number => usualSalary(winter.places.get(driver)!);

/** What the player's team can still promise for next season, with these offers out. Only while there is something to decide. */
export function left(winter: Winter, offers: readonly { salary: number }[] = []): number {
  const { money, seats } = ownTeam(winter);
  const salaries = winter.state.contracts.filter((c) => seats.some((seat) => seat.driver === c.driver));
  // Half a cent less than there is: sums of tenths are never exact, and the market refuses an offer that is over by nothing.
  return Math.floor(10 * (money - 0.005 - [...salaries, ...offers].reduce((sum, { salary }) => sum + salary, 0))) / 10;
}

/**
 * How a driver feels about an offer from the player: above 0 it is a yes, if nobody offers something better. The least
 * they ask for is worked out as in the engine's market (value.ts and offSeason.ts there), and a test compares the two.
 */
export function interest(winter: Winter, id: string, salary: number): number {
  const { state } = winter;
  const place = winter.places.get(id)!;
  const teams = state.standings[0]!;
  const view = { config: CONFIG, place: () => place, appeal: () => 1 - teams.indexOf(winter.season.team!) / (teams.length - 1) } as unknown as Parameters<typeof offerScore>[0];
  const { phase, bidRound, from } = state.offSeason!;
  const least = 0.24 + 0.24 * place + (phase === 'retain' ? CONFIG.restless : -0.03 * (bidRound - 1) - 0.02);
  return offerScore(view, state.drivers.find((d) => d.id === id)!, ownTeam(winter), { salary, status: 'equal' }, from[id]?.split('/')[0] ?? null) - least;
}
/** An offer's answer is certain only when the interest is this far from 0: drivers have small likes and dislikes of their own. */
export const UNSURE = 0.021;

export interface Terms {
  salary: number;
  seasons: number;
}
/** Offers to these drivers as the market wants them. The player's other open seats get none. */
export function decisionsFor(winter: Winter, offers: ReadonlyMap<string, Terms>): MarketDecision[] {
  const own = question(winter) === 'retain' ? ending(winter) : [];
  const free = own.length ? own.map(({ seat }) => seat) : openSeats(winter);
  const made = [...offers].map(([driver, terms]): MarketDecision => {
    const seat = own.find((x) => x.driver === driver)?.seat ?? free[0]!;
    free.splice(free.indexOf(seat), 1);
    return { type: 'offer', seat, driver, ...terms, status: 'equal' };
  });
  return [...made, ...free.map((seat): MarketDecision => ({ type: 'no-offer', seat }))];
}

/** The season after this winter. What is still open is decided without the player. */
export function seasonAfter({ ...winter }: Winter): Season {
  while (winter.state.offSeason) step(winter, []);
  const { season, state, drivers, retired, arrived } = winter;
  const seats = SEATS.map(({ team }, i) => state.teams.find(({ id }) => id === team)!.seats[i % 2]!.driver!);
  const nameOf = (id: string) => [...drivers, ...retired].find((d) => d.id === id)!.name;
  const moves = state.moves.map(({ driver, from, to, reason }): Transfer => {
    const how = reason === 'retired' ? 'retired' : arrived.includes(driver) ? 'new' : 'moved';
    return { driver, name: nameOf(driver), from, to, how };
  });
  const [driver, team] = [driverTable(season)[0]!.id, teamTable(season)[0]!.id];
  return {
    ...season,
    number: season.number + 1,
    seed: (season.seed + 1) % SEEDS,
    rounds: [],
    drivers,
    seats,
    contracts: Object.fromEntries(state.contracts.map(({ driver, until, salary }) => [driver, { until, salary }])),
    winter: null,
    moves,
    champions: [...season.champions, { season: season.number, driver, name: nameOf(driver), team }],
  };
}

/** `gone`: the season kept is no longer this one, as another tab went on. `full`: the browser would not save. `refused`: the market won't have it. */
export type Kept = 'saved' | 'gone' | 'full' | 'refused';
const keep = (store: Store, season: Season, next: Season): Kept => (!isOver(season) || !isCurrent(store, season) ? 'gone' : save(store, next) ? 'saved' : 'full');
/** Into the winter. Without a team of one's own there is nothing to decide, and the next season begins. */
export const startWinter = (store: Store, season: Season): Kept => (season.winter ? 'gone' : keep(store, season, season.team === null ? seasonAfter(winterOf(season)) : { ...season, winter: [] }));
/** The player's next decisions. A refused one is not saved, or the winter would start again. */
export function keepDecisions(store: Store, winter: Winter, decisions: MarketDecision[]): Kept {
  const next = { ...winter.season, winter: [...winter.steps, decisions] };
  return winterOf(next).steps.length === next.winter.length ? keep(store, winter.season, next) : 'refused';
}
export const startNext = (store: Store, winter: Winter): Kept => keep(store, winter.season, seasonAfter(winter));

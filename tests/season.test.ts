import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRace, createRaceContext, initPhysics, raceChecksum, raceResults, step, Track, type CarResult, type RaceSetup } from 'race-manager-3d-engine';
import { DRIVERS, field, SEATS } from '../data/drivers.ts';
import { MAKES } from '../data/makes.ts';
import { LIVERIES } from '../liveries/liveries.ts';
import { street } from '../rules/street/index.ts';
import { TRACKS } from '../shared/tracks.ts';
import { addressOfRound, decided, driverTable, eventOf, isOver, isRoundAt, load, newSeason, nextRound, pointsOf, record, resultOf, ROUNDS, save, SEEDS, teamTable, type RoundResult, type Season } from '../src/season/season.ts';
import { standInSetup, standInTrack } from '../src/viewer/standIn.ts';

const ids = SEATS.map(({ driver }) => driver);
/** Everyone home in the order of the seats, moved on by `by`. */
const round = (by = 0, more: Partial<RoundResult> = {}): RoundResult => {
  const classified = [...ids.slice(by), ...ids.slice(0, by)];
  return { classified, out: [], pole: classified[0]!, fastest: classified[0]!, ...more };
};
const season = (...rounds: RoundResult[]): Season => ({ ...newSeason(5, 'aurelle', {}, {}), rounds });
const memory = () => {
  const kept = new Map<string, string>();
  return { getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => void kept.set(key, value) };
};

test('24 drivers, one for each seat, two seats a team, and no number, code or name twice', () => {
  assert.deepEqual(SEATS.map((seat) => seat.team), MAKES.flatMap(({ id }) => [id, id]));
  assert.ok(ids.every((id) => DRIVERS.some((d) => d.id === id)));
  for (const list of [ids, SEATS.map((s) => s.number), DRIVERS.map((d) => d.id), DRIVERS.map((d) => d.code), DRIVERS.map((d) => d.name)]) assert.equal(new Set<unknown>(list).size, list.length);
  assert.equal(ids.length, 24);
  assert.equal(DRIVERS.length, 34, 'ten wait for a seat');
  for (const { code, country } of DRIVERS) assert.match(code + country, /^[A-Z]{6}$/);
  for (const { team, number, seat } of LIVERIES) assert.equal(SEATS.filter((s) => s.team === team)[seat - 1]!.number, number, `${team} ${seat}`);
});

test('the field is as strong as the one the race rules were tuned with', () => {
  const bag = (name: string, drivers: { ratings?: object }[]) => drivers.map((d) => (d.ratings as Record<string, number>)[name]!).sort((a, b) => a - b);
  const tuned = standInSetup(1, 1).entries.map((e) => e.driver);
  for (const name of Object.keys(DRIVERS[0]!.ratings)) assert.deepEqual(bag(name, field().map((e) => e.driver)), bag(name, tuned), name);
});

test('twelve rounds on six circuits, each a double-header on tracks that exist', () => {
  assert.equal(ROUNDS.length, 12);
  assert.equal(new Set(ROUNDS.map((r) => r.circuit)).size, 6);
  ROUNDS.forEach((r, i) => {
    assert.ok(Object.hasOwn(TRACKS, r.track), r.track);
    assert.equal(r.race, (i % 2) + 1);
    assert.equal(r.circuit, ROUNDS[i - (i % 2)]!.circuit);
  });
});

test('points: 25 to 1 for the first ten, 3 for pole, 1 for the fastest lap in the points', () => {
  const all = pointsOf(round(0, { pole: ids[20]!, fastest: ids[2]! }));
  assert.deepEqual(ids.slice(0, 11).map((id) => all.get(id) ?? 0), [25, 18, 16, 12, 10, 8, 6, 4, 2, 1, 0]);
  assert.equal(all.get(ids[20]!), 3, 'pole counts wherever the race ends');
  assert.equal(pointsOf(round(0, { fastest: ids[10]! })).get(ids[10]!), undefined, 'the fastest lap counts only in the top ten');
  assert.equal(pointsOf(round()).get(ids[0]!), 29);
  const [winner, ...rest] = ids;
  assert.equal(pointsOf({ classified: rest, out: [winner!], pole: rest[0]!, fastest: winner! }).get(winner!), undefined, 'nothing for a car that is out');
});

test('a race becomes a result: who finished, who is out, pole and the fastest lap', () => {
  const line = (car: number, status: 'finished' | 'dnf', bestLap: number | null) => ({ car, status, bestLap }) as CarResult;
  const drivers = ids.slice(0, 4);
  const result = resultOf(drivers, [line(2, 'finished', 80), line(0, 'finished', 79), line(3, 'finished', 79), line(1, 'dnf', null)]);
  assert.deepEqual(result, { classified: [drivers[2], drivers[0], drivers[3]], out: [drivers[1]], pole: drivers[0], fastest: drivers[0] });
  assert.equal(resultOf(drivers, [line(0, 'dnf', null)]).fastest, null);
});

test('the tables add up, and equal points go to who has the better places', () => {
  const table = driverTable(season(round(), round(2)));
  assert.equal(table.reduce((sum, line) => sum + line.points, 0), 2 * (101 + 3 + 1));
  assert.deepEqual(table.slice(0, 2).map(({ id, points }) => [id, points]), [[ids[2], 15 + 29], [ids[3], 12 + 18]]);
  const teams = teamTable(season(round(), round(2)));
  assert.equal(teams.length, 12);
  assert.deepEqual([teams[0]!.id, teams[0]!.points], [MAKES[1]!.id, 27 + 47]);
  const order = (first: string, ...others: string[]) => [first, ...others, ...ids.filter((id) => id !== first && !others.includes(id))];
  const [a, b, c] = ids as [string, string, string];
  const equal = season({ classified: order(a, b, c), out: [], pole: a, fastest: a }, { classified: order(c, a, b), out: [], pole: c, fastest: c });
  const [first, second] = driverTable(equal);
  assert.deepEqual([first!.points, first!.id, second!.id], [47, a, c]);
  assert.deepEqual(driverTable({ ...equal, rounds: [...equal.rounds].reverse() }).map((l) => l.id), driverTable(equal).map((l) => l.id));
});

test('equal on points, the one with more wins is ahead', () => {
  // The second seat: one win (25) and nothing. The first: a third (15) and a fifth (10).
  const others = ids.slice(2);
  const [x, y] = ids as [string, string];
  const tied = season(
    { classified: [y, others[0]!, x, ...others.slice(1)], out: [], pole: others[0]!, fastest: null },
    { classified: [...others.slice(0, 4), x, ...others.slice(4)], out: [y], pole: others[0]!, fastest: null },
  );
  const table = driverTable(tied);
  assert.deepEqual([x, y].map((id) => table.find((l) => l.id === id)!.points), [25, 25]);
  assert.ok(table.findIndex((l) => l.id === y) < table.findIndex((l) => l.id === x));
});

test('a title is decided only when nobody can catch the leader any more', () => {
  const won = (n: number) => season(...Array.from({ length: n }, () => round()));
  // 11 points a round over the second, who can take back 29 in each one left.
  const at = Array.from({ length: 12 }, (_, i) => decided(won(i + 1), driverTable(won(i + 1)), 1)).indexOf(true) + 1;
  assert.equal(at, 9);
  assert.ok(11 * 9 > 29 * 3 && !(11 * 8 > 29 * 4));
  assert.ok(isOver(won(12)));
  assert.equal(nextRound(won(12)), null);
});

test('the same season gives the same events, and each round one of its own', () => {
  const seeds = [season(), season(round()), { ...season(), seed: 6 }].map((s) => eventOf(s).seed);
  assert.deepEqual(seeds, [60, 61, 72]);
  const last = eventOf({ ...newSeason(SEEDS - 1, null, {}, {}), rounds: Array.from({ length: 11 }, () => round()) }).seed;
  assert.ok(last * 16 + 15 < 2 ** 31);
  const entries = eventOf(season()).entries;
  entries[0]!.calls = { plan: 'late' };
  assert.deepEqual(eventOf(season()).entries[0]!.calls, {}, "one event's plan stays out of the next");
});

test('the browser keeps the season, and a result counts once', () => {
  const store = memory();
  assert.equal(load(store), null);
  const begun = season();
  assert.ok(save(store, begun));
  assert.deepEqual(load(store), begun);
  assert.ok(record(store, begun, round()));
  assert.equal(record(store, begun, round(2)), false, 'the same round from another tab');
  assert.deepEqual(load(store)!.rounds, [round()]);
  store.setItem('voltx-season', '{"format":3}');
  assert.equal(load(store), null);
  store.setItem('voltx-season', 'nonsense');
  assert.equal(load(store), null);
  const { series: _, ...without } = begun;
  for (const broken of [without, { ...begun, conditions: null }, { ...begun, champions: undefined }, { ...begun, seats: ids.slice(1) }, { ...begun, seats: [...ids.slice(1), ids[1]] }, { ...begun, contracts: {} }, { ...begun, winter: [] }, { ...begun, drivers: DRIVERS.slice(1) }, { ...begun, rounds: [round(0, { fastest: 'nobody' })] }]) {
    store.setItem('voltx-season', JSON.stringify(broken));
    assert.equal(load(store), null);
  }
  const full = { getItem: () => null, setItem: () => { throw new Error('full'); } };
  assert.equal(save(full, begun), false);
});

test('a season saved before drivers could move goes on, with contracts for everyone', () => {
  const store = memory();
  const old = { format: 1, number: 3, seed: 5, team: 'aurelle', series: {}, conditions: {}, rounds: [round(), round(2)], champions: [{ season: 1, driver: ids[0], team: 'aurelle' }] };
  store.setItem('voltx-season', JSON.stringify(old));
  const kept = load(store)!;
  assert.deepEqual([kept.format, kept.number, kept.rounds, kept.seats, kept.champions[0]!.name], [2, 3, old.rounds, ids, DRIVERS[0]!.name]);
  assert.ok(ids.every((id) => kept.contracts[id]!.until >= 3));
  assert.ok(record(store, kept, round()));
  assert.equal(load(store)!.rounds.length, 3);
  store.setItem('voltx-season', JSON.stringify({ ...old, champions: [{ season: 1, driver: 'nobody', team: 'aurelle' }] }));
  assert.equal(load(store), null);
});

test("a race's address is good for its own round only", () => {
  const begun = season();
  const address = new URLSearchParams(addressOfRound(begun));
  assert.ok(isRoundAt(begun, address));
  assert.equal(isRoundAt(season(round()), address), false, 'the round is done');
  assert.equal(isRoundAt({ ...begun, seed: 6 }, address), false, 'another season');
  assert.equal(isRoundAt(begun, new URLSearchParams('season=race')), false);
  const over = season(...Array.from({ length: 12 }, () => round()));
  assert.equal(isRoundAt(over, new URLSearchParams(addressOfRound(over))), false);
});

test('a race does not care what its drivers are called', async () => {
  await initPhysics();
  const ctx = createRaceContext(new Track(standInTrack), street);
  const run = (setup: RaceSetup) => {
    const race = createRace(ctx, setup, { frames: 'none' });
    while (!race.finished) step(race);
    return { sum: raceChecksum(race), results: raceResults(race) };
  };
  const setup = standInSetup(3, 2);
  const named = { ...setup, entries: setup.entries.map((entry, i) => ({ ...entry, driver: { ...entry.driver, id: ids[i]!, name: DRIVERS[i]!.name, code: DRIVERS[i]!.code } })) };
  assert.deepEqual(run(named).results, run(setup).results);
  const { classified, out } = resultOf(ids, run(named).results);
  assert.equal(classified.length + out.length, 24);
});

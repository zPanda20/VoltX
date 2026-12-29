import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ALL_MAKES, GARAGE_ONLY, makeOf, MAKES } from '../data/makes.ts';
import { madeUp } from '../scripts/market.ts';
import { standsOf } from '../src/garage/stands.ts';
import { chance } from '../src/season/careers.ts';
import { canChange, keepGrid, pickChassis, takePlace, waiting } from '../src/season/grid.ts';
import { question, seasonAfter, startNext, startWinter, winterOf } from '../src/season/market.ts';
import { chassisOf, eventOf, isOwnMove, load, newSeason, record, save, seatsOf, teamOf, teamTable, type Season } from '../src/season/season.ts';

const memory = () => {
  const kept = new Map<string, string>();
  return { getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => void kept.set(key, value) };
};
const begin = (team: string | null = 'aurelle') => newSeason(5, team, {}, {});

test('a make from the garage takes over a place with its drivers and contracts, and can give it back', () => {
  const before = begin();
  const after = takePlace(before, 'cobre', 'solitude');
  assert.equal(teamOf(after, before.seats[22]!), 'solitude');
  assert.deepEqual([after.seats, after.contracts, after.team], [before.seats, before.contracts, 'aurelle']);
  assert.deepEqual(seatsOf(after).slice(22).map((s) => s.number), GARAGE_ONLY[0]!.numbers);
  assert.deepEqual(eventOf(after).entries.slice(22).map((e) => [e.driver.team, e.driver.number]), [['solitude', 5], ['solitude', 15]]);
  assert.deepEqual(waiting(after).map(({ id }) => id).sort(), ['cobre', ...GARAGE_ONLY.slice(1).map(({ id }) => id)].sort());
  assert.deepEqual(takePlace(after, 'solitude', 'cobre'), before);
});

test("the player can go on with a new maker, and picks the chassis of their own team only", () => {
  const before = pickChassis(begin(), 'delta');
  assert.deepEqual([chassisOf(before, 'aurelle'), chassisOf(before, 'orsay')], ['delta', 'arrow']);
  assert.equal(pickChassis(before, 'arrow').chassis, null, "the make's own");
  const after = takePlace(before, 'aurelle', 'hayabane');
  assert.deepEqual([after.team, chassisOf(after, 'hayabane')], ['hayabane', 'bruiser']);
  assert.equal(chassisOf(takePlace(before, 'cobre', 'hayabane'), 'aurelle'), 'delta');
});

test('the browser keeps the grid, and seasons from before it could change go on', () => {
  const store = memory();
  const before = begin();
  save(store, before);
  const changed = pickChassis(takePlace(takePlace(before, 'aurelle', 'neckar'), 'cobre', 'aurelle'), 'bruiser');
  assert.equal(keepGrid(store, before, changed), 'saved');
  assert.deepEqual(load(store), changed);
  assert.equal(keepGrid(store, before, before), 'gone', 'a page from before the change');
  assert.equal(record(store, before, madeUp(before)[0]!), false, 'a race with the old grid');
  assert.ok(record(store, changed, madeUp(changed)[0]!));
  const racing = load(store)!;
  assert.equal(canChange(racing), false);
  assert.equal(keepGrid(store, racing, before), 'gone', 'not during a season');
  assert.equal(keepGrid({ ...memory(), getItem: () => JSON.stringify(before), setItem: () => { throw new Error('full'); } }, before, changed), 'full');

  const { teams: _, chassis: __, movedFrom: ___, ...rest } = { ...before, rounds: madeUp(before).slice(0, 3) };
  store.setItem('voltx-season', JSON.stringify({ ...rest, format: 2 }));
  assert.deepEqual(load(store), { ...before, rounds: rest.rounds });
  const moves = [{ driver: 'someone', name: 'Someone', from: 'aurelle', to: null, how: 'moved' }];
  store.setItem('voltx-season', JSON.stringify({ ...rest, moves, format: 2 }));
  assert.equal(load(store)!.movedFrom, 'aurelle', 'the moves of an older save still know the team');
  for (const broken of [{ teams: before.teams.slice(1) }, { teams: [...before.teams.slice(1), 'orsay'] }, { teams: [...before.teams.slice(0, 11), 'nobody'] }, { team: 'solitude' }, { chassis: 'brick' }, { team: null, chassis: 'delta' }, { movedFrom: 'nobody' }]) {
    store.setItem('voltx-season', JSON.stringify({ ...before, ...broken }));
    assert.equal(load(store), null, JSON.stringify(broken));
  }
});

test('ten seasons with a new maker or two each time: the market, tables and champions hold', () => {
  for (const seed of [1, 40]) {
    const store = memory();
    let season: Season = newSeason(seed, 'vayu', {}, {});
    save(store, season);
    const seen = new Set<string>();
    for (let year = 0; year < 10; year++) {
      const pick = (what: string, from: readonly string[]) => from[Math.floor(chance(seed, `${what}/${year}`) * from.length)]!;
      let changed = season;
      for (const n of [1, 2]) changed = takePlace(changed, pick(`out${n}`, changed.teams), pick(`in${n}`, waiting(changed).map(({ id }) => id)));
      assert.equal(keepGrid(store, season, changed), 'saved');
      const over = { ...load(store)!, rounds: madeUp(changed) };
      save(store, over);
      over.teams.forEach((id) => seen.add(id));
      assert.deepEqual(teamTable(over).map(({ id }) => id).sort(), [...over.teams].sort());
      assert.equal(startWinter(store, over), 'saved');
      const winter = winterOf(load(store)!);
      const next = seasonAfter(winter);
      assert.deepEqual([next.teams, next.team], [over.teams, over.team]);
      for (const id of over.seats) if (over.contracts[id]!.until > over.number && next.drivers.some((d) => d.id === id)) assert.equal(teamOf(next, id), teamOf(over, id));
      assert.equal(startNext(store, winter), 'saved');
      season = load(store)!;
      assert.deepEqual(season, next);
      assert.equal(new Set(season.seats).size, 24);
    }
    assert.ok(seen.size > MAKES.length + 3);
  }
});

test("who left the player's team in the winter still counts as theirs under a new maker", () => {
  const next = [1, 2, 3, 4, 5, 6, 7, 8].map((seed) => seasonAfter(winterOf({ ...newSeason(seed, 'vayu', {}, {}), rounds: madeUp(newSeason(seed, 'vayu', {}, {})) }))).find((s) => s.moves.some((m) => m.from === 'vayu') && s.moves.some((m) => m.to === 'vayu'))!;
  const own = (season: Season) => season.moves.filter((m) => isOwnMove(season, m)).map((m) => m.driver);
  const swapped = takePlace(next, 'vayu', 'solitude');
  assert.ok(own(next).length >= 2);
  assert.deepEqual(own(swapped), own(next));
  assert.deepEqual(swapped.moves.map((m) => m.from), next.moves.map((m) => m.from));
  // The old maker comes back in another team's place: who went there is not the player's.
  const other = next.moves.find((m) => m.to !== null && m.to !== 'vayu' && m.from !== 'vayu')!.to!;
  assert.deepEqual(own(takePlace(swapped, other, 'vayu')), own(next));
  const store = memory();
  save(store, swapped);
  assert.deepEqual(load(store), swapped);
  assert.deepEqual(next.moves.filter((m) => isOwnMove({ ...next, team: null, movedFrom: null }, m)), [], 'a spectator has none');
});

test('the winter asks the player about the drivers of the new maker', () => {
  const over = (season: Season): Season => ({ ...season, rounds: madeUp(season), winter: [] });
  // The deals only see a make's home and boss.
  const winter = winterOf(over(takePlace(begin(), 'aurelle', 'solitude')));
  assert.equal(question(winter), question(winterOf(over(begin()))));
  assert.equal(seasonAfter(winter).team, 'solitude');
});

test("the garage shows a season's grid and the player's chassis", () => {
  const season = pickChassis(takePlace(begin('ashcombe'), 'cobre', 'solitude'), 'delta');
  const stands = standsOf(season);
  assert.equal(stands.length, ALL_MAKES.length);
  assert.deepEqual(stands.filter((s) => s.races).map((s) => s.make.id), season.teams);
  for (const { make, chassis } of stands) assert.equal(chassis, make.id === 'ashcombe' ? 'delta' : makeOf(make.id).chassis);
});

import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { MarketDecision } from 'race-manager-3d-engine/market';
import market from '../data/market.json' with { type: 'json' };
import { field, SEATS } from '../data/drivers.ts';
import { ALL_MAKES, MAKES } from '../data/makes.ts';
import { later, madeUp } from '../scripts/market.ts';
import { chance } from '../src/season/careers.ts';
import { decisionsFor, ending, freeAgents, interest, keepDecisions, left, openSeats, question, seasonAfter, startNext, startWinter, UNSURE, usual, winterOf, type Terms } from '../src/season/market.ts';
import { driverIn, driverTable, eventOf, load, newSeason, record, save, seatOf, seatsOf, teamOf, teamTable, type Season } from '../src/season/season.ts';

const memory = () => {
  const kept = new Map<string, string>();
  return { getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => void kept.set(key, value) };
};
const over = (seed: number, team: string | null): Season => {
  const season = newSeason(seed, team, {}, {});
  return { ...season, rounds: madeUp(season) };
};

/** Everything that has to be true of a season, whatever happened in the winter before. */
function sound(season: Season): void {
  const ids = season.drivers.map((d) => d.id);
  assert.equal(new Set(ids).size, 34);
  assert.equal(new Set(season.drivers.map((d) => d.code)).size, 34);
  assert.equal(new Set(season.seats).size, 24);
  assert.deepEqual(Object.keys(season.contracts).sort(), [...season.seats].sort());
  for (const id of season.seats) {
    assert.ok(ids.includes(id));
    const { until, salary } = season.contracts[id]!;
    assert.ok(until >= season.number && until < season.number + 2 && salary >= 0);
  }
  for (const { code, country, age, ratings } of season.drivers) {
    assert.match(code + country, /^[A-Z]{6}$/);
    assert.ok(age >= 19 && age < 39 && ratings.pace >= 77 && ratings.pace <= 86);
  }
}

test('every team has a home, and at the start one contract that ends and one that runs on', () => {
  assert.deepEqual(Object.keys(market.homes).sort(), ALL_MAKES.map(({ id }) => id).sort());
  const season = newSeason(5, null, {}, {});
  sound(season);
  for (const { id } of MAKES) assert.deepEqual(seatsOf(season).filter((s) => s.team === id).map((s) => season.contracts[s.driver]!.until).sort(), [1, 2]);
});

test('fifteen winters in a row: every seat has a driver, and the browser can keep each season', () => {
  const store = memory();
  for (const seed of [1, 77, 4000]) {
    let season = newSeason(seed, null, {}, {});
    for (let year = 0; year < 15; year++) {
      const before = { ...season, rounds: madeUp(season) };
      season = seasonAfter(winterOf(before));
      sound(season);
      for (const id of before.seats) if (before.contracts[id]!.until > before.number && season.drivers.some((d) => d.id === id)) assert.equal(teamOf(season, id), teamOf(before, id), 'a contract that runs on holds');
      // The transfers are exactly what changed.
      const at = (s: Season, id: string) => (s.seats.includes(id) ? teamOf(s, id) : null);
      const changed = [...new Set([...before.seats, ...season.seats])].filter((id) => at(before, id) !== at(season, id)).sort();
      assert.deepEqual(season.moves.map((m) => m.driver).sort(), changed);
      for (const m of season.moves) assert.deepEqual([m.from, m.to, m.how === 'retired'], [at(before, m.driver), at(season, m.driver), !season.drivers.some((d) => d.id === m.driver)]);
      assert.ok(save(store, season));
      assert.deepEqual(load(store), season);
    }
    assert.equal(season.champions.length, 15);
  }
});

test('the next season keeps the team and rules, remembers its champions and races with its own drivers', () => {
  const before = over(5, 'aurelle');
  const next = seasonAfter(winterOf({ ...before, winter: [] }));
  assert.deepEqual([next.number, next.rounds.length, next.team, next.winter], [2, 0, 'aurelle', null]);
  const best = driverTable(before)[0]!.id;
  assert.deepEqual(next.champions, [{ season: 1, driver: best, name: driverIn(before, best).name, team: teamTable(before)[0]!.id }]);
  const event = eventOf(next);
  assert.notEqual(event.seed, eventOf({ ...before, rounds: [] }).seed);
  assert.deepEqual(event.entries.map(({ driver }) => [driver.id, driver.team, driver.number]), next.seats.map((id, i) => [id, SEATS[i]!.team, SEATS[i]!.number]));
  assert.ok(next.seats.some((id, i) => id !== SEATS[i]!.driver), 'somebody has moved');
  assert.deepEqual(event.entries.map(({ driver }) => driver.ratings), next.seats.map((id) => driverIn(next, id).ratings));
  assert.deepEqual(eventOf(newSeason(5, null, {}, {})).entries, field(), 'the first season is the one in the file');
});

test('a driver says what the screen said they would, and nobody promises more than they have', () => {
  const asked = { retain: { yes: 0, no: 0 }, bid: { yes: 0, no: 0 } };
  for (let i = 0; i < 60; i++) {
    const team = MAKES[i % 12]!.id;
    let season: Season = { ...over(1 + i * 7, team), winter: [] };
    for (let guard = 0; ; guard++) {
      assert.ok(guard < 10);
      const winter = winterOf(season);
      const asks = question(winter);
      if (guard === 0) assert.ok(!asks || left(winter) >= market.atLeast - 0.1, 'enough for somebody');
      if (!asks) {
        assert.ok(winter.state.teams.every((t) => t.money >= 0), 'everyone can be paid');
        break;
      }
      const who = asks === 'retain' ? ending(winter).map((x) => x.driver) : freeAgents(winter).slice(guard, guard + openSeats(winter).length).map((d) => d.id);
      const offers = new Map<string, Terms>();
      for (const id of who) {
        const terms = { salary: Math.round(usual(winter, id) * [8, 10, 12.5, 15][Math.floor(chance(i, `${guard}/${id}`) * 4)]!) / 10, seasons: 1 + (i % 2) };
        if (terms.salary >= 0.1 && left(winter, [...offers.values(), terms]) >= 0) offers.set(id, terms);
      }
      const likes = new Map([...offers].map(([id, { salary }]) => [id, interest(winter, id, salary)]));
      season = { ...season, winter: [...season.winter!, decisionsFor(winter, offers)] };
      const after = winterOf(season);
      assert.equal(after.steps.length, season.winter!.length, 'the market took the decision');
      assert.deepEqual(after.answers.map(({ offer }) => offer.driver).sort(), [...offers.keys()].sort());
      for (const { offer, to } of after.answers) {
        const like = likes.get(offer.driver)!;
        if (like > UNSURE) {
          asked[asks].yes++;
          if (asks === 'retain') assert.equal(to, team);
          else assert.notEqual(to, null, 'they sign, here or with a better offer');
        } else if (like < -UNSURE) {
          asked[asks].no++;
          assert.notEqual(to, team);
        }
      }
    }
    sound(seasonAfter(winterOf(season)));
  }
  assert.ok(Math.min(asked.retain.yes, asked.retain.no, asked.bid.yes, asked.bid.no) > 5, JSON.stringify(asked));
});

test('a team that signs nobody still gets two drivers', () => {
  let season: Season = { ...over(9, 'vayu'), winter: [] };
  for (let winter = winterOf(season); question(winter); winter = winterOf(season)) season = { ...season, winter: [...season.winter!, decisionsFor(winter, new Map())] };
  assert.ok(season.winter!.length > 1);
  sound(seasonAfter(winterOf(season)));
});

test('decisions the market no longer takes start the winter again, and do not break the page', () => {
  const nonsense: MarketDecision[][] = [[{ type: 'no-offer', seat: 'nowhere/1' }]];
  const winter = winterOf({ ...over(5, 'aurelle'), winter: nonsense });
  assert.deepEqual(winter.steps, []);
  assert.equal(question(winter), 'retain');
});

test('a team can spend all it has, to the last tenth', () => {
  let both = 0;
  for (let i = 0; i < 40; i++) {
    const done = over(1 + i * 11, null);
    // The last team has 26 credits, and both seats open: 22.8 and 3.2 are exactly that, but not in a computer's sums.
    const team = teamTable(done).at(-1)!.id;
    const own = seatsOf(done).filter((seat) => seat.team === team).map((seat) => seat.driver);
    const contracts = { ...done.contracts, ...Object.fromEntries(own.map((id) => [id, { until: 1, salary: 5 }])) };
    const winter = winterOf({ ...done, team, contracts, winter: [] });
    if (question(winter) !== 'retain' || ending(winter).length < 2) continue;
    both++;
    assert.equal(left(winter), 26);
    for (const first of [22.8, 0.1, 7.7, 1 + i / 10]) {
      const second = left(winter, [{ salary: first }]);
      assert.equal(second, Math.round(260 - 10 * first) / 10);
      const offers = new Map(ending(winter).map(({ driver }, k) => [driver, { salary: [first, second][k]!, seasons: 1 }]));
      assert.equal(left(winter, [...offers.values()]), 0);
      const store = memory();
      save(store, winter.season);
      assert.equal(keepDecisions(store, winter, decisionsFor(winter, offers)), 'saved');
      assert.equal(winterOf(load(store)!).steps.length, 1);
    }
  }
  assert.ok(both > 10);
});

test('a refused decision is not saved, and a browser that cannot save says so', () => {
  const store = memory();
  const season: Season = { ...over(5, 'aurelle'), winter: [] };
  save(store, season);
  const winter = winterOf(season);
  const { driver } = ending(winter)[0]!;
  assert.equal(keepDecisions(store, winter, decisionsFor(winter, new Map([[driver, { salary: 1000, seasons: 1 }]]))), 'refused');
  assert.deepEqual(load(store), season);
  const full = { getItem: store.getItem, setItem: () => { throw new Error('full'); } };
  assert.equal(keepDecisions(full, winter, decisionsFor(winter, new Map())), 'full');
  assert.equal(startNext(full, winter), 'full');
  assert.equal(startWinter({ ...full, getItem: () => JSON.stringify({ ...season, winter: null }) }, { ...season, winter: null }), 'full');
});

test('an old page cannot decide twice, or wipe the season that came after', () => {
  const store = memory();
  const done = over(5, 'aurelle');
  save(store, done);
  assert.equal(startWinter(store, done), 'saved');
  assert.equal(startWinter(store, done), 'gone');
  const kept = load(store)!;
  assert.deepEqual(kept.winter, []);
  assert.equal(record(store, kept, done.rounds[0]!), false, 'no race in the winter');
  const winter = winterOf(kept);
  assert.equal(keepDecisions(store, winter, decisionsFor(winter, new Map())), 'saved');
  assert.equal(keepDecisions(store, winter, decisionsFor(winter, new Map())), 'gone');
  assert.equal(startNext(store, winter), 'gone', 'a page from before the decision');
  assert.equal(startNext(store, winterOf(load(store)!)), 'saved');
  const next = load(store)!;
  assert.ok(record(store, next, madeUp(next)[0]!));
  assert.equal(startNext(store, winter), 'gone');
  assert.deepEqual([load(store)!.number, load(store)!.rounds.length], [2, 1]);
  assert.equal(startWinter(store, load(store)!), 'gone', 'a season that is not over');
});

test('a spectator goes straight to the next season', () => {
  const store = memory();
  const done = over(5, null);
  save(store, done);
  assert.equal(startWinter(store, done), 'saved');
  assert.deepEqual([load(store)!.number, load(store)!.winter], [2, null]);
});

test('after many winters the field is about as strong and as close as the one the race rules were tuned with', () => {
  const pace = [1, 2, 3, 4, 5, 6].flatMap((seed) => {
    const season = later(newSeason(seed * 100, null, {}, {}), 12);
    return season.seats.map((id) => driverIn(season, id).ratings.pace);
  });
  const mean = pace.reduce((a, b) => a + b, 0) / pace.length;
  const spread = Math.sqrt(pace.reduce((sum, p) => sum + (p - mean) ** 2, 0) / pace.length);
  assert.ok(Math.abs(mean - 81.5) < 1 && spread > 1.3 && spread < 2.8, `${mean.toFixed(1)} +- ${spread.toFixed(1)}`);
  assert.ok(seatOf(newSeason(1, null, {}, {}), SEATS[0]!.driver).number === SEATS[0]!.number);
});

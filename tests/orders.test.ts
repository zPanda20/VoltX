import assert from 'node:assert/strict';
import { before, test } from 'node:test';
import { createRace, createRaceContext, initPhysics, raceChecksum, raceRecord, replayRace, step, Track, type Race, type RaceContext } from 'race-manager-3d-engine';
import config from '../config/street.json' with { type: 'json' };
import { street, type StreetCar, type StreetRace } from '../rules/street/index.ts';
import { unpackDoing, type StreetCalls, type StreetCommand } from '../shared/street.ts';
import { standInSetup } from '../src/viewer/standIn.ts';
import { monaco } from '../tracks/index.ts';

type StreetRun = Race<StreetCar, StreetRace>;
type Order = StreetCommand & { car: number };
let ctx: RaceContext;
before(async () => {
  await initPhysics();
  ctx = createRaceContext(new Track(monaco), street);
});

const LAPS = 4;
const start = (seed: number, calls: Record<number, StreetCalls> = {}): StreetRun => {
  const setup = standInSetup(seed, LAPS);
  for (const [car, call] of Object.entries(calls)) setup.entries[Number(car)]!.calls = call;
  return createRace(ctx, setup, { frames: 'none' });
};
interface Said { type: string; cars: number[]; note?: string; t: number }
/** One step, with these orders: what happened, and why an order was refused. */
function go(race: StreetRun, orders: Order[] = []): { said: Said[]; refused: string[] } {
  const { events, rejected } = step(race, orders as never);
  return { said: events as Said[], refused: rejected.map((r) => JSON.stringify(r)) };
}
const until = (race: StreetRun, done: () => boolean): void => {
  while (!done() && !race.finished && race.t < 1500) step(race);
};
const doing = (race: StreetRun, car: number) => unpackDoing(street.channelValues!(race, race.cars[car]!)[3]!);

test('a team says how hard its driver races, and nothing else is drawn differently for it', () => {
  const [own, asked] = [start(3), start(3, { 4: { aggression: 'hard' }, 5: { aggression: 'clean' }, 6: { aggression: 'balanced' } })];
  assert.ok(asked.cars[4]!.aggr > own.cars[4]!.aggr && asked.cars[5]!.aggr < own.cars[5]!.aggr);
  assert.equal(asked.cars[6]!.aggr, own.cars[6]!.aggr, 'balanced is the driver\'s own way');
  own.cars.forEach((car, i) => assert.deepEqual([asked.cars[i]!.ext.plan, asked.cars[i]!.ext.uses], [car.ext.plan, car.ext.uses]));
});

test('a team can change how hard its driver races during the race, but not tell it when to dive or lean', () => {
  const race = start(3, { 4: { aggression: 'hard' } });
  until(race, () => race.t > 20);
  const car = race.cars[4]!;
  const own = car.entry.driver.ratings.aggression;
  assert.ok(car.aggr > own);
  assert.deepEqual(go(race, [{ car: 4, type: 'aggression', value: 'clean' }]).refused, []);
  assert.ok(car.aggr < own);
  assert.deepEqual(go(race, [{ car: 4, type: 'aggression', value: 'balanced' }]).refused, []);
  assert.equal(car.aggr, own);
  assert.match(go(race, [{ car: 4, type: 'aggression', value: 'furious' } as never]).refused[0]!, /clean, balanced or hard/);
  for (const type of ['dive', 'lean']) assert.match(go(race, [{ car: 4, type } as never]).refused[0]!, /no such call/);
  assert.equal(car.aggr, own);
});

test('drivers dive on their own, more so with their elbows out, and every dive ends, for better or worse', () => {
  const went = { gained: 0, held: 0, cost: 0 };
  const count = { clean: 0, hard: 0 };
  for (const aggression of ['clean', 'hard'] as const) {
    for (const seed of [1, 2, 3, 4]) {
      const race = start(seed, Object.fromEntries(Array.from({ length: 24 }, (_, car) => [car, { aggression }])));
      const running = new Map<number, { at: number; in: boolean }>();
      while (!race.finished && race.t < 1500) {
        const { said } = go(race);
        for (const e of said) {
          const car = e.cars[0]!;
          if (e.type === 'damage' && said.some((c) => c.type === 'contact' && c.cars[0] === car && race.cars[car]!.ext.dive?.car === c.cars[1])) {
            // A dive that goes wrong bends the nose on the other car, not in thin air.
            const [own, other] = [race.cars[car]!, race.cars[race.cars[car]!.ext.dive!.car]!];
            assert.ok(Math.hypot(own.x - other.x, own.z - other.z) < config.vehicle.length + 1.5);
          }
          if (e.type === 'dive') {
            count[aggression]++;
            running.get(car)!.in = true;
          }
          if (e.type !== 'dive-over') continue;
          const run = running.get(car)!;
          // It waits for the braking zone, dives, and is judged on the way out.
          assert.ok(e.t - run.at < config.dive.waits + 30, `a dive took ${e.t - run.at} s`);
          assert.equal(e.note === 'off', !run.in, 'a dive that never went in gained and cost nothing');
          if (run.in) went[e.note as keyof typeof went]++;
          running.delete(car);
        }
        for (const { idx, ext, lap } of race.cars) {
          assert.equal(doing(race, idx).diving, ext.dive !== null);
          if (!ext.dive || running.has(idx)) continue;
          running.set(idx, { at: race.t, in: false });
          assert.ok(lap >= 2 && !ext.swap, 'not on the first lap');
          assert.notEqual(race.cars[ext.dive.car]!.entry.driver.team, race.cars[idx]!.entry.driver.team, 'never on the teammate');
        }
      }
    }
  }
  assert.ok(count.hard > count.clean * 1.4, `${count.hard} dives with elbows out, ${count.clean} clean`);
  const all = went.gained + went.held + went.cost;
  assert.ok(all >= 30, `${all} dives went in`);
  assert.ok(went.gained > all * 0.3 && went.gained < all * 0.8, `${went.gained} of ${all} gained the place`);
  assert.ok(went.cost > 0, 'and it can go wrong');
});

test('told to swap, the car in front lets its teammate past', () => {
  const lost: number[] = [];
  let ordered = 0;
  for (const seed of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]) {
    const race = start(seed);
    until(race, () => race.t > 120);
    const orders: Order[] = [];
    for (const team of [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]) {
      const [front, back] = [race.cars[2 * team]!, race.cars[2 * team + 1]!].sort((a, b) => b.progress - a.progress) as [StreetRun['cars'][0], StreetRun['cars'][0]];
      // One that is diving into a corner says no until it is through.
      if (front.state !== 'drive' || back.state !== 'drive' || front.progress - back.progress > 100 || front.ext.dive) continue;
      if (orders.length === 0) assert.match(go(race, [{ car: back.idx, type: 'swap', value: true }]).refused[0]!, /ahead already/);
      orders.push({ car: front.idx, type: 'swap', value: true });
    }
    const places = race.cars.map((car) => race.positionOf(car.idx));
    const { said, refused } = go(race, orders);
    assert.deepEqual(refused, []);
    assert.deepEqual(said.filter((e) => e.type === 'swap').map((e) => e.cars), orders.map(({ car }) => [car, car ^ 1]));
    assert.ok(orders.every(({ car }) => doing(race, car).swapping));
    ordered += orders.length;
    const from = race.t;
    while (!race.finished && race.t < from + 150) {
      for (const e of go(race).said) {
        if (e.type !== 'swap-over' || e.note !== 'done') continue;
        const [gave, came] = e.cars as [number, number];
        assert.ok(race.cars[came]!.progress > race.cars[gave]!.progress && !doing(race, gave).swapping);
        lost.push(race.positionOf(gave) - places[gave]!);
      }
    }
  }
  assert.ok(lost.length >= 20 && lost.length > ordered / 2, `${lost.length} of ${ordered} swaps came off`);
  // Now and then others in a tight pack come past too. In 150 swaps at Monaco 4 in 5 cost one place or none.
  lost.sort((a, b) => a - b);
  assert.ok(lost[lost.length >> 1]! <= 1, `places the cars that gave way lost: ${lost.join(' ')}`);
});

test('told to let the teammate past, or to save, a driver drops a dive that has not gone in yet', () => {
  for (const order of [{ type: 'swap', value: true }, { type: 'energy', value: 'save' }] as const) {
    const race = start(2);
    until(race, () => race.t > 90);
    const pair = race.cars.filter((_, i) => i % 2 === 0).map((car) => [car, race.cars[car.idx + 1]!].sort((a, b) => b.progress - a.progress)).find(([a, b]) => a!.progress - b!.progress < 100 && race.cars[a!.ext.behind])!;
    const car = pair[0]!;
    // As the driver would decide it.
    car.ext.dive = { car: car.ext.behind, since: race.t, place: race.positionOf(car.idx), broken: 0, sticks: null, hits: false, corner: 0 };
    const { said, refused } = go(race, [{ car: car.idx, ...order }]);
    assert.deepEqual(refused, []);
    assert.ok(said.some((e) => e.type === 'dive-over' && e.note === 'off') && !doing(race, car.idx).diving);
    assert.equal(doing(race, car.idx).swapping, order.type === 'swap');
  }
});

test('a swap can be called off, and a stop left to the driver again', () => {
  const race = start(1);
  until(race, () => race.t > 100);
  const pair = [0, 1, 2, 3, 4, 5, 6, 7].map((team) => [race.cars[2 * team]!, race.cars[2 * team + 1]!].sort((a, b) => b.progress - a.progress)).find(([a, b]) => a!.progress - b!.progress < 60)!;
  const car = pair[0]!.idx;
  assert.match(go(race, [{ car, type: 'swap', value: false }]).refused[0]!, /not waiting/);
  assert.deepEqual(go(race, [{ car, type: 'swap', value: true }]).refused, []);
  const { said } = go(race, [{ car, type: 'swap', value: false }]);
  assert.equal(said.find((e) => e.type === 'swap-over')?.note, 'off');
  assert.equal(race.cars[car]!.ext.swap, null);

  assert.deepEqual(go(race, [{ car, type: 'box', value: true }]).refused, []);
  assert.equal(race.cars[car]!.ext.told, 'box');
  assert.deepEqual(go(race, [{ car, type: 'box', value: null }]).refused, []);
  assert.equal(race.cars[car]!.ext.told, null);
  // Whole, it has no reason to stop, so it stays on the road past the pit entry.
  const lap = race.cars[car]!.lap;
  until(race, () => race.cars[car]!.lap > lap + 1 || race.cars[car]!.path === 'pit');
  assert.equal(race.cars[car]!.path === 'pit', Object.values(race.cars[car]!.ext.parts).some(Boolean) && race.cars[car]!.path === 'pit');
});

test('a race with every kind of order comes out the same again', () => {
  const race = start(8, { 6: { aggression: 'hard', plan: 'early' } });
  let next = 50;
  while (!race.finished && race.t < 1500) {
    const orders: Order[] = [];
    if (race.t > next) {
      next += 30;
      orders.push({ car: 6, type: 'aggression', value: next % 60 ? 'clean' : 'hard' }, { car: 7, type: 'swap', value: true }, { car: 12, type: 'energy', value: 'attack' });
    }
    step(race, orders as never);
  }
  assert.equal(raceChecksum(replayRace(ctx, JSON.parse(JSON.stringify(raceRecord(race))))), raceChecksum(race));
});

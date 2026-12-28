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

test('a dive is refused without a car to go for, goes in at a corner, and ends by itself, for better or worse', () => {
  const went: Record<string, number> = { gained: 0, held: 0, cost: 0 };
  let ended = 0;
  let called = 0;
  for (const seed of [1, 2, 3]) {
    const race = start(seed);
    assert.match(go(race, [{ car: 5, type: 'dive' }]).refused[0]!, /can not dive now/);
    let next = 60;
    const running = new Map<number, { at: number; in: boolean }>();
    while (!race.finished && race.t < 1500) {
      const orders: Order[] = [];
      if (race.t > next) {
        next += 20;
        for (const car of [3, 9, 15, 21]) if (!running.has(car)) orders.push({ car, type: 'dive' });
      }
      // The leader has nobody to dive on.
      const leader = race.order[0]!;
      const alone = orders.length > 0 && !orders.some((o) => o.car === leader);
      if (alone) orders.push({ car: leader, type: 'dive' });
      const { said, refused } = go(race, orders);
      if (alone) assert.ok(refused.length >= 1);
      for (const { car } of orders) {
        const { dive } = race.cars[car]!.ext;
        if (!dive || running.has(car)) continue;
        called++;
        running.set(car, { at: race.t, in: false });
        assert.ok(doing(race, car).diving);
        assert.notEqual(race.cars[dive.car]!.entry.driver.team, race.cars[car]!.entry.driver.team, 'never on the teammate');
      }
      for (const e of said) {
        if (e.type === 'damage' && said.some((c) => c.type === 'contact' && c.cars[0] === e.cars[0] && race.cars[c.cars[0]!]!.ext.dive?.car === c.cars[1])) {
          // A dive that goes wrong bends the nose on the other car, not in thin air.
          const [car, other] = [race.cars[e.cars[0]!]!, race.cars[race.cars[e.cars[0]!]!.ext.dive!.car]!];
          assert.ok(Math.hypot(car.x - other.x, car.z - other.z) < config.vehicle.length + 1.5);
        }
        if (e.type === 'dive') running.get(e.cars[0]!)!.in = true;
        if (e.type !== 'dive-over') continue;
        const run = running.get(e.cars[0]!)!;
        // It waits for a corner, dives, and is judged on the way out.
        assert.ok(e.t - run.at < config.dive.waits + 30, `a dive took ${e.t - run.at} s`);
        assert.equal(e.note === 'off', !run.in, 'a dive that never went in gained and cost nothing');
        if (run.in) went[e.note!]!++;
        ended++;
        running.delete(e.cars[0]!);
        assert.ok(!doing(race, e.cars[0]!).diving);
      }
    }
    called -= running.size;
  }
  assert.equal(ended, called);
  const all = went.gained! + went.held! + went.cost!;
  assert.ok(all >= 15, `${all} dives went in`);
  assert.ok(went.gained! > all * 0.3 && went.gained! < all * 0.8, `${went.gained} of ${all} gained the place`);
  assert.ok(went.cost! > 0, 'and it can go wrong');
});

test('told to swap, the car in front lets its teammate past', () => {
  const lost: number[] = [];
  let ordered = 0;
  for (const seed of [1, 2, 3, 4, 5]) {
    const race = start(seed);
    until(race, () => race.t > 120);
    const orders: Order[] = [];
    for (const team of [1, 3, 5, 7, 9, 11]) {
      const [front, back] = [race.cars[2 * team]!, race.cars[2 * team + 1]!].sort((a, b) => b.progress - a.progress) as [StreetRun['cars'][0], StreetRun['cars'][0]];
      if (front.state !== 'drive' || back.state !== 'drive' || front.progress - back.progress > 100) continue;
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
  assert.ok(lost.length >= 10 && lost.length > ordered / 2, `${lost.length} of ${ordered} swaps came off`);
  // Now and then others in a tight pack come past too. In 150 swaps at Monaco 4 in 5 cost one place or none.
  lost.sort((a, b) => a - b);
  assert.ok(lost[lost.length >> 1]! <= 1, `places the cars that gave way lost: ${lost.join(' ')}`);
});

test('a car has one order at a time: the newer one counts', () => {
  const race = start(2);
  until(race, () => race.t > 90);
  for (const team of [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]) {
    const [front, back] = [race.cars[2 * team]!, race.cars[2 * team + 1]!].sort((a, b) => b.progress - a.progress) as [StreetRun['cars'][0], StreetRun['cars'][0]];
    const target = race.cars[front.ext.behind];
    if (!target || target.progress - front.progress > 20 || front.progress - back.progress > 100 || front.path !== 'main' || back.path !== 'main') continue;
    assert.deepEqual(go(race, [{ car: front.idx, type: 'dive' }]).refused, []);
    if (front.ext.dive?.sticks !== null) continue;
    let { said, refused } = go(race, [{ car: front.idx, type: 'swap', value: true }]);
    assert.deepEqual(refused, []);
    assert.ok(said.some((e) => e.type === 'dive-over' && e.note === 'off') && doing(race, front.idx).swapping && !doing(race, front.idx).diving);
    ({ said, refused } = go(race, [{ car: front.idx, type: 'dive' }]));
    assert.deepEqual(refused, []);
    assert.ok(said.some((e) => e.type === 'swap-over' && e.note === 'off') && !doing(race, front.idx).swapping && doing(race, front.idx).diving);
    return;
  }
  assert.fail('no team to try it on');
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

test('a team does not lean on its own car', () => {
  const race = start(1);
  until(race, () => race.cars[2]!.lap >= 1);
  const [car, mate] = [race.cars[2]!, race.cars[3]!];
  // Put them side by side, everyone else far away.
  for (const other of race.cars) if (other !== car && other !== mate) other.x += 5000;
  mate.x = car.x - car.tz * 2.2;
  mate.z = car.z + car.tx * 2.2;
  [mate.tx, mate.tz] = [car.tx, car.tz];
  assert.equal(street.command!(race, car, { type: 'lean', value: null, car: car.idx, tick: race.tick } as never), 'nobody is alongside');
});

test('a race with every kind of order comes out the same again', () => {
  const race = start(8, { 6: { aggression: 'hard', plan: 'early' } });
  let next = 50;
  while (!race.finished && race.t < 1500) {
    const orders: Order[] = [];
    if (race.t > next) {
      next += 30;
      orders.push({ car: 6, type: 'dive' }, { car: 7, type: 'swap', value: true }, { car: 12, type: 'energy', value: 'attack' });
    }
    step(race, orders as never);
  }
  assert.equal(raceChecksum(replayRace(ctx, JSON.parse(JSON.stringify(raceRecord(race))))), raceChecksum(race));
});

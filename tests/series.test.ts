import assert from 'node:assert/strict';
import { before, test } from 'node:test';
import { createRace, createRaceContext, initPhysics, raceChecksum, raceRecord, replayRace, step, Track, type Race, type RaceContext, type RaceSetup } from 'race-manager-3d-engine';
import config from '../config/street.json' with { type: 'json' };
import { extraPower } from '../rules/street/series/attackMode.ts';
import { street, type StreetCar, type StreetRace } from '../rules/street/index.ts';
import { batteries, forecast, planOf, stopOf, stopWindow, unpackDoing, type SeriesSwitches, type StreetCalls, type StreetCommand, type StreetSetup } from '../shared/street.ts';
import { standInSetup } from '../src/viewer/standIn.ts';
import { bern, monaco, tempelhof, tempelhofClockwise } from '../tracks/index.ts';
import { PARC } from '../tracks/parc.ts';

type StreetRun = Race<StreetCar, StreetRace>;
const { series: numbers } = config;
let ctx: RaceContext;
before(async () => {
  await initPhysics();
  ctx = createRaceContext(new Track(monaco), street);
});

const LAPS = 5;
const start = (seed: number, series: SeriesSwitches | undefined, calls: Record<number, StreetCalls> = {}, laps = LAPS): StreetRun => {
  const setup = { ...standInSetup(seed, laps), ...(series && { series }) };
  for (const [car, call] of Object.entries(calls)) setup.entries[Number(car)]!.calls = call;
  return createRace(ctx, setup, { frames: 'none' });
};
interface Said { type: string; cars: number[]; value?: number; note?: string; t: number }
/** To the flag, with a look at the race after every step. */
function finish(race: StreetRun, each: (said: Said[]) => void = () => {}): Said[] {
  const all: Said[] = [];
  while (!race.finished && race.t < 1500) {
    const said = step(race).events as Said[];
    each(said);
    all.push(...said);
  }
  assert.ok(race.finished);
  return all;
}
const order = (race: StreetRun, car: number, command: StreetCommand): string[] => step(race, [{ car, ...command }] as never).rejected.map((r) => JSON.stringify(r));

test('with everything switched off a race is the race without the series rules', () => {
  const [without, off] = [undefined, { attackMode: false, pitBoost: false, carSwap: false }].map((series) => start(2, series, {}, 2));
  for (const race of [without!, off!]) {
    finish(race);
    assert.equal(race.state.series, undefined);
    assert.ok(race.cars.every(({ ext }) => ext.series === undefined));
  }
  assert.equal(raceChecksum(off!), raceChecksum(without!));
});

test('a race has either pit boost or car swaps', () => {
  assert.throws(() => start(1, { pitBoost: true, carSwap: true }), /not both/);
});

test('the window for the stop opens after half distance, for any number of laps', () => {
  assert.deepEqual(stopWindow(8), { from: 5, to: 6 });
  for (let laps = 3; laps <= 40; laps++) {
    const { from, to } = stopWindow(laps);
    assert.ok(from >= 2 && to >= from && to < laps, `${laps} laps: ${from} to ${to}`);
  }
});

test('every track has a zone for Attack Mode, off the racing line and clear of the pits', () => {
  const layouts = [monaco, bern, tempelhof, tempelhofClockwise, ...Object.values(PARC).map(({ def }) => def)];
  for (const def of layouts) {
    const track = new Track(def);
    const setup: RaceSetup & StreetSetup = { ...standInSetup(1, LAPS), series: { attackMode: true } };
    const race: StreetRun = createRace(createRaceContext(track, street), setup, { frames: 'none' });
    step(race);
    const zone = race.state.series?.zone;
    assert.ok(zone, `${def.name} has none`);
    const { path, d } = race.cars[0]!.lines.lines.main!;
    const mid = (zone.from + numbers.attackMode.before) % race.lapLength;
    assert.ok(zone.d <= path.halfAt(mid) - 1, `${def.name}: it is on the road`);
    assert.ok(Math.abs(zone.side * zone.d - d[path.indexAt(mid)]!) > 3, `${def.name}: it is off the line`);
    const pit = track.branch('pit');
    const after = (from: number) => (((mid - from) % race.lapLength) + race.lapLength) % race.lapLength;
    if (pit) assert.ok(after(pit.out.mainS) > after(pit.in.mainS), `${def.name}: it is beside the pit lane`);
  }
});

test('Attack Mode: everyone takes it, for as long as it lasts, and it gives more power', () => {
  const race = start(4, { attackMode: true });
  const on = new Map<number, number>();
  const taken = race.cars.map(() => 0);
  finish(race, (said) => {
    for (const { type, cars: [car], value, t } of said) {
      if (type === 'attack-mode') {
        assert.equal(value, ++taken[car!]!);
        assert.ok(race.cars[car!]!.lap >= numbers.attackMode.fromLap);
        on.set(car!, t);
      }
      if (type === 'attack-mode-over') {
        assert.ok(t - on.get(car!)! < numbers.attackMode.seconds + 0.1);
        on.delete(car!);
      }
    }
    for (const car of race.cars) {
      assert.equal(unpackDoing(street.channelValues!(race, car)[3]!).attackMode, on.has(car.idx));
      assert.equal(extraPower(car), on.has(car.idx) ? numbers.attackMode.power : 0);
    }
  });
  assert.ok(taken.reduce((a, b) => a + b) >= 24 * numbers.attackMode.uses * 0.8, `${taken.join(' ')}`);
});

test('a car beside it does not push anyone past the zone, and on a short lap everyone still gets all of it', () => {
  // Punta del Este is where most were pushed past it: 34 in two races. In Hong Kong the zone is just after the line and a lap is hardly longer than the power lasts.
  for (const id of ['punta-del-este', 'hong-kong'] as const) {
    const there = createRaceContext(new Track(PARC[id].def), street);
    const race: StreetRun = createRace(there, { ...standInSetup(1, 8), series: { attackMode: true } } as RaceSetup, { frames: 'none' });
    const said = finish(race);
    const missed = said.filter(({ type }) => type === 'attack-mode-missed').length;
    assert.ok(missed <= 3, `${id}: ${missed} missed it`);
    const short = race.cars.filter(({ state, ext }) => state !== 'retired' && ext.series!.mode!.used < numbers.attackMode.uses).length;
    assert.ok(short <= 2, `${id}: ${short} cars came home with some left`);
  }
});

test('a team can call for Attack Mode or hold it back, and the driver never throws it away', () => {
  const race = start(6, { attackMode: true });
  while (race.cars[6]!.lap < 2) step(race);
  assert.deepEqual(order(race, 6, { type: 'attack-mode', value: false }), []);
  assert.deepEqual(order(race, 7, { type: 'attack-mode', value: true }), []);
  const said = finish(race);
  const lapsOf = (car: number) => said.filter(({ type, cars }) => type.startsWith('attack-mode') && type !== 'attack-mode-over' && cars[0] === car);
  const first = (car: number) => lapsOf(car)[0]!.t;
  assert.ok(first(7) < first(6));
  assert.ok(lapsOf(6).length > 0, 'told to wait, it goes at its last chance');
  assert.match(order(start(4, undefined), 6, { type: 'attack-mode', value: true })[0]!, /no Attack Mode/);
});

for (const [name, series, event] of [['pit boost', { pitBoost: true }, 'pit-boost'], ['car swaps', { carSwap: true }, 'car-swap']] as const) {
  test(`${name}: every car stops once, within the window, and the battery is fuller for it`, () => {
    const race = start(4, series);
    const { from, to } = stopWindow(LAPS);
    let before = race.cars.map(({ ext }) => ext.energy);
    const said = finish(race, (events) => {
      for (const { type, cars: [car], value } of events) {
        if (type !== event) continue;
        assert.ok(value! >= from && value! <= to, `car ${car} came in on lap ${value}`);
        const { energy } = race.cars[car!]!.ext;
        // The second car is charged for the laps that are left.
        if (event === 'car-swap') assert.ok(Math.abs(energy - (numbers.carSwap.charge * (LAPS - value! + 0.1)) / LAPS) < 0.05, `${energy} on lap ${value}`);
        else assert.ok(Math.abs(energy - before[car!]! - numbers.pitBoost.gain) < 0.01);
      }
      before = race.cars.map(({ ext }) => ext.energy);
    });
    // The batteries fit a race of any length.
    const dry = said.filter(({ type }) => type === 'empty').length;
    assert.ok(dry <= 2, `${dry} cars ran dry`);
    const stopped = said.filter(({ type }) => type === event).map(({ cars }) => cars[0]!);
    assert.equal(new Set(stopped).size, stopped.length, 'nobody twice');
    const late = race.cars.filter(({ idx }) => !stopped.includes(idx));
    // Only a car that retired has none.
    assert.ok(late.every(({ state }) => state === 'retired'), `without a stop: ${late.map(({ idx, state }) => `${idx} ${state}`)}`);
  });
}

test('a team picks the lap of its stop, before the race and live', () => {
  const race = start(4, { carSwap: true }, { 2: { stop: 'early' }, 8: { stop: 'late' }, 5: { stop: 'late' } }, 8);
  const { from, to } = stopWindow(8);
  while (race.cars[5]!.lap < from) step(race);
  assert.deepEqual(order(race, 5, { type: 'box', value: true }), []);
  const lapOf = new Map(finish(race).filter(({ type }) => type === 'car-swap').map(({ cars, value }) => [cars[0]!, value!]));
  assert.equal(lapOf.get(2), from);
  assert.equal(lapOf.get(5), from);
  assert.equal(lapOf.get(8), to);
});

test('a call to come in counts for the compulsory stop: too early it waits, and the battery is planned for that lap', () => {
  const race = start(8, { carSwap: true }, { 3: { stop: 'late' } }, 8);
  while (race.t < race.startTime + 40) step(race);
  const car = race.cars[3]!;
  const { from, to } = stopWindow(8);
  assert.equal(stopOf(race, car)!.at, to);
  const { lift } = car.ext;
  assert.deepEqual(order(race, 3, { type: 'box', value: true }), []);
  assert.equal(stopOf(race, car)!.at, from);
  assert.ok(car.ext.lift < lift - 1, `it has more to use on each lap: ${car.ext.lift} m against ${lift} m`);
  // Taken back, the old plan holds.
  order(race, 3, { type: 'box', value: null });
  assert.equal(stopOf(race, car)!.at, to);
  order(race, 3, { type: 'box', value: true });
  const said = finish(race).filter(({ cars, type }) => cars[0] === 3 && (type === 'pit-in' || type === 'car-swap'));
  assert.deepEqual(said.slice(0, 2).map(({ type, value }) => [type, value]), [['pit-in', from], ['car-swap', from]]);
});

test('nobody takes Attack Mode on the way into the pits', () => {
  // In Paris the zone is just after the line: a driver makes up its mind on the lap before, past the way into the pits.
  for (const there of [ctx, createRaceContext(new Track(PARC.paris.def), street)]) {
    const race: StreetRun = createRace(there, { ...standInSetup(7, 8), series: { attackMode: true, pitBoost: true } } as RaceSetup, { frames: 'none' });
    const wasted = new Set<number>();
    const said = finish(race, () => {
      for (const { idx, path, ext } of race.cars) if (path === 'pit' && ext.series!.mode!.left > 0) wasted.add(idx);
    });
    assert.ok(said.filter(({ type }) => type === 'attack-mode').length > 30);
    assert.ok(wasted.size <= 2, `${wasted.size} cars came in with it on`);
  }
});

test('the forecast knows the stop: a plan that is held gets home, and the battery is fuller after it', () => {
  for (const series of [{ pitBoost: true }, { carSwap: true }]) {
    const race = start(4, series, { 2: { stop: 'middle', plan: 'even' } }, 8);
    step(race);
    const map = race.state.energy!;
    const stop = stopOf(race, race.cars[2]!)!;
    const { uses, left } = planOf(map, 'even', 8, stop);
    assert.equal(stop.at, 6);
    // The first of two cars goes back with a little in hand.
    const inHand = series.carSwap ? numbers.carSwap.margin * uses[stop.at - 1]! : 0;
    assert.ok(Math.abs(uses.reduce((a, b) => a + b) + left.at(-1)! + inHand - batteries(stop, 8)) < 0.03, 'what is there is what it uses');
    assert.ok(series.pitBoost ? left[stop.at - 1]! > left[stop.at - 2]! - uses[stop.at - 1]! + 0.09 : left[stop.at - 1]! > left[stop.at - 2]!);
    const ahead = forecast(map, 'even', 8, 'hold', { work: 0, energy: 1, uses: 1, attacked: 0 }, stop);
    assert.equal(ahead.dry, null);
    ahead.laps.forEach((use, lap) => assert.ok(Math.abs(use - uses[lap]!) < 0.04, `lap ${lap + 1}: ${use} against ${uses[lap]}`));
  }
});

test('with the conditions on: rain keeps the battery these rules give, and under a yellow nobody takes Attack Mode', () => {
  const setup: RaceSetup & StreetSetup = { ...standInSetup(3, LAPS), series: { attackMode: true, carSwap: true }, conditions: { rain: 'showers', yellows: true } };
  const race: StreetRun = createRace(ctx, setup, { frames: 'none' });
  step(race);
  const { battery } = race.state.energy!;
  const plain = start(3, undefined);
  step(plain);
  assert.ok(Math.abs(battery / plain.state.energy!.battery - numbers.carSwap.battery * numbers.attackMode.battery) < 1e-9);
  // One car stops on the track: that brings a yellow.
  while (race.t < race.startTime + 100 || race.state.conditions!.yellow!.now) step(race);
  race.fail(race.order.map((idx) => race.cars[idx]!).filter((car) => race.racing(car) && car.path === 'main').at(-1)!, 'retired');
  let yellow = false;
  let yellows = 0;
  finish(race, (said) => {
    assert.ok(Math.abs(race.state.energy!.battery - battery) < battery * 1e-9);
    for (const { type } of said) {
      if (type === 'yellow') [yellow, yellows] = [true, yellows + 1];
      if (type === 'green') yellow = false;
      assert.ok(!yellow || type !== 'attack-mode', 'Attack Mode under a yellow');
    }
  });
  assert.ok(yellows > 0);
});

test('a second car has new tires, and so has a car that has charged', () => {
  for (const [kind, said] of [['carSwap', 'car-swap'], ['pitBoost', 'pit-boost']] as const) {
    const setup: RaceSetup & StreetSetup = { ...standInSetup(3, LAPS), series: { [kind]: true }, conditions: { wear: true } };
    const race: StreetRun = createRace(ctx, setup, { frames: 'none' });
    let stops = 0;
    finish(race, (events) => {
      for (const { type, cars: [car] } of events) {
        if (type !== said) continue;
        stops++;
        assert.ok(race.cars[car!]!.ext.wear! < 0.01);
      }
    });
    assert.ok(stops > 15);
  }
});

test('a yellow in the window brings drivers in a lap early, but not one who is told to stay out', () => {
  for (const kind of ['carSwap', 'pitBoost'] as const) {
    const setup: RaceSetup & StreetSetup = { ...standInSetup(3, 8), series: { [kind]: true }, conditions: { yellows: true } };
    for (const entry of setup.entries) entry.calls = { stop: 'late' };
    const race: StreetRun = createRace(ctx, setup, { frames: 'none' });
    const { from, to } = stopWindow(8);
    const lead = () => race.cars[race.order[0]!]!;
    const out = race.track.branch('pit')!.out.mainS;
    while (lead().lap < from || lead().s < out - 350) step(race);
    const stays = race.cars[race.order[3]!]!;
    order(race, stays.idx, { type: 'box', value: false });
    race.state.conditions!.yellow!.now = { calledAt: race.t, from: race.t + 4, until: race.t + 44, car: 0, why: 'stopped', told: 'nothing', order: null, inPits: {} };
    const made: [car: number, lap: number][] = [];
    finish(race, (said) => {
      for (const { type, cars, value } of said) if (type === 'car-swap' || type === 'pit-boost') made.push([cars[0]!, value!]);
    });
    assert.ok(made.filter(([, lap]) => lap === from).length >= 5, `${kind}: ${JSON.stringify(made)}`);
    assert.equal(made.find(([car]) => car === stays.idx)?.[1], to);
    race.dispose();
  }
});

test('a race with the series rules replays exactly, live calls and all', () => {
  const race = start(9, { attackMode: true, pitBoost: true }, { 3: { attackMode: 'late', stop: 'early' } }, 4);
  while (race.cars[1]!.lap < 2) step(race);
  order(race, 1, { type: 'attack-mode', value: true });
  finish(race);
  assert.equal(raceChecksum(replayRace(ctx, raceRecord(race))), raceChecksum(race));
});

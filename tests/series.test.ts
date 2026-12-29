import assert from 'node:assert/strict';
import { before, test } from 'node:test';
import { createRace, createRaceContext, initPhysics, raceChecksum, raceRecord, replayRace, step, TICK, Track, type Race, type RaceContext, type RaceSetup } from 'race-manager-3d-engine';
import config from '../config/street.json' with { type: 'json' };
import { extraPower } from '../rules/street/series/attackMode.ts';
import { street, type StreetCar, type StreetRace } from '../rules/street/index.ts';
import { comesIn } from '../rules/street/pits.ts';
import { wantsStop } from '../rules/street/series/stops.ts';
import { batteries, chargeOf, CHARGES, forecast, PARTS, planOf, secondsOf, stopOf, stopWindow, unpackDoing, type Charge, type SeriesSwitches, type StreetCalls, type StreetCommand, type StreetSetup } from '../shared/street.ts';
import { batteryOf } from '../rules/street/series/stops.ts';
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
/** To the flag, or until a car starts lap `until`, with a look at the race after every step. */
function finish(race: StreetRun, each: (said: Said[]) => void = () => {}, until = Infinity): Said[] {
  const all: Said[] = [];
  while (!race.finished && race.t < 1500 && race.cars.every(({ lap }) => lap < until)) {
    const said = step(race).events as Said[];
    each(said);
    all.push(...said);
  }
  assert.ok(race.finished || until < Infinity);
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

test('the window for the stop is wide, for any number of laps, and drivers pick a lap after half distance', () => {
  for (const kind of ['boost', 'swap'] as const) {
    for (let laps = 3; laps <= 40; laps++) {
      const { from, to, drivers } = stopWindow(laps, kind);
      assert.ok(from >= 2 && to >= from && to < laps, `${laps} laps: ${from} to ${to}`);
      assert.ok(drivers.from >= from && drivers.to >= drivers.from && drivers.to <= to);
      assert.ok(drivers.from >= laps / 2 || laps < 8, `${laps} laps: ${kind} from lap ${drivers.from}`);
    }
  }
  const { from, to } = stopWindow(20, 'boost');
  assert.ok(to - from + 1 >= 10, `${to - from + 1} laps to pick from`);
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
    // One race alone goes a car or two either way, so the limits are for the average of three.
    const seeds = [1, 2, 3];
    let [missed, short] = [0, 0];
    for (const seed of seeds) {
      const race: StreetRun = createRace(there, { ...standInSetup(seed, 8), series: { attackMode: true } } as RaceSetup, { frames: 'none' });
      missed += finish(race).filter(({ type }) => type === 'attack-mode-missed').length;
      short += race.cars.filter(({ state, ext }) => state !== 'retired' && ext.series!.mode!.used < numbers.attackMode.uses).length;
    }
    assert.ok(missed <= 3 * seeds.length, `${id}: ${missed} missed it`);
    assert.ok(short <= 2 * seeds.length, `${id}: ${short} cars came home with some left`);
  }
});

test('a team can call for Attack Mode or hold it back, and the driver never throws it away', () => {
  const race = start(4, { attackMode: true });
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
    const { from, to } = stopWindow(LAPS, event === 'car-swap' ? 'swap' : 'boost');
    let before = race.cars.map(({ ext }) => ext.energy);
    const said = finish(race, (events) => {
      for (const { type, cars: [car], value } of events) {
        if (type !== event) continue;
        assert.ok(value! >= from && value! <= to, `car ${car} came in on lap ${value}`);
        const { energy, series: state } = race.cars[car!]!.ext;
        // Luke: the second car has a full battery.
        if (event === 'car-swap') assert.equal(energy, 1);
        else assert.ok(Math.abs(energy - Math.min(1, before[car!]! + chargeOf(state!.stop!.charge, state!.stop!.at, LAPS).gain)) < 0.01);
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
  const race = start(4, { carSwap: true }, { 2: { stop: 9 }, 5: { stop: 11 }, 8: { stop: 11 }, 10: { stop: 10 }, 12: { stop: 11 }, 14: { stop: 10 }, 16: { stop: 11 }, 18: { stop: 11 } }, 20);
  const { from, to } = stopWindow(20, 'swap');
  assert.deepEqual([from, to], [9, 11]);
  while (race.cars[5]!.lap < from) step(race);
  assert.deepEqual(order(race, 5, { type: 'box', value: true }), []);
  const lapOf = new Map(finish(race, undefined, 14).filter(({ type }) => type === 'car-swap').map(({ cars, value }) => [cars[0]!, value!]));
  assert.equal(lapOf.get(2), from);
  assert.equal(lapOf.get(5), from);
  for (const car of [10, 14]) assert.equal(lapOf.get(car), 10);
  // The last lap is as far as the battery goes: now and then a car that has fought a lot has to come in a lap before it.
  const last = [8, 12, 16, 18].map((car) => lapOf.get(car));
  assert.ok(last.filter((lap) => lap === to).length >= 3 && last.every((lap) => lap! >= to - 1), `on laps ${last}`);
});

test('a call to come in counts for the compulsory stop: too early it waits, and the battery is planned for that lap', () => {
  const race = start(6, { carSwap: true }, { 3: { stop: 11 } }, 20);
  while (race.t < race.startTime + 40) step(race);
  const car = race.cars[3]!;
  const { from, to } = stopWindow(20, 'swap');
  assert.equal(stopOf(race, car)!.at, to);
  const { lift } = car.ext;
  assert.deepEqual(order(race, 3, { type: 'box', value: true }), []);
  assert.equal(stopOf(race, car)!.at, from);
  assert.ok(car.ext.lift < lift - 1, `it has more to use on each lap: ${car.ext.lift} m against ${lift} m`);
  // Taken back, the old plan holds.
  order(race, 3, { type: 'box', value: null });
  assert.equal(stopOf(race, car)!.at, to);
  order(race, 3, { type: 'box', value: true });
  const said = finish(race, undefined, 14).filter(({ cars, type }) => cars[0] === 3 && (type === 'pit-in' || type === 'car-swap'));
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
    // The first of two cars goes back with a little in hand.
    const inHand = series.carSwap ? numbers.carSwap.margin * uses[stop.at - 1]! : 0;
    assert.ok(Math.abs(uses.reduce((a, b) => a + b) + left.at(-1)! + inHand - batteries(stop)) < 0.03, 'what is there is what it uses');
    assert.ok(series.pitBoost ? left[stop.at - 1]! > left[stop.at - 2]! - uses[stop.at - 1]! + stop.gain - 0.01 : left[stop.at - 1]! > left[stop.at - 2]!);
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
  assert.ok(Math.abs(battery / plain.state.energy!.battery - batteryOf(LAPS, 'swap') * numbers.attackMode.battery) < 1e-9);
  // One car stops on the track: that brings a yellow.
  while (race.t < race.startTime + 100) step(race);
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
    const { from, to } = stopWindow(8, kind === 'carSwap' ? 'swap' : 'boost');
    const race: StreetRun = createRace(ctx, setup, { frames: 'none' });
    step(race);
    // The drivers' own choice: a lap that a team has picked holds.
    for (const car of race.cars) car.ext.series!.stop!.at = to;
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

test('pit boost: the longer a car charges the more it gets, on the lap the team picked, and both can be changed live', () => {
  const gains = CHARGES.map((charge) => chargeOf(charge, 13, 20));
  assert.equal(gains[0]!.seconds, 8);
  assert.equal(gains.at(-1)!.seconds, 20);
  for (let i = 1; i < gains.length; i++) assert.ok(gains[i]!.seconds > gains[i - 1]!.seconds && gains[i]!.gain > gains[i - 1]!.gain);
  // An emptier battery takes more, so a late stop gives more than an early one.
  for (const charge of CHARGES) for (let lap = 7; lap <= 15; lap++) assert.ok(chargeOf(charge, lap, 20).gain > chargeOf(charge, lap - 1, 20).gain);

  const race = start(6, { pitBoost: true }, { 0: { stop: 4, charge: 'short' }, 6: { stop: 5, charge: 'medium' }, 12: { stop: 6, charge: 'long' }, 18: { stop: 3, charge: 'short' } }, 8);
  while (race.cars[18]!.lap < 2) step(race);
  assert.deepEqual(order(race, 18, { type: 'stop-lap', value: 5 }), []);
  assert.deepEqual(order(race, 18, { type: 'charge', value: 'long' }), []);
  assert.match(order(race, 18, { type: 'stop-lap', value: 8 })[0]!, /lap 3 to 6/);
  assert.match(order(race, 18, { type: 'charge', value: 'forever' as Charge })[0]!, /short, medium or long/);
  const asked: Record<number, [lap: number, charge: Charge]> = { 0: [4, 'short'], 6: [5, 'medium'], 12: [6, 'long'], 18: [5, 'long'] };
  const stood = new Map<number, number>();
  finish(race, (said) => {
    for (const car of race.cars) if (car.path === 'pit' && car.ext.stop !== null && car.ext.stop > 0) stood.set(car.idx, (stood.get(car.idx) ?? 0) + TICK);
    for (const { type, cars: [car], value } of said) if (type === 'pit-boost' && asked[car!]) assert.ok(value! <= asked[car!]![0], `car ${car} came in on lap ${value}`);
  });
  let whole = 0;
  for (const [car, [lap, charge]] of Object.entries(asked)) {
    const { made, at } = race.cars[Number(car)]!.ext.series!.stop!;
    // One that is badly damaged comes in earlier, and stands for its repairs.
    if (made === null || at !== lap) continue;
    whole++;
    assert.ok(Math.abs(stood.get(Number(car))! - secondsOf(charge)) < 0.1, `car ${car} stood ${stood.get(Number(car))} s`);
  }
  assert.ok(whole >= 3, `${whole} stopped as planned`);
  assert.match(order(start(6, { carSwap: true }), 3, { type: 'charge', value: 'long' })[0]!, /no charge/);
});

test('the last call about the pits counts, also just before the way in', () => {
  const race = start(5, { pitBoost: true }, { 4: { stop: 4 }, 10: { stop: 4 }, 16: { stop: 5 } }, 8);
  step(race);
  // Their teammates are out of the way: a car doesn't come in while the box is taken.
  const asked = [4, 10, 16];
  for (const car of race.cars) if (!asked.includes(car.idx) && asked.some((mate) => race.cars[mate]!.entry.driver.team === car.entry.driver.team)) car.ext.series!.stop!.at = 3;
  // Damage would bring them in on another lap.
  const mend = () => {
    for (const idx of asked) {
      const car = race.cars[idx]!;
      car.puncture = false;
      for (const part of PARTS) car.ext.parts[part] = 0;
    }
  };
  const drive = () => {
    step(race);
    mend();
  };
  const way = race.track.branch('pit')!.out.mainS;
  while (race.cars[4]!.lap < 3) drive();
  order(race, 4, { type: 'box', value: true });
  assert.deepEqual(order(race, 4, { type: 'stop-lap', value: 6 }), []);
  order(race, 10, { type: 'box', value: false });
  assert.deepEqual(order(race, 10, { type: 'stop-lap', value: 5 }), []);
  // This one has already made up its mind to come in on lap 5.
  const late = race.cars[16]!;
  while (!(late.lap === 5 && late.s > way - 100)) drive();
  assert.equal(late.branchDecided.pit, 5);
  assert.deepEqual(order(race, 16, { type: 'stop-lap', value: 6 }), []);
  const made = new Map<number, number>();
  finish(race, (said) => {
    mend();
    for (const { type, cars: [car], value } of said) if (type === 'pit-boost') made.set(car!, value!);
  });
  assert.deepEqual([4, 10, 16].map((car) => made.get(car)), [6, 5, 6]);
});

test('with a puncture a driver makes the stop at the first chance, and a yellow does not move a lap the team has picked', () => {
  const race = start(77, { pitBoost: true }, Object.fromEntries(Array.from({ length: 24 }, (_, car) => [car, { stop: 6 }])), 8);
  const car = race.cars[4]!;
  while (car.lap < 4) step(race);
  const comes = (told: null, picked: boolean) => {
    car.ext.series!.stop!.picked = picked;
    return wantsStop(race, car, told, () => 0, () => true);
  };
  assert.equal(comes(null, false), true, 'left to the driver, a cheap stop is taken');
  assert.equal(comes(null, true), false);
  assert.equal(comesIn(race, car), false);
  car.puncture = true;
  assert.equal(comesIn(race, car), true);
  const said = finish(race, () => {}, 7);
  assert.equal(said.find(({ type, cars }) => type === 'pit-boost' && cars[0] === 4)?.value, 4);
});

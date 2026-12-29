import assert from 'node:assert/strict';
import { before, test } from 'node:test';
import { createRaceContext, initPhysics, step, Track, type Command, type Race, type RaceEvent, type RaceContext } from 'race-manager-3d-engine';
import { repairTime, whole } from '../rules/street/damage.ts';
import { wantsRepair } from '../rules/street/pits.ts';
import { forecast, planLaps, PLANS, stopOf, stopWindow, workDone, wouldStop } from '../shared/street.ts';
import { street, type StreetCar, type StreetRace } from '../rules/street/index.ts';
import config from '../config/street.json' with { type: 'json' };
import { BatteryUse, CarCalls, lastsLonger } from '../src/play/calls.ts';
import { dryLap, phases, phaseWords, planBars, raceBars } from '../src/play/chart.ts';
import { damageWords, entryCalls, firstStops, modeLaps, modesAhead, newPlan, seriesFrom, seriesWords, ordinal, planWords, standsFor, tireWords } from '../src/play/choices.ts';
import { LiveRace } from '../src/race/live.ts';
import { standInSetup, standInTrack } from '../src/viewer/standIn.ts';
import { monaco } from '../tracks/index.ts';

let ctx: RaceContext;
/** A real track. */
let town: RaceContext;
before(async () => {
  await initPhysics();
  ctx = createRaceContext(new Track(standInTrack), street);
  town = createRaceContext(new Track(monaco), street);
});

/** A live race with calls for this car, moved on in frames as the page does. */
function playing(car: number, laps = 3, staysOut = false, on = ctx) {
  const live = new LiveRace(on, standInSetup(5, laps));
  const calls = new CarCalls(car, (command) => live.send(command), staysOut);
  live.onRefused = (command, reason) => calls.refused(command, reason, live.simulated);
  const told = new Set<RaceEvent>();
  const run = (until: number, stop = () => false) => {
    while (live.simulated < until && !live.finished && !stop()) {
      for (const event of live.buffer.events) {
        if (told.has(event)) continue;
        told.add(event);
        calls.happened(event, live.simulated);
      }
      calls.update(live.simulated);
      live.runTo(live.simulated + 1 / 30);
    }
  };
  return { live, calls, run, ext: () => (live.race as Race<StreetCar, StreetRace>).cars[car]!.ext };
}

test('a call reaches the car, and the last one counts', () => {
  const { live, calls, run, ext } = playing(7);
  calls.setEnergy('attack', live.simulated);
  run(5);
  assert.equal(ext().call, 'attack');
  calls.setEnergy('save', live.simulated);
  calls.setEnergy('hold', live.simulated);
  run(6);
  assert.equal(ext().call, 'hold');
  assert.equal(calls.energy, 'hold');
});

test('how hard the driver races starts as planned and can be changed during the race', () => {
  const sent: Command[] = [];
  const calls = new CarCalls(3, (command) => sent.push(command), false, 'hard');
  assert.equal(calls.aggression, 'hard');
  calls.setAggression('hard', 1);
  assert.equal(sent.length, 0, 'as it is already');
  calls.setAggression('clean', 1);
  assert.deepEqual(sent, [{ car: 3, type: 'aggression', value: 'clean' }]);
  calls.refused({ ...sent[0]! }, 'it is out of the race', 1);
  assert.equal(calls.aggression, 'hard');

  const { live, calls: own, run } = playing(7);
  const aggr = () => (live.race as Race<StreetCar, StreetRace>).cars[own.car]!.aggr;
  const before = aggr();
  own.setAggression('hard', live.simulated);
  run(1);
  assert.ok(aggr() > before && own.aggression === 'hard');
});

test('a call the rules refuse is taken back and explained', () => {
  const sent: Command[] = [];
  const calls = new CarCalls(3, (command) => sent.push(command));
  calls.setBox('in', 10);
  assert.deepEqual(sent, [{ car: 3, type: 'box', value: true }]);
  // The engine answers with a copy.
  calls.refused({ car: 4, type: 'box', value: true }, 'it is in the pits already', 10);
  assert.equal(calls.box, 'in', "another car's answer");
  calls.refused({ car: 3, type: 'box', value: true }, 'it is in the pits already', 10);
  assert.equal(calls.box, null);
  assert.equal(calls.words(11), 'It is in the pits already');
  assert.equal(calls.words(20), '');
  calls.setBox('stay', 20);
  calls.stopped(30);
  assert.equal(calls.box, null, 'after a stop the driver decides again');
});

test('staying out with damage does not cancel a stop on a later lap', () => {
  const calls = new CarCalls(3, () => {});
  calls.setBox('stay', 1, false);
  assert.equal(calls.box, 'stay');
  calls.stopDue(9);
  assert.equal(calls.box, null, 'the lap of the stop has come');
  calls.setBox('stay', 10, true);
  calls.stopDue(11);
  assert.equal(calls.box, 'stay', 'pressed now, it means the stop');
});

test('moving the stop ends an earlier order about the pits, but not a plan to stay out with damage', () => {
  const sent: Command[] = [];
  const calls = new CarCalls(3, (command) => sent.push(command));
  calls.setBox('in', 1);
  calls.moveStop(9, 2);
  assert.equal(calls.box, null);
  assert.deepEqual(sent.at(-1), { car: 3, type: 'stop-lap', value: 9 });
  calls.refused({ car: 3, type: 'stop-lap', value: 9 }, 'lap 10 to 15', 2);
  assert.equal(calls.box, 'in');
  const stays = new CarCalls(3, (command) => sent.push(command), true);
  stays.moveStop(9, 2);
  assert.equal(stays.box, 'stay');
  assert.deepEqual(sent.slice(-2).map(({ type, value }) => [type, value]), [['stop-lap', 9], ['box', false]]);
});

test('the plan goes in with the entry, and staying out holds from the grid and after a stop', () => {
  assert.deepEqual(entryCalls({ ...newPlan(), energy: 'late' }), { plan: 'late', aggression: 'balanced', attackMode: 'middle' });
  assert.deepEqual(entryCalls({ ...newPlan(13), charge: 'long' }), { plan: 'even', aggression: 'balanced', attackMode: 'middle', stop: 13, charge: 'long' });
  // To charge, a team's cars share a box.
  const [first, second] = firstStops(stopWindow(20, 'boost'), true);
  assert.notEqual(first, second);
  assert.equal(entryCalls({ ...newPlan(), aggression: 'hard' }).aggression, 'hard');
  const { live, calls, run, ext } = playing(7, 3, true);
  run(1);
  assert.equal(ext().told, 'stay');
  // The stand-in loop has no pit lane: the rules' own answer to a car leaving one.
  calls.setBox('in', live.simulated);
  run(2);
  assert.equal(ext().told, 'box');
  street.onBranchOut!(live.race as never, live.race.cars[7] as never, 'pit' as never);
  assert.equal(ext().told, null);
  calls.stopped(live.simulated);
  run(3);
  assert.equal(ext().told, 'stay');
  assert.equal(calls.box, 'stay');
});

test('the same order about the pits again takes it back', () => {
  const sent: Command[] = [];
  const last = () => sent.at(-1)!.value;
  const own = new CarCalls(3, (command) => sent.push(command));
  own.setBox('in', 1);
  own.setBox('in', 2);
  assert.deepEqual([own.box, last()], [null, null], 'the driver decides');
  const stays = new CarCalls(3, (command) => sent.push(command), true);
  stays.setBox('in', 1);
  stays.setBox('in', 2);
  assert.deepEqual([stays.box, last()], ['stay', false], 'back to the plan');
  stays.setBox('stay', 3);
  assert.deepEqual([stays.box, last()], [null, null]);
  stays.stopped(9);
  assert.equal(stays.box, null, 'the plan to stay out was dropped with it');
});

test('several refused presses in one step leave what the rules hold', () => {
  const sent: Command[] = [];
  const refuse = (calls: CarCalls) => {
    for (const command of sent.splice(0)) calls.refused(structuredClone(command), 'it is in the pits already', 5);
  };
  // Told in, and in the pits: Stay out twice.
  const calls = new CarCalls(3, (command) => sent.push(command));
  calls.setBox('in', 1);
  sent.length = 0;
  calls.update(2);
  calls.setBox('stay', 5);
  calls.setBox('stay', 5);
  refuse(calls);
  assert.equal(calls.box, 'in');
  // Box twice without an order.
  const none = new CarCalls(3, (command) => sent.push(command));
  none.setBox('in', 5);
  none.setBox('in', 5);
  refuse(none);
  assert.equal(none.box, null);
  // The plan to stay out survives a refused release.
  const stays = new CarCalls(3, (command) => sent.push(command), true);
  sent.length = 0;
  stays.update(2);
  stays.setBox('stay', 5);
  refuse(stays);
  assert.equal(stays.box, 'stay');
  stays.stopped(9);
  assert.equal(stays.box, 'stay');
  // One refused, a later one taken: the later one stands.
  const mixed = new CarCalls(3, (command) => sent.push(command));
  mixed.setBox('in', 5);
  mixed.setBox('stay', 5);
  mixed.refused(structuredClone(sent[0]!), 'no', 5);
  assert.equal(mixed.box, 'stay');
});

test('letting the teammate past shows until it is done or called off', () => {
  // Teammates start side by side: 0 and 1.
  const { calls, run, live: race } = playing(1, 3, false, town);
  // From the grid the teammate, on pole, is ahead: refused.
  calls.toggleSwap(race.simulated);
  assert.ok(calls.swapping);
  run(1);
  assert.equal(calls.swapping, false);
  assert.match(calls.words(race.simulated), /teammate|road/);

  // Which team has its cars close together after a while? The same race again, with calls for the one in front.
  race.runTo(100);
  const { cars } = race.race;
  const lead = cars.find((car, i) => {
    const gap = car.progress - cars[i ^ 1]!.progress;
    return gap > 0 && gap < 60 && car.state === 'drive';
  })!;
  const front = playing(lead.idx, 3, false, town);
  front.run(100);
  front.calls.toggleSwap(front.live.simulated);
  front.run(100.1);
  assert.ok(front.ext().swap && front.calls.swapping);
  front.calls.toggleSwap(front.live.simulated);
  front.run(front.live.simulated + 1);
  assert.equal(front.ext().swap, null);
  assert.equal(front.calls.swapping, false);
  assert.equal(front.calls.words(front.live.simulated), 'The swap is off');

  // On, off and on again before the race moves, as with the picture paused: the last one counts.
  for (let i = 0; i < 3; i++) front.calls.toggleSwap(front.live.simulated);
  front.run(front.live.simulated + 1);
  assert.equal(front.calls.swapping, front.ext().swap !== null);
  assert.ok(front.calls.swapping);
  const done = new CarCalls(3, () => {});
  done.toggleSwap(5);
  done.happened({ type: 'swap-over', t: 9, cars: [4, 5], note: 'done' } as unknown as RaceEvent, 9);
  assert.ok(done.swapping, "another team's order");
  done.happened({ type: 'swap-over', t: 9, cars: [3, 5], note: 'done' } as unknown as RaceEvent, 9);
  assert.equal(done.words(9), 'The teammate is past');
});

test('what each lap took from the battery', () => {
  const use = new BatteryUse();
  use.update(1, -0.02);
  for (let lap = 0; lap < 1.5; lap += 0.01) use.update(1 - lap * 0.1, lap);
  assert.ok(Math.abs(use.lap(0)! - 0.1) < 0.002);
  assert.equal(use.lap(1), null, 'not over yet');
  assert.ok(Math.abs(use.since(1, 0.85) - 0.05) < 0.002);
  const jumped = new BatteryUse();
  jumped.update(0.5, 4);
  assert.equal(jumped.lap(3), null, 'after a jump there is nothing to go by');
});

const grid = { work: 0, energy: 1, uses: 1, attacked: 0 };
/** What the race takes from the battery at Monaco over 8 laps. */
function mapOfTown() {
  const { race } = new LiveRace(town, standInSetup(5, 8));
  step(race);
  return (race as Race<StreetCar, StreetRace>).state.energy!;
}

test('the chart shows each plan for what it is', () => {
  const map = mapOfTown();
  const words = (plan: 'even' | 'early' | 'late', laps = 8) => phaseWords(phases(planBars(planLaps(map, plan, laps))));
  assert.equal(words('early'), 'Attack lap 1, even laps 2 to 4, save laps 5 to 7, attack lap 8');
  assert.equal(words('late'), 'Save laps 1 to 3, even laps 4 to 6, attack laps 7 to 8');
  assert.equal(words('even'), 'Even laps 1 to 7, attack lap 8');
  assert.equal(words('early', 20), 'Attack laps 1 to 4, even laps 5 to 10, save laps 11 to 18, even lap 19, attack lap 20');
  assert.equal(words('late', 20), 'Save laps 1 to 7, even laps 8 to 18, attack laps 19 to 20');
  assert.equal(words('even', 20), 'Even laps 1 to 18, attack laps 19 to 20');
  for (const plan of PLANS) {
    const { laps, dry } = forecast(map, plan, 8, 'hold', grid);
    const used = laps.reduce((a, b) => a + b);
    assert.ok(dry === null && used > 0.94 && used <= 1, `${plan} uses ${used}`);
  }
  const now = { work: 2, energy: 0.7, uses: 1, attacked: 1 };
  const race = (call: 'save' | 'hold' | 'attack') => phaseWords(phases(raceBars(planLaps(map, 'even', 8), forecast(map, 'even', 8, call, now), call, [0.16, null])));
  assert.match(race('attack'), /^Attack lap 1, even lap 2, attack laps 3 to \d, empty /);
  assert.match(race('save'), /^Attack lap 1, even lap 2, save laps 3 to \d, /);
  assert.equal(race('hold'), 'Attack lap 1, even laps 2 to 7, attack lap 8');
  // Laps driven as planned keep the plan's colours, also in a long race where the plan differs little from lap to lap.
  for (const laps of [8, 20]) {
    for (const plan of PLANS) {
      const planned = planLaps(map, plan, laps);
      const driven = raceBars(planned, forecast(map, plan, laps, 'hold', grid), 'hold', planned.map((use, i) => use + ((i % 2 ? 0.02 : -0.02) / laps)));
      assert.equal(phaseWords(phases(driven)), words(plan, laps));
    }
    const off = raceBars(planLaps(map, 'even', laps), forecast(map, 'even', laps, 'hold', grid), 'hold', [1.2 / laps, 0.8 / laps]);
    assert.deepEqual(off.slice(0, 2).map(({ kind }) => kind), ['attack', 'save']);
  }
  assert.equal(dryLap({ laps: [0.5, 0.5], dry: 1.9, called: [] }), null, 'close enough to the flag');
});

test('the forecast comes true: attacking all race runs dry on about the lap it says', () => {
  const live = new LiveRace(town, standInSetup(5, 8));
  const car = (live.race as Race<StreetCar, StreetRace>).cars[14]!;
  live.send({ car: 14, type: 'energy', value: 'attack' });
  live.runTo(1);
  const said = forecast((live.race as Race<StreetCar, StreetRace>).state.energy!, car.ext.plan, 8, 'attack', { ...grid, uses: car.ext.uses }).dry!;
  while (!car.ext.empty && !live.finished) live.runTo(live.simulated + 0.5);
  const was = car.progress / live.race.lapLength;
  assert.ok(Math.abs(said - was) < 0.7, `said ${said}, was ${was}`);
});

test('staying out is only offered when the driver would come in', () => {
  const live = new LiveRace(town, standInSetup(5, 8));
  live.runTo(20);
  const race = live.race as Race<StreetCar, StreetRace>;
  const car = race.cars[7]!;
  assert.equal(wouldStop(race, car), false, 'nothing is broken');
  car.ext.parts = { ...whole(), nose: 2, tail: 2 };
  assert.ok(wouldStop(race, car));
  car.ext.told = 'stay';
  assert.ok(wouldStop(race, car), 'it still wants to');
  assert.equal(wantsRepair(race, car), false, 'but does as it is told');
});

test('staying out before a car swap is only promised when the battery lasts', () => {
  const live = new LiveRace(town, { ...standInSetup(5, 5), series: { carSwap: true } } as ReturnType<typeof standInSetup>);
  const race = live.race as Race<StreetCar, StreetRace>;
  const car = race.cars[7]!;
  while (car.lap < 3 && !live.finished) live.runTo(live.simulated + 0.5);
  const at = (energy: number) => lastsLonger(race, car, 'hold', { work: workDone(race.state.energy!, car.progress / race.lapLength), energy, uses: car.ext.uses, attacked: 0 }, { ...stopOf(race, car)!, at: car.lap });
  assert.equal(at(0.9), true);
  assert.equal(at(0.05), false);
  const between = Array.from({ length: 86 }, (_, i) => at(0.05 + i / 100));
  assert.ok(between.includes(null), 'and it says when it is too close to tell');
});

test('the words', () => {
  assert.deepEqual([1, 2, 3, 4, 11, 12, 13, 21, 22, 24].map(ordinal), ['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '22nd', '24th']);
  assert.deepEqual([0.021, -0.034, 0.002].map(planWords), ['2% over plan', '3% under plan', 'On plan']);
});

test('damage in words, and the stop as long as the rules make it', () => {
  assert.equal(damageWords(whole()), '');
  const parts = { ...whole(), nose: 1 as const, coverFL: 2 as const, tail: 2 as const };
  assert.equal(damageWords(parts), 'Tail and front left cover broken, nose bent');
  assert.equal(damageWords(parts, true).split(',')[0], 'Puncture');
  const all = { nose: 2, coverFL: 2, coverFR: 2, coverRL: 2, coverRR: 2, tail: 2 } as const;
  assert.equal(damageWords(all, true), 'Puncture, nose, tail and all covers broken');
  assert.equal(damageWords({ ...all, coverRL: 1, coverRR: 1 }), 'Nose, tail and front covers broken, rear covers bent');
  assert.equal(damageWords({ ...whole(), coverFL: 1, coverRR: 1 }), 'Two covers bent');
  assert.equal(damageWords({ ...whole(), coverFR: 1, coverRR: 1 }), 'Right covers bent');
  for (const puncture of [false, true]) assert.equal(standsFor(parts, puncture), config.pit.stand + repairTime({ ext: { parts }, puncture } as never));
  // Where tires wear every stop puts on new ones.
  assert.equal(standsFor(whole(), false, true), config.pit.stand + config.conditions.wear.change);
  assert.equal(standsFor(parts, false, true), standsFor(parts));
  assert.equal(damageWords(whole(), false, ['RL']), 'Rear left wheel hub bent');
  assert.equal(damageWords({ ...whole(), nose: 2 }, true, ['FL', 'RR']), 'Puncture, nose broken, 2 wheel hubs bent');
  assert.equal(standsFor(parts, true, true, 2), config.pit.stand + repairTime({ ext: { parts, hubs: 0b1001 }, puncture: true } as never));
  assert.deepEqual([0.2, 0.7, 1.1].map(tireWords), ['Tires 80%', 'Tires 30%, puncture risk', 'Tires worn out, puncture risk']);
});

test('the address carries the rules that are on, and only one kind of stop', () => {
  assert.deepEqual(seriesFrom(null), {});
  assert.deepEqual(seriesFrom('attackMode,carSwap'), { attackMode: true, carSwap: true });
  assert.deepEqual(seriesFrom('carSwap,pitBoost,nonsense'), { pitBoost: true });
  assert.equal(seriesWords(seriesFrom('attackMode,pitBoost')), 'attackMode,pitBoost');
  assert.equal(seriesWords({}), '');
});

test('the plan says about which laps Attack Mode is for', () => {
  for (const timing of ['early', 'middle', 'late'] as const) {
    const laps = modeLaps(timing, 8);
    assert.equal(laps.length, config.series.attackMode.uses);
    assert.ok(laps[0]! >= config.series.attackMode.fromLap && laps.at(-1)! < 8);
  }
  assert.ok(modeLaps('early', 8)[0]! < modeLaps('late', 8)[0]!);
});

test('Attack Mode is marked on laps on which the rules let a car take it', () => {
  const { late } = config.series.attackMode.plans;
  assert.deepEqual(modeLaps('late', 8, 1, 6), [4, 7], 'not on the lap of the stop');
  // One was just taken, on lap 5: the next is a lap on, and never on the last lap.
  assert.deepEqual(modesAhead({ shares: late.slice(1), laps: 8, from: 6 }), [6]);
  assert.deepEqual(modesAhead({ shares: late.slice(1), laps: 8, from: 8 }), []);
  assert.deepEqual(modesAhead({ shares: late, laps: 8, from: 7 }), [7]);
  assert.deepEqual(modesAhead({ shares: late, laps: 8, from: 2, told: true })[0], 2);
  assert.deepEqual(modesAhead({ shares: [0.9, 0.95], laps: 8, from: 2 }), [6, 7], 'in time to use both');
});

test('what a lap took is counted right through a stop that fills the battery', () => {
  const use = new BatteryUse();
  for (let k = 0; k <= 60; k++) use.update(k < 30 ? 1 - k * 0.01 : 1 - (k - 30) * 0.01, k / 20);
  assert.ok(Math.abs(use.lap(0)! - 0.2) < 1e-9);
  // It stood still at the stop: half a lap before it and half a lap after.
  assert.ok(Math.abs(use.lap(1)! - 0.19) < 1e-9);
  assert.ok(Math.abs(use.lap(2)! - 0.2) < 1e-9);
});

test('Attack Mode is called, taken back and done, and a plan to stay out makes room for the compulsory stop', () => {
  const sent: Command[] = [];
  const calls = new CarCalls(3, (command) => sent.push(command), true);
  calls.toggleMode(1);
  assert.deepEqual([calls.mode, sent.at(-1)!.value], [true, true]);
  calls.toggleMode(2);
  assert.deepEqual([calls.mode, sent.at(-1)!.value], [false, null]);
  calls.toggleMode(3);
  calls.happened({ t: 9, tick: 540, type: 'attack-mode', cars: [3], value: 1 }, 9);
  assert.equal(calls.mode, false);
  calls.stopDue(10);
  assert.deepEqual([calls.box, sent.at(-1)!.value], [null, null]);
  calls.setBox('stay', 11);
  calls.stopDue(12);
  assert.equal(calls.box, 'stay', 'told to stay out once more, it does');
  calls.stopped(20);
  assert.deepEqual([calls.box, sent.at(-1)!.value], ['stay', false], 'and the plan holds again after the stop');
});

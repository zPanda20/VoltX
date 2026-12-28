import assert from 'node:assert/strict';
import { before, test } from 'node:test';
import { createRaceContext, initPhysics, step, Track, type Command, type Race, type RaceEvent, type RaceContext } from 'race-manager-3d-engine';
import { repairTime, whole } from '../rules/street/damage.ts';
import { wantsRepair } from '../rules/street/pits.ts';
import { forecast, planLaps, PLANS, wouldStop } from '../shared/street.ts';
import { street, type StreetCar, type StreetRace } from '../rules/street/index.ts';
import config from '../config/street.json' with { type: 'json' };
import { BatteryUse, CarCalls } from '../src/play/calls.ts';
import { dryLap, phases, phaseWords, planBars, raceBars } from '../src/play/chart.ts';
import { damageWords, entryCalls, newPlan, ordinal, planWords, standsFor } from '../src/play/choices.ts';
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

test('the plan goes in with the entry, and staying out holds from the grid and after a stop', () => {
  assert.deepEqual(entryCalls({ ...newPlan(), energy: 'late' }), { plan: 'late', aggression: 'balanced' });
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
  const words = (plan: 'even' | 'early' | 'late') => phaseWords(phases(planBars(planLaps(map, plan, 8))));
  assert.equal(words('early'), 'Attack laps 1 to 2, even laps 3 to 4, save laps 5 to 7, attack lap 8');
  assert.equal(words('late'), 'Save laps 1 to 3, even laps 4 to 5, attack laps 6 to 8');
  assert.equal(words('even'), 'Even laps 1 to 7, attack lap 8');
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
});

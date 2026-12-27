import assert from 'node:assert/strict';
import { before, test } from 'node:test';
import { createRaceContext, initPhysics, Track, type Command, type Race, type RaceContext } from 'race-manager-3d-engine';
import { repairTime, whole } from '../rules/street/damage.ts';
import { street, type StreetCar, type StreetRace } from '../rules/street/index.ts';
import config from '../config/street.json' with { type: 'json' };
import { BatteryPace, CarCalls, LEAN_WAITS } from '../src/play/calls.ts';
import { damageWords, entryCalls, newPlan, ordinal, planWords, standsFor } from '../src/play/choices.ts';
import { LiveRace } from '../src/race/live.ts';
import { standInSetup, standInTrack } from '../src/viewer/standIn.ts';

let ctx: RaceContext;
before(async () => {
  await initPhysics();
  ctx = createRaceContext(new Track(standInTrack), street);
});

/** A live race with calls for this car, moved on in frames as the page does. */
function playing(car: number, laps = 3, staysOut = false) {
  const live = new LiveRace(ctx, standInSetup(5, laps));
  const calls = new CarCalls(car, (command) => live.send(command), staysOut);
  live.onRefused = (command, reason) => calls.refused(command, reason, live.simulated);
  const run = (until: number, stop = () => false) => {
    while (live.simulated < until && !live.finished && !stop()) {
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

test('a hip check waits for a car alongside, then happens', () => {
  const { live, calls, run } = playing(7);
  const leans = () => live.buffer.events.filter((e) => e.type === 'lean' && e.cars[0] === 7).length;
  run(4);
  calls.toggleLean(live.simulated);
  run(5);
  assert.ok(calls.leaning, 'nobody may lean on the first lap: still waiting');
  assert.equal(calls.words(live.simulated), 'Waiting for a car alongside');
  assert.equal(leans(), 0);
  // Call after call until one lands.
  let called = 0;
  run(Infinity, () => {
    if (calls.words(live.simulated) === 'Leaning on them') return true;
    if (!calls.leaning) calls.toggleLean((called++, live.simulated));
    return false;
  });
  assert.equal(calls.words(live.simulated), 'Leaning on them', `called ${called} times`);
  assert.ok(leans() > 0, 'the race has seen it');
  calls.toggleLean(live.simulated);
  calls.toggleLean(live.simulated);
  assert.equal(calls.leaning, false, 'pressing it again calls it off');
});

test('a hip check that finds nobody is given up', () => {
  const calls: CarCalls = new CarCalls(3, (command) => calls.refused(structuredClone(command), 'nobody is alongside', 0));
  calls.toggleLean(0);
  for (let now = 0; now < LEAN_WAITS; now += 0.1) calls.update(now);
  assert.ok(calls.leaning);
  calls.update(LEAN_WAITS + 0.1);
  assert.equal(calls.leaning, false);
  assert.equal(calls.words(LEAN_WAITS + 0.2), 'Nobody came alongside');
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
  assert.deepEqual(entryCalls({ ...newPlan(), energy: 'late' }), { plan: 'late' });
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

test('how long the battery lasts comes from the last lap', () => {
  const pace = new BatteryPace();
  assert.equal(pace.update(1, -0.02), null, 'behind the line on the grid');
  for (let lap = 0; lap < 1; lap += 0.01) assert.equal(pace.update(1 - lap * 0.1, lap), null);
  assert.ok(Math.abs(pace.update(0.9, 1.001)! - 9) < 0.05);
  assert.equal(new BatteryPace().update(0.5, 4), null, 'after a jump there is nothing to go by');
});

test('the words', () => {
  assert.deepEqual([1, 2, 3, 4, 11, 12, 13, 21, 22, 24].map(ordinal), ['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '22nd', '24th']);
  assert.deepEqual([0.021, -0.034, 0.002].map(planWords), ['2% over plan', '3% under plan', 'On plan']);
});

test('damage in words, and the stop as long as the rules make it', () => {
  assert.equal(damageWords(whole()), '');
  const parts = { ...whole(), nose: 1 as const, coverFL: 2 as const, tail: 2 as const };
  assert.equal(damageWords(parts), 'Front left cover broken, tail broken, nose bent');
  assert.equal(damageWords(parts, true).split(',')[0], 'Puncture');
  for (const puncture of [false, true]) assert.equal(standsFor(parts, puncture), config.pit.stand + repairTime({ ext: { parts }, puncture } as never));
});

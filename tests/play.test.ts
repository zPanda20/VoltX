import assert from 'node:assert/strict';
import { before, test } from 'node:test';
import { createRaceContext, initPhysics, Track, type Command, type Race, type RaceEvent, type RaceContext } from 'race-manager-3d-engine';
import { repairTime, whole } from '../rules/street/damage.ts';
import { street, type StreetCar, type StreetRace } from '../rules/street/index.ts';
import config from '../config/street.json' with { type: 'json' };
import { BatteryPace, CarCalls, LEAN_WAITS } from '../src/play/calls.ts';
import { damageWords, entryCalls, newPlan, ordinal, planWords, standsFor } from '../src/play/choices.ts';
import { LiveRace } from '../src/race/live.ts';
import { standInSetup, standInTrack } from '../src/viewer/standIn.ts';
import { monaco } from '../tracks/index.ts';

let ctx: RaceContext;
/** A real track: a dive needs a heavy corner. */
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

test('what came of a dive, in words', () => {
  const over = (note: string, swap = false) => {
    const calls = new CarCalls(3, () => {});
    calls.callDive(1);
    if (swap) calls.toggleSwap(8);
    calls.happened({ type: 'dive-over', t: 9, tick: 540, cars: [3, 4], note }, 9);
    assert.equal(calls.dive, null);
    return calls.words(9);
  };
  assert.deepEqual(['gained', 'cost', 'held', 'off'].map((note) => over(note)), ['The dive got the place', 'The dive went wrong', 'The dive gained nothing', 'No chance came to dive']);
  assert.equal(over('off', true), 'Letting the teammate past');
});

test('news about another call shows while a hip check waits', () => {
  const calls = new CarCalls(3, () => {});
  calls.toggleLean(1);
  assert.equal(calls.words(1), 'Waiting for a car alongside');
  calls.callDive(2);
  calls.refused({ car: 3, type: 'dive', value: null }, 'nobody is close enough ahead', 2);
  assert.equal(calls.words(3), 'Nobody is close enough ahead');
  assert.equal(calls.words(8), 'Waiting for a car alongside');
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

test('a dive shows until the race says it is over, and what came of it', () => {
  const { live, calls, run, ext } = playing(9, 3, false, town);
  calls.callDive(live.simulated);
  run(1);
  assert.equal(calls.dive, null, 'not from the grid');
  assert.equal(calls.words(live.simulated), 'It can not dive now');
  let went = 0;
  run(Infinity, () => {
    const { dive } = ext();
    if (dive && !calls.dive) assert.fail('the race dives and the pit wall does not know');
    if (calls.dive === 'goes') {
      went++;
      return true;
    }
    if (!calls.dive && live.simulated > 60) calls.callDive(live.simulated);
    return false;
  });
  assert.equal(went, 1);
  run(Infinity, () => calls.dive === null);
  assert.match(calls.words(live.simulated), /^The dive (got the place|went wrong|gained nothing)$/);
  run(live.simulated + 1);
  assert.equal(ext().dive, null);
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
  // A car has one order at a time: the wall and the rules have to agree on which.
  const agree = () => assert.deepEqual([front.calls.dive !== null, front.calls.swapping], [front.ext().dive !== null, front.ext().swap !== null]);
  front.calls.callDive(front.live.simulated);
  front.run(front.live.simulated + 0.2);
  agree();
  if (!front.calls.swapping) front.calls.toggleSwap(front.live.simulated);
  front.run(front.live.simulated + 0.2);
  agree();

  const done = new CarCalls(3, () => {});
  done.toggleSwap(5);
  done.happened({ type: 'swap-over', t: 9, cars: [4, 5], note: 'done' } as unknown as RaceEvent, 9);
  assert.ok(done.swapping, "another team's order");
  done.happened({ type: 'swap-over', t: 9, cars: [3, 5], note: 'done' } as unknown as RaceEvent, 9);
  assert.equal(done.words(9), 'The teammate is past');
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
  assert.equal(damageWords(parts), 'Tail and front left cover broken, nose bent');
  assert.equal(damageWords(parts, true).split(',')[0], 'Puncture');
  const all = { nose: 2, coverFL: 2, coverFR: 2, coverRL: 2, coverRR: 2, tail: 2 } as const;
  assert.equal(damageWords(all, true), 'Puncture, nose, tail and all covers broken');
  assert.equal(damageWords({ ...all, coverRL: 1, coverRR: 1 }), 'Nose, tail and front covers broken, rear covers bent');
  assert.equal(damageWords({ ...whole(), coverFL: 1, coverRR: 1 }), 'Two covers bent');
  assert.equal(damageWords({ ...whole(), coverFR: 1, coverRR: 1 }), 'Right covers bent');
  for (const puncture of [false, true]) assert.equal(standsFor(parts, puncture), config.pit.stand + repairTime({ ext: { parts }, puncture } as never));
});

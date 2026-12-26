import assert from 'node:assert/strict';
import { before, test } from 'node:test';
import { createRace, createRaceContext, initPhysics, step, Track, type RaceEvent } from 'race-manager-3d-engine';
import config from '../config/street.json' with { type: 'json' };
import { gridOf, groupsOf, lapsOf, nextSession, qualify, qualifying, timedStandings, type EventSetup, type QualifyingLap } from '../rules/street/qualifying.ts';
import { GRID, standInSetup } from '../src/viewer/standIn.ts';
import { tempelhof } from '../tracks/index.ts';

const { groups: GROUPS, shootout: SHOOTOUT, gap, outLaps } = config.qualifying;
const event = (seed: number): EventSetup => ({ seed, laps: 3, entries: standInSetup(seed, 3).entries });
let track: Track;
before(async () => {
  await initPhysics();
  track = new Track(tempelhof);
});

test('a weekend is the groups, the shootout with the quickest last, and the race on the grid they made', () => {
  const { sessions, race } = qualify(track, event(3));
  assert.deepEqual(sessions.map(({ session }) => session.kind), [...Array.from({ length: GROUPS }, () => 'group'), 'shootout']);
  const groups = sessions.slice(0, GROUPS);
  assert.deepEqual(groups.flatMap(({ session }) => session.entries).sort((a, b) => a - b), Array.from({ length: GRID }, (_, i) => i), 'every car is in one group');
  for (const { session, laps } of sessions) {
    assert.equal(session.rules, 'qualifying');
    assert.equal(session.setup.laps, outLaps + 1);
    const times = laps.map((lap) => lap.time ?? Infinity);
    assert.deepEqual(times, [...times].sort((a, b) => a - b), 'quickest first');
    for (const time of times) if (time !== Infinity) assert.ok(time > 50 && time < 100, `a lap of ${time} s`);
  }
  const fromGroups = gridOf(groups.map(({ laps }) => laps), null);
  const shootout = sessions[GROUPS]!;
  assert.deepEqual(shootout.session.entries, fromGroups.slice(0, SHOOTOUT).map((lap) => lap.entry).reverse());
  assert.deepEqual(shootout.session.before!.map((lap) => lap.entry), shootout.session.entries);

  assert.equal(race.kind, 'race');
  assert.equal(race.rules, 'street');
  assert.equal(race.setup.laps, 3);
  assert.deepEqual(race.entries.slice(0, SHOOTOUT), shootout.laps.map((lap) => lap.entry), 'the shootout sets the first rows');
  assert.deepEqual(race.entries.slice(SHOOTOUT), fromGroups.slice(SHOOTOUT).map((lap) => lap.entry), 'the groups set the rest');
  assert.deepEqual(race.setup.entries.map((entry) => entry.driver.id), race.entries.map((i) => event(3).entries[i]!.driver.id));
  assert.equal(nextSession(event(3), [...sessions.map(({ laps }) => laps), []]), null, 'nothing comes after the race');

  assert.deepEqual(qualify(track, event(3)).race.entries, race.entries, 'the same seed gives the same grid');
  assert.notDeepEqual(qualify(track, event(4)).race.entries, race.entries);
  // Not simply the order of the drivers' ratings, which the stand-in grid was.
  assert.notDeepEqual(race.entries, Array.from({ length: GRID }, (_, i) => i));
});

test('in a group the cars leave one after the other, drive an out lap and one timed lap, and the order can be read at any time', () => {
  const session = nextSession(event(5), [])!;
  assert.equal(session.kind, 'group');
  const race = createRace(createRaceContext(track, qualifying), session.setup, { frames: 'none' });
  const events: RaceEvent[] = [];
  const progress = (car: number) => race.cars[car]!.progress;
  const standings = () => timedStandings(events, race.cars.length, race.t, race.lapLength, progress);
  step(race);
  assert.ok(standings().every((line) => line.state === 'waiting' && line.lap === null));
  let sawBoth = false;
  while (!race.finished && race.tick < 60 * 1800) {
    events.push(...step(race).events);
    for (const car of race.cars) if (!car.ext.timed.out) assert.ok(car.v < 0.5, 'a car that waits stands still');
    const states = new Set(standings().map((line) => line.state));
    sawBoth ||= states.has('out') && states.has('timed');
  }
  assert.ok(sawBoth, 'at some time one car is on its out lap and another on its timed lap');
  const out = events.filter((e) => e.type === 'out');
  assert.deepEqual(out.map((e) => e.cars[0]), [0, 1, 2, 3, 4, 5]);
  out.forEach((e, i) => assert.ok(Math.abs(e.t - race.startTime - i * gap) < 0.1, `car ${i} left at ${e.t}`));
  // No lap more than the two: a car is finished as it sets its time, and the time is the engine's own for that lap.
  for (const timed of events.filter((e) => e.type === 'lap-time')) {
    const finish = events.find((e) => e.type === 'finish' && e.cars[0] === timed.cars[0]);
    assert.ok(finish && Math.abs(finish.t - timed.t) < 0.1, `car ${timed.cars[0]}: lap-time at ${timed.t}, finish at ${finish?.t}`);
    // The engine counts in whole steps, these rules count back to the line.
    assert.ok(Math.abs(race.cars[timed.cars[0]!]!.lapTimes[outLaps]! - timed.value!) < 0.02, `car ${timed.cars[0]}: ${timed.value}`);
  }
  // A car that breaks down is shown as stopped.
  const broken = [...events, { t: race.t, tick: race.tick, type: 'failure', cars: [9], note: 'retired' }];
  assert.equal(timedStandings(broken, 10, race.t, race.lapLength, () => 0).find((line) => line.car === 9)!.state, 'stopped');
  const laps = lapsOf(session, events);
  assert.ok(laps.filter((lap) => lap.time !== null).length >= 5, 'nearly everyone sets a time');
  const final = standings();
  assert.deepEqual(final.map((line) => session.entries[line.car]), laps.map((lap) => lap.entry));
  assert.equal(final[0]!.gap, 0);
  assert.ok(final[1]!.gap! >= 0);
  for (const line of final) assert.equal(line.state, line.lap === null ? line.state : 'done');
  assert.equal(race.cars[0]!.ext.energy, 1, 'no energy is counted');
});

test('cars without a lap go to the back, and without two laps there is no shootout', () => {
  const groups = groupsOf(event(9));
  assert.equal(groups.length, GROUPS);
  assert.ok(groups.every((group) => group.length === GRID / GROUPS));
  const laps = (times: (i: number) => number | null): QualifyingLap[][] => groups.map((group, g) => group.map((entry, i) => ({ entry, time: times(g * 10 + i) })));
  const some = laps((i) => (i % 10 === 0 ? null : 60 + i / 100));
  const grid = gridOf(some, null);
  assert.ok(grid.slice(-GROUPS).every((lap) => lap.time === null));
  assert.equal(nextSession(event(9), some)!.kind, 'shootout');
  // A car that sets no time in the shootout stays ahead of those that weren't in it.
  const shot = nextSession(event(9), some)!.entries.map((entry, i) => ({ entry, time: i === 2 ? null : 59 + i }));
  const after = gridOf(some, shot);
  assert.equal(after[SHOOTOUT - 1]!.entry, shot[2]!.entry);
  assert.equal(nextSession(event(9), laps((i) => (i === 0 ? 60 : null)))!.kind, 'race');
  assert.equal(nextSession(event(9), laps(() => null))!.kind, 'race');
});

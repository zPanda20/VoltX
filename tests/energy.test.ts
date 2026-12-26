import assert from 'node:assert/strict';
import { before, test } from 'node:test';
import { createRace, createRaceContext, initPhysics, raceResults, step, Track, type Car, type Race, type RaceContext } from 'race-manager-3d-engine';
import config from '../config/street.json' with { type: 'json' };
import { rolling, toPassing } from '../rules/street/energy.ts';
import { street, type StreetCar, type StreetRace } from '../rules/street/index.ts';
import { GRID, standInSetup } from '../src/viewer/standIn.ts';
import { monaco } from '../tracks/index.ts';

const LAPS = 3;
let ctx: RaceContext;
before(async () => {
  await initPhysics();
  ctx = createRaceContext(new Track(monaco), street);
});

type StreetRun = Race<StreetCar, StreetRace>;
const start = (seed: number): StreetRun => createRace(ctx, standInSetup(seed, LAPS), { frames: 'none' });
/** Drives until `done`, or for half an hour at most. */
function drive(race: StreetRun, done: (race: StreetRun) => boolean): StreetRun {
  while (!done(race) && !race.finished && race.tick < 60 * 1800) step(race);
  return race;
}

test('flat out the battery does not reach the flag, and lifting does', () => {
  const race = start(1);
  step(race);
  const { battery, lap, shares } = race.state.energy!;
  assert.ok(lap * LAPS > battery * 1.3, 'flat out it is empty well before the end');
  for (let i = 1; i < shares.length; i++) assert.ok(shares[i]! <= shares[i - 1]!, 'a longer lift never costs more');
  assert.ok(shares.at(-1)! * lap * LAPS < battery, 'even without a tow');
});

test('everyone gets home, and the winner has little left', () => {
  const race = drive(start(2), () => false);
  assert.ok(race.finished);
  assert.ok(race.cars.filter((c) => c.ext.empty).length <= GRID * 0.05);
  const { energy } = raceResults(race)[0]!.extra as { energy: number };
  assert.ok(energy >= 0 && energy < 0.06, `the winner has ${energy} left`);
});

test('a car in a tow rolls on for longer', () => {
  const race = drive(start(1), (race) => race.cars[0]!.v > 30);
  const car = race.cars[0]!;
  const behind = (tow: number) => rolling({ ...car, ext: { ...car.ext, tow } } as Car<StreetCar>);
  assert.ok(behind(1) > behind(0) && behind(1) < car.v + 0.2);
});

test('drivers spend by their plan', () => {
  const race = drive(start(3), (race) => race.cars[0]!.progress > race.lapLength * LAPS * 0.6);
  const left = (plan: string) => {
    const cars = race.cars.filter((c) => c.ext.plan === plan);
    return cars.reduce((sum, c) => sum + c.ext.energy, 0) / cars.length;
  };
  assert.ok(left('early') < left('even') && left('even') < left('late'));
});

test('a car without energy crawls, says so once, and may be passed anywhere', () => {
  const race = drive(start(1), (race) => race.t > 40);
  const car = race.cars[5]!;
  car.ext.energy = 1e-6;
  let told = 0;
  const until = race.t + 20;
  while (race.t < until) told += step(race).events.filter((e) => e.type === 'empty' && e.cars[0] === car.idx).length;
  assert.equal(told, 1);
  assert.ok(car.v <= 8.5, `it still does ${car.v} m/s`);
  assert.ok(street.mayPass!(race, race.cars[0]!, car));
});

test('before the finale a pass takes a heavy braking zone and energy to spare', () => {
  const race = drive(start(1), (race) => race.cars[0]!.lap >= 1);
  const [car, other] = [race.cars[0]!, race.cars[1]!];
  const L = race.lapLength;
  const at = (s: number, spare: number) => ({ ...car, path: 'main', s, progress: L, ext: { ...car.ext, energy: 0.5 + spare } }) as Car<StreetCar>;
  const them = { ...other, state: 'drive', ext: { ...other.ext, energy: 0.5, empty: false } } as Car<StreetCar>;
  const places = Array.from({ length: Math.floor(L / 10) }, (_, i) => i * 10);
  const near = places.find((s) => toPassing(race, at(s, 0)) < config.energy.passFrom)!;
  const far = places.find((s) => toPassing(race, at(s, 0)) > config.energy.passFrom)!;
  assert.ok(street.mayPass!(race, at(near, 0.05), them));
  assert.ok(!street.mayPass!(race, at(near, 0), them), 'nothing to spare');
  assert.ok(!street.mayPass!(race, at(far, 0.05), them), 'no corner to do it into');
});

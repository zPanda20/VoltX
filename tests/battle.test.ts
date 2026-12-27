import assert from 'node:assert/strict';
import { before, test } from 'node:test';
import { createRace, createRaceContext, initPhysics, step, Track, type Race, type RaceContext } from 'race-manager-3d-engine';
import config from '../config/street.json' with { type: 'json' };
import { street, type StreetCar, type StreetRace } from '../rules/street/index.ts';
import { standInSetup } from '../src/viewer/standIn.ts';
import { tempelhof } from '../tracks/index.ts';
import { PARC } from '../tracks/parc.ts';

type StreetRun = Race<StreetCar, StreetRace>;
let ctx: RaceContext;
before(async () => {
  await initPhysics();
  ctx = createRaceContext(new Track(tempelhof), street);
});

/** Races from the lights for this many seconds. `each` sees every step after the lights. */
function away(seed: number, seconds: number, each?: (race: StreetRun) => void, on = ctx): StreetRun {
  const race: StreetRun = createRace(on, standInSetup(seed, 3), { frames: 'none' });
  while (race.t < race.startTime + seconds) {
    step(race);
    if (race.t > race.startTime) each?.(race);
  }
  return race;
}

const mean = (list: number[]) => list.reduce((sum, n) => sum + n, 0) / list.length;

test('cars get away differently, and a good launch is worth places by the first corners', () => {
  const good: number[] = [];
  const bad: number[] = [];
  let moved = 0;
  const SEEDS = 20;
  for (let seed = 1; seed <= SEEDS; seed++) {
    const race = away(seed, 10);
    // How far a car has got 3 s after the lights says how it left: reaction and launch together. Read from the draw itself.
    const leaving = race.cars.map((car) => car.launch - car.reaction);
    const order = [...race.cars].sort((a, b) => leaving[b.idx]! - leaving[a.idx]!);
    // Entry order is grid order.
    const gained = (car: (typeof race.cars)[number]) => car.idx - race.positionOf(car.idx);
    good.push(...order.slice(0, 6).map(gained));
    bad.push(...order.slice(-6).map(gained));
    moved += race.cars.filter((car) => gained(car) !== 0).length;
  }
  assert.ok(mean(good) > mean(bad) + 1, `the best six starters gained ${mean(good)} places, the worst six ${mean(bad)}`);
  // Before, two cars in 24 had changed places by now.
  assert.ok(moved / SEEDS >= 8, `${moved / SEEDS} cars a race are out of their grid place after 10 s`);
});

test('side by side, each car keeps to its own part of the road, and the start breaks nothing much', () => {
  const half = (race: StreetRun, car: StreetRun['cars'][number]) => race.pathOf(car).halfAt(car.s);
  let pairs = 0;
  let close = 0;
  let broken = 0;
  let retired = 0;
  // One start may break five cars and the next five none, so it takes a good many to say.
  const SEEDS = 24;
  for (let seed = 1; seed <= SEEDS; seed++) {
    const race = away(seed, 25, (race) => {
      for (const car of race.cars) {
        if (car.state !== 'drive' || car.ext.battle.foe < 0 || car.ext.slide) continue;
        assert.ok(Math.abs(car.d) <= half(race, car) + 0.05, `car ${car.idx} is ${car.d} m across a road of ${half(race, car)} at ${race.t} s`);
        const foe = race.cars[car.ext.battle.foe]!;
        pairs++;
        // Bodies overlapping across the road while level along it: one has driven into the other's part.
        if (Math.abs(foe.d - car.d) < config.vehicle.width - 0.25 && Math.abs(foe.s - car.s) < config.vehicle.length - 0.5 && !car.ext.leaning && !foe.ext.leaning) close++;
      }
    });
    broken += race.cars.filter((car) => Object.values(car.ext.parts).some((part) => part === 2)).length;
    retired += race.cars.filter((car) => car.state === 'retired').length;
  }
  assert.ok(pairs > 10_000, `${pairs} looks at a car with another beside it`);
  assert.ok(close / pairs < 0.01, `${close} of ${pairs} times the two were in each other's part of the road`);
  assert.ok(retired / SEEDS <= 0.5 && broken / SEEDS <= 1.5, `${retired / SEEDS} cars out and ${broken / SEEDS} with a part broken off, a start`);
});

test('a driver too far back to have a claim to the bend comes off the power and tucks in; one that is level stays beside', () => {
  let backedOut = 0;
  let stayed = 0;
  away(3, 25, (race) => {
    for (const car of race.cars) {
      const { foe, behind } = car.ext.battle;
      if (foe < 0 || car.state !== 'drive' || race.t < race.startTime + config.energy.opening) continue;
      if (car.ext.rolls && behind > config.battle.beaten) backedOut++;
      if (!car.ext.rolls && behind <= config.battle.beaten) stayed++;
    }
  });
  assert.ok(backedOut > 0 && stayed > 0, JSON.stringify({ backedOut, stayed }));
});

test('the same start comes out the same on a circuit of Parc Fermé too', () => {
  const on = createRaceContext(new Track(PARC.marrakesh!.def), street);
  const places = (race: StreetRun) => race.cars.map((car) => `${race.positionOf(car.idx)}:${car.d.toFixed(6)}`).join(' ');
  assert.equal(places(away(5, 20, undefined, on)), places(away(5, 20, undefined, on)));
});

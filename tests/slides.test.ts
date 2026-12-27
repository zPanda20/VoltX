import assert from 'node:assert/strict';
import { before, test } from 'node:test';
import { createRace, createRaceContext, dmath, initPhysics, step, Track, type Race, type RaceContext, type RaceEvent, type RulesPlugin } from 'race-manager-3d-engine';
import config from '../config/street.json' with { type: 'json' };
import { street, type StreetCar, type StreetRace } from '../rules/street/index.ts';
import { nextSession, qualifying } from '../rules/street/qualifying.ts';
import { closing } from '../rules/street/lean.ts';
import { hardness, shoved } from '../rules/street/slides.ts';
import { standInSetup } from '../src/viewer/standIn.ts';
import { monaco } from '../tracks/index.ts';

type StreetRun = Race<StreetCar, StreetRace>;
const { slides, lean } = config;
const calm: RulesPlugin<StreetCar, StreetRace> = { ...street, knobs: { ...street.knobs, mistakeRate: 0, failureRate: 0, lapVariation: 0 } };
let ctx: RaceContext;
before(async () => {
  await initPhysics();
  ctx = createRaceContext(new Track(monaco), calm);
});

/** One car, pushed this hard to the right at speed on the first lap. */
function push(force: number, seed = 1) {
  const setup = standInSetup(seed, 2);
  const race = createRace(ctx, { ...setup, entries: setup.entries.slice(0, 1) }, { frames: 'none' }) as StreetRun;
  const car = race.cars[0]!;
  while (race.t < 20 || car.v < 35) step(race);
  const [t, v] = [race.t, car.v];
  shoved(race, car, 1, force, lean.loss, lean.knock);
  let angle = 0;
  let after = 0;
  const events: RaceEvent[] = [];
  while (race.t < t + 4) {
    events.push(...step(race).events);
    if (car.state === 'drive' && Math.abs(car.drift) > Math.abs(angle)) [angle, after] = [car.drift, race.t - t];
  }
  return { race, car, angle, after, v, events, spun: events.some((e) => e.type === 'spin') };
}

test('the harder the hip check, the further the tail steps out, and it shows at once', () => {
  const degrees = [slides.soft, (slides.soft + slides.hard) / 2, slides.hard].map((force) => {
    const { angle, after } = push(force);
    assert.ok(angle > 0, 'pushed to the right the tail goes right, so the nose points left');
    assert.ok(after < 0.6, `the most after ${after} s`);
    return (angle * 180) / Math.PI;
  });
  assert.ok(degrees[0]! < 7 && degrees[0]! < degrees[1]! && degrees[1]! < degrees[2]! && degrees[2]! > 15, degrees.join(', '));
});

test('two cars side by side round the hairpin at a steady gap are no hit, and one that moves over is', () => {
  const race = createRace(ctx, standInSetup(1, 2), { frames: 'none' }) as StreetRun;
  const [car, other] = [race.cars[0]!, race.cars[1]!];
  const path = race.pathOf(car);
  const tightest = path.ks.reduce((best, k, i) => (Math.abs(k) > Math.abs(path.ks[best]!) ? i : best), 0);
  assert.ok(Math.abs(path.ks[tightest]!) > 1 / 25, 'a hairpin');
  // One is 3 m further round than the other, and both keep to their lane.
  const s = (tightest / path.ks.length) * path.length;
  while (!(car.s >= s - 1 && car.s < s + 2)) step(race);
  const turn = 3 * path.ks[tightest]!;
  Object.assign(other, { tx: Math.cos(turn) * car.tx - Math.sin(turn) * car.tz, tz: Math.sin(turn) * car.tx + Math.cos(turn) * car.tz });
  for (const c of [car, other]) Object.assign(c, { v: 15, vx: 15 * c.tx, vz: 15 * c.tz, dDot: 0 });
  assert.equal(Math.abs(closing(car, other, 2)), 0);
  assert.equal(hardness(closing(car, other, 2)), 0);
  car.dDot = 2;
  assert.equal(closing(car, other, 2), 2);
  assert.equal(closing(car, other, -2), -2);
});

test('the tail of a caught slide stays out of the wall', () => {
  let caught = 0;
  for (let seed = 1; seed <= 12; seed++) {
    const { race, car } = push(slides.soft, seed);
    // Again, now from right beside the wall it is pushed at.
    while (car.d < race.pathOf(car).halfAt(car.s) - 2.2 && race.t < 200) {
      car.d += 0.02;
      step(race);
    }
    const t = race.t;
    shoved(race, car, 1, slides.hard, lean.loss, lean.knock);
    while (race.t < t + 1.5) {
      step(race);
      if (car.state !== 'drive') break;
      const out = dmath.sin(car.yaw) * -car.tz + dmath.cos(car.yaw) * car.tx;
      const corner = Math.abs(car.d) + (config.vehicle.length / 2) * Math.abs(out) + (config.vehicle.width / 2) * Math.sqrt(1 - out * out);
      assert.ok(corner < race.pathOf(car).halfAt(car.s) + 0.35, `seed ${seed}: ${corner - race.pathOf(car).halfAt(car.s)} m past the edge`);
    }
    if (car.state === 'drive') caught++;
  }
  assert.ok(caught >= 6, `${caught} of 12`);
});

test('a lean never ends in a spin; a big hit is mostly caught, and now and then is not', () => {
  const spins = (force: number) => Array.from({ length: 40 }, (_, i) => push(force, i + 1)).filter(({ spun }) => spun).length;
  assert.equal(spins(slides.hard - 0.1), 0);
  const lost = spins(slides.hard);
  assert.ok(lost >= 2 && lost <= 20, `${lost} of 40`);
});

test('a caught slide is over soon, and leaves the car driving on its line', () => {
  const { car, spun } = push(slides.hard - 0.1);
  assert.ok(!spun && car.state === 'drive' && car.ext.slide === null && Math.abs(car.drift) < 0.1);
});

test("a driver's mistake is a slide in the bend or a close look at the wall, also in qualifying, and nobody spins of it", () => {
  const often = { ...qualifying, knobs: { ...qualifying.knobs!, mistakeRate: 0.05 } };
  const session = nextSession({ seed: 2, laps: 2, entries: standInSetup(2, 2).entries }, [])!;
  const race = createRace(createRaceContext(new Track(monaco), often), session.setup, { frames: 'none' }) as StreetRun;
  let [mistakes, tails, walls] = [0, 0, 0];
  while (!race.finished && race.t < 1500) {
    for (const e of step(race).events) {
      if (e.type === 'mistake') mistakes++;
      assert.notEqual(e.type, 'spin');
    }
    for (const car of race.cars) {
      const { slide } = car.ext;
      if (!slide) continue;
      // Between the car's side and the wall.
      const gap = race.pathOf(car).halfAt(car.s) - Math.abs(car.d) - config.vehicle.width / 2;
      if (slide.edgeFrom !== null && gap < 0.7) walls++;
      if (slide.edgeFrom === null && Math.abs(car.drift) > 0.25) tails++;
    }
  }
  assert.ok(mistakes > 5 && tails > 0 && walls > 0, JSON.stringify({ mistakes, tails, walls }));
  assert.ok(config.qualifying.mistakeRate > config.knobs.mistakeRate);
});

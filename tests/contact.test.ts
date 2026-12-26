import assert from 'node:assert/strict';
import { before, test } from 'node:test';
import { createRace, createRaceContext, initPhysics, step, Track, type Race, type RaceContext, type RulesPlugin } from 'race-manager-3d-engine';
import { contact, packParts, repairTime, slowed, whole } from '../rules/street/damage.ts';
import { street, type StreetCar, type StreetRace } from '../rules/street/index.ts';
import { wantsRepair } from '../rules/street/pits.ts';
import { standInSetup } from '../src/viewer/standIn.ts';
import { monaco, tempelhof, tempelhofClockwise } from '../tracks/index.ts';

type StreetRun = Race<StreetCar, StreetRace>;
/** Nothing breaks or goes wrong by itself. */
const calm: RulesPlugin<StreetCar, StreetRace> = { ...street, knobs: { ...street.knobs, mistakeRate: 0, failureRate: 0, lapVariation: 0 } };
let ctx: RaceContext;
before(async () => {
  await initPhysics();
  ctx = createRaceContext(new Track(monaco), calm);
});
function start(cars: number, laps = 3, on = ctx): StreetRun {
  const setup = standInSetup(1, laps);
  return createRace(on, { ...setup, entries: setup.entries.slice(0, cars) }, { frames: 'none' });
}
function until(race: StreetRun, done: () => boolean, each?: (type: string, cars: number[], note?: string) => void): StreetRun {
  while (!done() && !race.finished && race.t < 1500) for (const e of step(race).events) each?.(e.type, e.cars, e.note);
  return race;
}

test('side knocks break nothing, and a hard hit from behind breaks the nose of one and the tail of the other', () => {
  const race = start(2);
  until(race, () => race.t > 30);
  const [front, back] = race.cars as [StreetRun['cars'][0], StreetRun['cars'][0]];
  // Put the second car right behind, then right beside the first.
  const place = (along: number, across: number) => {
    back.x = front.x + front.tx * along - front.tz * across;
    back.z = front.z + front.tz * along + front.tx * across;
    [back.tx, back.tz] = [front.tx, front.tz];
  };
  place(0, 1.8);
  for (let i = 0; i < 50; i++) contact(race, { hitter: back, victim: front, closing: 2.5, kind: 'side', punt: false, across: 1.8 });
  assert.deepEqual([front.ext.parts, back.ext.parts], [whole(), whole()]);
  place(-4.8, 0);
  contact(race, { hitter: back, victim: front, closing: 13, kind: 'rear', punt: false, across: 0 });
  assert.equal(back.ext.parts.nose, 2);
  assert.ok(front.ext.parts.tail > 0);
  assert.equal(front.ext.parts.nose, 0);
});

test('broken parts cost speed and time in the box, broken more than bent', () => {
  const bent = { ...whole(), nose: 1 as const };
  const broken = { ...whole(), nose: 2 as const, tail: 1 as const };
  assert.ok(slowed(whole()) === 0 && slowed(bent) > 0 && slowed(broken) > slowed(bent));
  assert.ok(repairTime(whole()) === 0 && repairTime(bent) > 0 && repairTime(broken) > repairTime(bent));
  // Two bits a part, nose lowest, tail highest.
  assert.equal(packParts(broken), 2 + 4 ** 5);

  const time = (parts: ReturnType<typeof whole>) => {
    const race = start(1, 2);
    until(race, () => race.cars[0]!.lap === 1);
    Object.assign(race.cars[0]!.ext, { parts, told: 'stay' });
    return until(race, () => false).t;
  };
  assert.ok(time(broken) > time(whole()) + 3);
});

test('a driver comes in when the repair pays, and stays out when it does not or when told to', () => {
  const race = start(1, 5);
  until(race, () => race.cars[0]!.lap === 1);
  const car = race.cars[0]!;
  assert.ok(!wantsRepair(race, car), 'nothing is broken');
  car.ext.parts.nose = 2;
  assert.ok(wantsRepair(race, car));
  car.ext.told = 'stay';
  assert.ok(!wantsRepair(race, car));
  car.ext.told = null;
  assert.ok(!wantsRepair(race, { ...car, lap: 4 }), 'it is nearly over');
  assert.ok(!wantsRepair(race, { ...car, ext: { ...car.ext, parts: { ...whole(), coverFL: 1 } } }), 'a bent cover is not worth it');
});

test('told to box, a car is repaired and goes on; all 24 at once on every track', () => {
  for (const def of [monaco, tempelhof, tempelhofClockwise]) {
    const race = start(24, 3, createRaceContext(new Track(def), calm));
    until(race, () => race.cars[0]!.lap === 1);
    for (const car of race.cars) {
      car.ext.parts.tail = 2;
      assert.equal(street.command!(race, car, { type: 'box', value: true, car: car.idx, tick: race.tick } as never), true);
    }
    until(race, () => false);
    assert.ok(race.finished);
    for (const car of race.cars) assert.ok(car.ext.stops > 0 || car.state === 'retired', `${def.name}: car ${car.idx} never stopped`);
    assert.ok(race.cars.every((c) => !c.parked || c.state === 'retired'));
  }
});

test('leaning needs a car alongside, and every try says how it ended', () => {
  const alone = start(1);
  until(alone, () => alone.t > 30);
  assert.equal(street.command!(alone, alone.cars[0]!, { type: 'lean', value: null, car: 0, tick: alone.tick } as never), 'nobody is alongside');
  const race = createRace<StreetCar, StreetRace>(createRaceContext(new Track(monaco), street), standInSetup(1, 3), { frames: 'none' });
  const ends: string[] = [];
  let tries = 0;
  until(race, () => false, (type, _cars, note) => {
    if (type === 'lean') tries++;
    if (type === 'lean-over') ends.push(note!);
  });
  const open = race.cars.filter((c) => c.ext.leaning).length;
  assert.ok(tries > 3, `${tries} tries`);
  assert.equal(ends.length + open, tries);
  assert.ok(ends.every((note) => ['gained', 'cost', 'held'].includes(note)));
});

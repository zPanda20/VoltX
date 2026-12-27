import assert from 'node:assert/strict';
import { before, test } from 'node:test';
import { createRace, createRaceContext, initPhysics, step, Track, type Race, type RaceContext, type RulesPlugin } from 'race-manager-3d-engine';
import config from '../config/street.json' with { type: 'json' };
import { damageFrom, PARTS as PIECES } from '../assets/cars/damage.ts';
import { contact, packParts, PARTS, partsSlow, repairTime, slowed, whole, type Parts } from '../rules/street/damage.ts';
import { street, type StreetCar, type StreetRace } from '../rules/street/index.ts';
import { wantsRepair } from '../rules/street/pits.ts';
import { standInSetup } from '../src/viewer/standIn.ts';
import { bern, monaco, tempelhof, tempelhofClockwise } from '../tracks/index.ts';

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
  assert.ok(partsSlow(whole()) === 0 && partsSlow(bent) > 0 && partsSlow(broken) > partsSlow(bent));
  const { ext, ...rest } = start(1).cars[0]!;
  const standing = (parts: Parts) => repairTime({ ...rest, ext: { ...ext, parts } } as StreetRun['cars'][0]);
  assert.ok(standing(whole()) === 0 && standing(bent) > 0 && standing(broken) > standing(bent));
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

test('the cars read the damage the way the rules write it', () => {
  assert.deepEqual(PIECES, PARTS);
  const parts: Parts = { nose: 1, coverFL: 2, coverFR: 0, coverRL: 1, coverRR: 2, tail: 1 };
  assert.deepEqual(damageFrom(packParts(parts)), parts);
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

test('a puncture is repaired in the box', () => {
  const race = start(1, 5);
  const car = race.cars[0]!;
  until(race, () => car.lap === 1);
  car.puncture = true;
  assert.ok(slowed(car) > 0.15 && repairTime(car) > 0);
  until(race, () => car.ext.stops > 0);
  assert.equal(car.ext.stops, 1);
  assert.ok(!car.puncture && slowed(car) === 0);
});

test('on every track, what a driver decides about a stop loses next to nothing against the better choice', (t) => {
  // Raced by a car on its own, which has no pack to catch up with.
  const { wonBack } = config.pit;
  config.pit.wonBack = 0;
  t.after(() => (config.pit.wonBack = wonBack));
  for (const def of [monaco, bern, tempelhof, tempelhofClockwise]) {
    const on = createRaceContext(new Track(def), calm);
    for (const [parts, puncture] of [[{ nose: 2 }, false], [{ tail: 2 }, false], [{ nose: 2, tail: 2 }, false], [{}, true]] as [Partial<Parts>, boolean][]) {
      for (const lap of [1, 3]) {
        const time = (told: 'box' | 'stay' | null) => {
          const race = start(1, 5, on);
          const car = race.cars[0]!;
          until(race, () => car.lap === lap);
          Object.assign(car.ext.parts, parts);
          Object.assign(car, { puncture });
          car.ext.told = told;
          return until(race, () => false).cars[0]!.finishTime;
        };
        const [own, best] = [time(null), Math.min(time('box'), time('stay'))];
        assert.ok(own < best + 2.5, `${def.name}, lap ${lap}, ${JSON.stringify(parts)}${puncture ? ' puncture' : ''}: ${own} against ${best} s`);
      }
    }
  }
});

test('with a pack to catch up with, drivers choose what won in full races', () => {
  // The better choice on average in 40 races of 24 cars, each run with and without the stop. Only cases with a clear winner.
  const measured = [
    [monaco, { nose: 2, tail: 1 }, 1, true],
    [monaco, { nose: 2 }, 1, true],
    [monaco, { nose: 2, tail: 1 }, 3, false],
    [tempelhof, { nose: 2, tail: 1 }, 2, false],
    [tempelhof, { nose: 2 }, 2, false],
    [bern, { nose: 2 }, 1, false],
    [bern, { nose: 2, tail: 1 }, 2, false],
  ] as const;
  for (const [def, parts, lap, stops] of measured) {
    const race = start(24, 5, createRaceContext(new Track(def), calm));
    const car = race.cars[11]!;
    // Shortly before the pit lane, where the driver decides.
    until(race, () => car.progress > (lap - 0.1) * race.lapLength);
    car.ext.parts = { ...whole(), ...parts };
    car.puncture = false;
    assert.equal(wantsRepair(race, car), stops, `${def.name}, lap ${lap}, ${JSON.stringify(parts)}`);
  }
});

test('told to box, a car is repaired and goes on; all 24 at once on every track', () => {
  for (const def of [monaco, bern, tempelhof, tempelhofClockwise]) {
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
  until(race, () => false, (type, cars, note) => {
    if (type === 'lean') {
      tries++;
      const [car, other] = cars.map((i) => race.cars[i]!) as [StreetRun['cars'][0], StreetRun['cars'][0]];
      // By itself a driver only tries it when the pass is stuck: the rule asks for a car that is behind and slower. The event comes a
      // step later, and beside another car in a tight bend the inside one gains more of the lap per metre driven: in that one step
      // it can come out up to 0.2 m ahead although it is the slower one (seen at Monaco). So 0.3 m; the speed says it is stuck.
      assert.ok(car.progress < other.progress + 0.3 && car.v < other.v + 0.5, `${car.v} against ${other.v} m/s`);
    }
    if (type === 'lean-over') ends.push(note!);
  });
  const open = race.cars.filter((c) => c.ext.leaning).length;
  assert.ok(tries > 3, `${tries} tries`);
  assert.equal(ends.length + open, tries);
  assert.ok(ends.every((note) => ['gained', 'cost', 'held'].includes(note)));
});

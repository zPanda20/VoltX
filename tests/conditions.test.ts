import assert from 'node:assert/strict';
import { before, describe, test } from 'node:test';
import { createRace, createRaceContext, initPhysics, raceChecksum, raceRecord, replayRace, step, Track, type Car, type Race, type RaceContext, type RaceEvent } from 'race-manager-3d-engine';
import config from '../config/street.json' with { type: 'json' };
import { drawn, forecastRain, neutral, punctureChance, tiresHold, type RainReport, type StreetConditions } from '../rules/street/conditions/index.ts';
import { drawRain, gripIn } from '../rules/street/conditions/rain.ts';
import { riskPuncture } from '../rules/street/conditions/punctures.ts';
import { breakPart, repairTime, whole } from '../rules/street/damage.ts';
import type { Zone } from '../rules/street/energy.ts';
import { cheapNow, choice, wouldStop } from '../rules/street/pits.ts';
import { street, type StreetCar, type StreetRace } from '../rules/street/index.ts';
import { nextSession, type QualifyingLap } from '../rules/street/qualifying.ts';
import { addressOf, conditionsIn, flagAt, flagWords, forecastWords, weatherAt, weatherWords } from '../src/race/conditions.ts';
import { standInSetup } from '../src/viewer/standIn.ts';
import { monaco, tempelhof, tempelhofClockwise } from '../tracks/index.ts';

type StreetRun = Race<StreetCar, StreetRace>;
let ctx: RaceContext;
before(async () => {
  await initPhysics();
  ctx = createRaceContext(new Track(monaco), street);
});

const { yellow, safety, rain, wear, punctures } = config.conditions;
const start = (seed: number, laps: number, conditions?: StreetConditions, on = ctx): StreetRun =>
  createRace(on, { ...standInSetup(seed, laps), ...(conditions && { conditions }) }, { frames: 'none' });
/** Drive until `done`, or to the end. `each` sees every step. */
function drive(race: StreetRun, done: (race: StreetRun) => boolean = () => false, each?: (events: RaceEvent[]) => void): StreetRun {
  while (!race.finished && !done(race)) {
    const { events } = step(race);
    each?.(events);
  }
  return race;
}
/** The first car on the lap that nothing has happened to, from this place in the order on. */
const someone = (race: StreetRun, from: number) => race.cars[race.order.slice(from).find((i) => race.cars[i]!.state === 'drive' && race.cars[i]!.path === 'main')!]!;

test('with everything off a race is the one it would be without conditions, and carries no trace of them', () => {
  const [without, off] = [start(5, 2), start(5, 2, { yellows: false, rain: 'dry', wear: false })];
  drive(without);
  drive(off);
  assert.equal(raceChecksum(off), raceChecksum(without));
  assert.ok(!JSON.stringify([without.state, without.cars.map((c) => c.ext)]).match(/conditions|wear/));
});

test('a race with everything on comes out the same again, and as a replay', () => {
  const all: StreetConditions = { yellows: true, rain: 'showers', wear: true };
  const race = start(9, 3, all);
  drive(race, (r) => r.t > 60);
  race.fail(someone(race, 12), 'retired');
  const again = start(9, 3, all);
  const plain = drive(start(9, 3, all));
  assert.equal(raceChecksum(drive(again)), raceChecksum(plain));
  assert.equal(raceChecksum(replayRace(ctx, JSON.parse(JSON.stringify(raceRecord(plain))))), raceChecksum(plain));
  race.dispose();
});

describe('full course yellow', () => {
  /** A race in which a car stops on the track after a minute. */
  function stopped(seed: number, laps = 5, on = ctx) {
    const race = start(seed, laps, { yellows: true }, on);
    drive(race, (r) => r.t > 60);
    assert.equal(race.state.conditions!.yellow!.now, null, 'this seed has a yellow of its own');
    const car = someone(race, 15);
    race.fail(car, 'retired');
    return { race, car };
  }

  test('a car that stops brings one out: warned, slow together, nobody passes, then green', () => {
    for (const seed of [1, 2, 4]) {
      const { race, car } = stopped(seed);
      const from = race.t;
      const said: RaceEvent[] = [];
      let order: number[] | null = null;
      let fastest = 0;
      let drops = 0;
      const speed = race.cars.map((c) => c.v);
      drive(race, () => said.some((e) => e.type === 'green'), (events) => {
        said.push(...events);
        const now = race.state.conditions!.yellow!.now;
        for (const c of race.cars) {
          if (neutral(race) && c.state === 'drive' && c.path === 'main' && !c.ext.slide) drops = Math.max(drops, speed[c.idx]! - c.v);
          speed[c.idx] = c.v;
        }
        if (!neutral(race) || race.t < now!.from + 10) return;
        for (const c of race.cars) if (c.path === 'main' && c.state === 'drive') fastest = Math.max(fastest, c.v);
        order ??= [...now!.order!];
        // Whoever goes to the pits or stops leaves the line; the others stay in it.
        order = order.filter((i) => now!.order!.includes(i));
        const places = order.filter((i) => race.cars[i]!.state === 'drive' && !race.cars[i]!.ext.empty).map((i) => race.cars[i]!.progress);
        for (let i = 1; i < places.length; i++) assert.ok(places[i]! < places[i - 1]! + config.vehicle.length, `seed ${seed}: a car has gone by at ${race.t} s`);
      });
      const yellowAt = said.find((e) => e.type === 'yellow')!;
      const ends = said.find((e) => e.type === 'yellow-ends')!;
      const green = said.find((e) => e.type === 'green')!;
      assert.deepEqual([yellowAt.cars, yellowAt.note], [[car.idx], 'stopped']);
      assert.ok(yellowAt.t - from >= yellow.reacts[0]! - 0.1 && yellowAt.t - from <= yellow.reacts[1]! + 0.1);
      assert.ok(green.t - ends.t > yellow.ends - 0.1 && green.t - yellowAt.t >= yellow.counts + yellow.lasts[0]! - 0.1);
      assert.ok(fastest <= yellow.speed + 0.3, `${fastest} m/s under the yellow`);
      // Slowing in the warning, together, keeps them from running into the queue.
      assert.ok(drops < 3, `a car loses ${drops} m/s at once`);
      const speeds = () => Math.max(...race.cars.map((c) => c.v));
      const until = race.t + 8;
      drive(race, (r) => r.t > until);
      assert.ok(speeds() > yellow.speed + 10, 'and they race again');
      race.dispose();
    }
  });

  test('a car that stops when the green is near keeps it yellow, and one after the green gets a yellow of its own', () => {
    for (const late of ['ending', 'just green'] as const) {
      const { race } = stopped(6);
      const said: string[] = [];
      const hear = (events: RaceEvent[]) => void said.push(...events.filter((e) => ['yellow', 'yellow-ends', 'green'].includes(e.type)).map((e) => e.type));
      const now = () => race.state.conditions!.yellow!.now;
      drive(race, () => now()?.told === (late === 'ending' ? 'ends' : 'green'), hear);
      const second = someone(race, 12);
      race.fail(second, 'retired');
      const at = race.t;
      let held = true;
      drive(race, (r) => r.t > at + yellow.lasts[0]!, (events) => {
        hear(events);
        if (race.t > at + yellow.reacts[1]! + yellow.counts + 0.1 || late === 'ending') held &&= neutral(race);
      });
      assert.ok(held, `${late}: they race while a car stands on the track`);
      drive(race, () => now() === null, hear);
      assert.deepEqual(said, late === 'ending' ? ['yellow', 'yellow-ends', 'yellow', 'yellow-ends', 'green'] : ['yellow', 'yellow-ends', 'green', 'yellow', 'yellow-ends', 'green']);
      race.dispose();
    }
  });

  test('a stop wins no places: a car in the pits is no faster than the others, and joins the line where it comes out', () => {
    // The pit lane at Tempelhof is a short cut.
    const short = createRaceContext(new Track(tempelhof), street);
    for (const [seed, on] of [[5004, ctx], [5004, short], [5005, short]] as const) {
      const { race } = stopped(seed, 5, on);
      const now = () => race.state.conditions!.yellow!.now!;
      drive(race, () => neutral(race));
      const car = someone(race, 8);
      const place = race.order.indexOf(car.idx);
      step(race, [{ car: car.idx, type: 'box', value: true }]);
      // For as long as the stop takes.
      let fastest = 0;
      const pits = () => {
        now().until = race.t + 30;
        if (neutral(race) && race.t > now().from + 10) fastest = Math.max(fastest, car.v);
      };
      drive(race, () => car.path === 'pit', pits);
      drive(race, () => car.path === 'main', pits);
      const out = race.t;
      drive(race, () => race.t > out + 8, pits);
      // Off the brakes into the lane it can be a little over.
      assert.ok(car.ext.stops === 1 && fastest <= yellow.speed + 1, `${fastest} m/s with a stop`);
      assert.ok(now().order!.includes(car.idx));
      assert.ok(race.order.indexOf(car.idx) >= place, `from place ${place + 1} to ${race.order.indexOf(car.idx) + 1}`);
      race.dispose();
    }
  });

  test('not in the pits, and not on the last lap', () => {
    for (const last of [true, false]) {
      const race = start(4, 2, { yellows: true });
      drive(race, (r) => (last ? Math.max(...r.cars.map((c) => c.progress)) > r.lapLength * 1.05 : r.t > 40));
      const before = race.state.conditions!.yellow!.seen.length;
      const car = someone(race, 20);
      if (!last) car.path = 'pit';
      race.fail(car, 'retired');
      const until = race.t + 12;
      let called = 0;
      drive(race, (r) => r.t > until, (events) => void (called += events.filter((e) => e.type === 'yellow' && e.cars[0] === car.idx).length));
      assert.equal(race.state.conditions!.yellow!.seen.length > before, true);
      assert.equal(called, 0);
      race.dispose();
    }
  });
});

describe('safety car', () => {
  test('the field closes up behind it in its order, and races on from there', () => {
    // It comes out for half of the cars that stop: this many seeds have both.
    const kinds = new Set<string>();
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const race = start(seed, 8, { yellows: true, safetyCar: true });
      drive(race, (r) => r.t > 200);
      race.fail(someone(race, 15), 'retired');
      drive(race, () => neutral(race));
      const now = race.state.conditions!.yellow!.now!;
      kinds.add(now.safety ? 'safety' : 'yellow');
      if (!now.safety) {
        race.dispose();
        continue;
      }
      const from = race.t;
      const places = () => now.order!.map((i) => race.cars[i]!).filter((c) => !c.ext.empty);
      drive(race, () => now.told === 'ends', () => {
        const cars = places();
        if (race.t < from + 10) return;
        assert.ok(now.safety!.at! > cars[0]!.progress + config.vehicle.length, `seed ${seed}: the leader is past the safety car`);
        for (let i = 1; i < cars.length; i++) assert.ok(cars[i]!.progress < cars[i - 1]!.progress + config.vehicle.length, `seed ${seed}: a car has gone by at ${race.t} s`);
      });
      const cars = places();
      const close = cars.filter((c, i) => i > 0 && cars[i - 1]!.progress - c.progress < safety.closedUp).length;
      assert.ok(close >= cars.length - 3, `seed ${seed}: only ${close} cars have closed up`);
      assert.ok(race.t - from < safety.longest + 1);
      drive(race, () => !neutral(race));
      const until = race.t + 10;
      // At any one moment the leader may be in a hairpin.
      let fastest = 0;
      drive(race, (r) => r.t > until, () => void (fastest = Math.max(fastest, race.cars[race.order[0]!]!.v)));
      assert.ok(fastest > safety.speed + 5);
      race.dispose();
    }
    assert.equal(kinds.size, 2);
  });

  /** A race in which a safety car has just come out for a stopped car. */
  function led(seed: number, on = ctx) {
    const race = start(seed, 8, { yellows: true, safetyCar: true }, on);
    drive(race, (r) => r.t > 200 && !r.state.conditions!.yellow!.now);
    const { share } = safety;
    safety.share = 1;
    race.fail(someone(race, 15), 'retired');
    drive(race, () => neutral(race));
    safety.share = share;
    assert.ok(race.state.conditions!.yellow!.now!.safety);
    return race;
  }

  test('a stop is not free: whoever was in the pits comes out behind the line, also when it is green by then', () => {
    // At Tempelhof the pit lane is a short cut: without this the leader comes out ahead of the safety car.
    const short = createRaceContext(new Track(tempelhof), street);
    for (const [seed, place] of [[1, 0], [2, 8], [5, 0]] as const) {
      const race = led(seed, short);
      const { yellow: state } = race.state.conditions!;
      const wait = race.t + 3;
      drive(race, () => race.t > wait);
      const car = race.cars[state!.now!.order![place]!]!;
      step(race, [{ car: car.idx, type: 'box', value: true }]);
      // However far it has to go to the pits: the track isn't clear before it is there.
      const { safety: out } = state!.now!;
      drive(race, () => car.path === 'pit', () => void (out!.cleared = Math.max(out!.cleared, race.t + 1)));
      assert.ok(neutral(race));
      const line = state!.now!.order!.map((i) => race.cars[i]!).filter((c) => c !== car);
      drive(race, () => car.path === 'main');
      assert.equal(car.ext.stops, 1);
      for (const c of line) if (race.racing(c) && c.path === 'main' && !c.ext.empty) assert.ok(c.progress > car.progress, `seed ${seed}: from place ${place + 1} it comes out ahead of car ${c.idx}`);
      drive(race, () => !car.parked && car.v > safety.speed / 2);
      race.dispose();
    }
  });

  test('nor when eight cars queue at the end of the pit lane, and those behind push', () => {
    const race = led(2, createRaceContext(new Track(tempelhof), street));
    const now = race.state.conditions!.yellow!.now!;
    const line = now.order!.map((i) => race.cars[i]!);
    const teams = [...new Set(line.map((c) => c.entry.driver.team))].slice(0, 4);
    const called = line.filter((c) => teams.includes(c.entry.driver.team));
    step(race, called.map((c) => ({ car: c.idx, type: 'box', value: true })));
    const until = race.t + 200;
    const held = new Set<Car>();
    let out = 0;
    drive(race, () => race.t > until, () => {
      // However far they have to go to the pits: the track isn't clear before the last of them is there.
      if (called.some((c) => race.racing(c) && c.path === 'main' && c.ext.stops === 0)) now.safety!.cleared = Math.max(now.safety!.cleared, race.t + 1);
      for (const car of called) {
        if (car.path === 'pit' && neutral(race)) held.add(car);
        if (car.path === 'pit' || !held.delete(car)) continue;
        out++;
        const early = race.cars.filter((c) => c.path === 'main' && race.racing(c) && !c.ext.empty && c.ext.stops === 0 && c.progress < car.progress);
        assert.equal(early.length, 0, `car ${car.idx} comes out ahead of ${early.length} cars of the line`);
      }
    });
    assert.ok(out >= 4, `only ${out} cars stopped`);
    race.dispose();
  });

  test('it never goes in before the track is clear, however long it has been out', () => {
    const race = led(1);
    const now = race.state.conditions!.yellow!.now!;
    now.safety!.cleared = now.from + safety.longest + 15;
    drive(race, () => now.told === 'ends');
    assert.ok(race.t >= now.safety!.cleared, `goes in ${now.safety!.cleared - race.t} s early`);
    race.dispose();
  });

  test('the same race again, and as a replay', () => {
    // In this race one car stops by itself after ten minutes.
    const plain = drive(start(22, 8, { yellows: true, safetyCar: true }));
    assert.equal(raceChecksum(replayRace(ctx, JSON.parse(JSON.stringify(raceRecord(plain))))), raceChecksum(plain));
  });
});

describe('rain', () => {
  test('dry, showers and wet are what they say, and any gives each its share', () => {
    const plans = (call: 'showers' | 'wet' | 'any') => Array.from({ length: 1000 }, (_, seed) => drawRain(call, (nth) => drawn(seed, 1, nth)));
    assert.equal(drawRain('dry', () => 0.5), null);
    for (const call of ['showers', 'wet'] as const) {
      for (const plan of plans(call)) {
        assert.ok(plan && plan.rain.every(([at, amount], i) => amount >= 0 && amount <= 1 && (i === 0 || at >= plan.rain[i - 1]![0])));
        assert.equal(call === 'wet', plan.rain.every(([, amount]) => amount > 0.3));
        assert.equal(call === 'wet', plan.counts > 0);
      }
    }
    const any = plans('any');
    const dry = any.filter((plan) => !plan).length / any.length;
    assert.ok(Math.abs(dry - rain.dryShare) < 0.05, `${dry} of the races stay dry`);
  });

  test('a wet road costs everyone grip and time, and teams hear the weather', () => {
    const lap = (conditions?: StreetConditions) => {
      const race = start(1, 3, conditions);
      const reports: RainReport[] = [];
      drive(race, (r) => r.cars.filter((c) => c.lapTimes.length > 1).length > 5, (events) => {
        for (const e of events) if (e.type === 'weather') reports.push(JSON.parse(e.note!));
      });
      const times = race.cars.flatMap((c) => c.lapTimes.slice(1, 2)).sort((a, b) => a - b);
      race.dispose();
      return { seconds: times[2]!, race, reports };
    };
    const [dry, wet] = [lap(), lap({ rain: 'wet' })];
    assert.ok(wet.seconds > dry.seconds * 1.04 && wet.seconds < dry.seconds * 1.2, `${dry.seconds} s dry, ${wet.seconds} s wet`);
    assert.ok(wet.race.cars.every((c) => c.grip.asphalt === wet.race.cars[0]!.grip.asphalt && c.grip.asphalt! < 0.95));
    assert.equal(dry.reports.length, 0);
    assert.ok(wet.reports.length > 0 && wet.reports[0]!.laps.length === 3 && wet.reports[0]!.water > 0.3);
    assert.ok(gripIn(0) === 1 && gripIn(1) < gripIn(0.5));
  });

  test('on a wet road every corner is as good to roll into as on a dry one, and the battery as short', () => {
    // Clockwise, Tempelhof has two corners so close together that each could be taken for the other.
    for (const on of [ctx, createRaceContext(new Track(tempelhofClockwise), street)]) {
      const energy = (conditions?: StreetConditions) => {
        const race = start(1, 20, conditions, on);
        drive(race, (r) => r.t > 1);
        const map = race.state.energy!;
        race.dispose();
        return map;
      };
      const [dry, wet] = [energy(), energy({ rain: 'wet' })];
      let known = 0;
      for (const zone of wet.zones) {
        const off = (z: Zone) => Math.abs(z.brake - zone.brake) + Math.abs(z.end - zone.end);
        const before = dry.zones.reduce((best, z) => (off(z) < off(best) ? z : best));
        if (off(before) > 40) continue;
        known++;
        assert.ok(Math.abs(zone.worth - before.worth) < 1e-9, `${zone.worth} at ${zone.brake} m, ${before.worth} on a dry road`);
      }
      assert.ok(known > dry.zones.length * 0.7, `${known} of ${dry.zones.length} corners`);
      assert.ok(wet.battery < dry.battery && Math.abs(wet.flat / dry.flat - 1) < 0.1, `${wet.flat} and ${dry.flat} batteries flat out`);
      // Whoever falls short makes up for it sooner, but only in a race that is wet all the way.
      assert.ok(wet.owes! > 1 && dry.owes === undefined && energy({ rain: 'showers' }).owes === undefined);
    }
  });

  test('the forecast is right about now and less sure of later', () => {
    const plan = { rain: [[0, 0], [0.5, 0], [0.6, 1]] as [number, number][], water: 0, counts: 0, drift: 0.25 };
    assert.ok(Math.abs(forecastRain(plan, 0.55, 0.55) - 0.5) < 1e-9);
    // Coming a quarter sooner than it will.
    assert.equal(forecastRain(plan, 0, 0.48), 1);
    assert.equal(forecastRain(plan, 0.45, 0.48), 0);
  });
});

describe('tire wear', () => {
  test('attacking wears tires faster than saving, and worn tires are slower', () => {
    const race = start(2, 4, { wear: true });
    step(race);
    const [hard, easy] = [race.cars.filter((_, i) => i % 4 === 0), race.cars.filter((_, i) => i % 4 === 1)];
    const orders = [...hard.map(({ idx }) => ({ car: idx, type: 'energy', value: 'attack' })), ...easy.map(({ idx }) => ({ car: idx, type: 'energy', value: 'save' }))];
    assert.deepEqual(step(race, orders).rejected, []);
    drive(race, (r) => r.t > 160);
    const mean = (cars: typeof hard) => cars.reduce((sum, c) => sum + (c.ext.wear! * race.lapLength) / Math.max(1, c.progress), 0) / cars.length;
    assert.ok(mean(hard) > mean(easy) * 1.3, `${mean(hard)} a lap attacking, ${mean(easy)} saving`);
    const held = (worn: number) => tiresHold({ ext: { wear: worn } } as StreetRun['cars'][0]);
    assert.equal(tiresHold({ ext: {} } as StreetRun['cars'][0]), 1);
    assert.ok(held(0) === 1 && held(1) === 1 - wear.loses && held(9) === held(wear.most));
    race.dispose();
  });
});

describe('punctures', () => {
  type C = StreetRun['cars'][0];
  /** The share of sets that go flat over this stretch of their life, in the rules' own steps. */
  function flats(from: number, to: number, hubs = 0): number {
    let [flat, sets] = [0, 0];
    for (let seed = 1; seed <= 60; seed++)
      for (let idx = 0; idx < 24; idx++) {
        const car = { idx, puncture: false, path: 'main', ext: { wear: from, risk: 0, hubs, stops: 0 } } as unknown as C;
        const race = { setup: { seed }, fail: (c: C) => (c.puncture = true) } as unknown as StreetRun;
        const steps = 100;
        for (let i = 0; i < steps; i++) {
          car.ext.wear! += (to - from) / steps;
          riskPuncture(race, car, (to - from) / steps);
        }
        sets++;
        if (car.puncture) flat++;
      }
    return flat / sets;
  }

  test('they start before a tire is worn out, and grow with the wear and with a bent hub', () => {
    const [fresh, middle, old, over] = [flats(0, punctures.from), flats(punctures.from, 0.8), flats(0.8, 1), flats(1, 1.2)];
    assert.ok(fresh > 0, 'bad luck happens on fresh tires too');
    // As much of the race each time.
    assert.ok(fresh / 3 < middle && middle < old && old < over, `${fresh / 3}, ${middle}, ${old}, ${over}`);
    assert.ok(flats(0.6, 1, 1) > 2 * flats(0.6, 1), 'a bent hub');
  });

  test('what drivers reckon with is what happens', () => {
    for (const [from, to, hubs] of [[0, 1, 0], [0.5, 1, 0], [0.8, 1.2, 0], [0.3, 1, 2]] as const) {
      const [sum, real] = [punctureChance(from, hubs, to - from), flats(from, to, hubs)];
      assert.ok(Math.abs(sum - real) < 0.03, `from ${from} to ${to}, hubs ${hubs}: ${sum} against ${real}`);
    }
  });

  test('knocks on a wheel cover bend some hubs, only where tires wear, and a stop puts it all right', () => {
    const race = start(4, 4, { wear: true });
    drive(race, (r) => r.t > 30);
    let events = 0;
    for (const car of race.cars) {
      breakPart(race, car, 'nose', 2);
      assert.ok(!car.ext.hubs, 'not from a knock on the nose');
      breakPart(race, car, 'coverRR', 2);
      if (car.ext.hubs) events++;
    }
    assert.ok(events > 12 && events < 24, `${events} of 24`);
    const car = race.cars.find((c) => c.ext.hubs && c.path === 'main' && race.racing(c))!;
    assert.equal(car.ext.hubs as number, 0b1000);
    const whole2 = { ...car, ext: { ...car.ext, hubs: 0 as number } } as C;
    assert.equal(repairTime(car) - repairTime(whole2), config.damage.hub);
    // A hub makes staying out dearer.
    assert.ok(choice(race, car).stay > choice(race, whole2).stay);
    step(race, [{ car: car.idx, type: 'box', value: true }]);
    drive(race, () => car.ext.stops === 1);
    assert.ok(car.ext.stops === 1 && !(car.ext.hubs as number) && car.ext.risk! < 0.001 && !car.puncture);
    race.dispose();

    const without = start(4, 2);
    step(without);
    for (const c of without.cars) breakPart(without, c, 'coverRR', 2);
    assert.ok(without.cars.every((c) => !('hubs' in c.ext) && !('risk' in c.ext)));
    without.dispose();
  });
});

describe('stops', () => {
  /** A race in which this car is `before` metres from the pit entry on lap `lap`, and a yellow is called when asked. */
  function near(place: number, before: number, lap = 3, conditions: StreetConditions = { yellows: true, safetyCar: true }) {
    const race = start(4, 8, conditions);
    const way = race.track.branch('pit')!.out.mainS;
    let car: StreetRun['cars'][0];
    drive(race, (r) => {
      car = r.cars[r.order[place]!]!;
      return car.lap === lap && car.path === 'main' && car.state === 'drive' && car.s > way - before && car.s < way;
    });
    const { yellow: state } = race.state.conditions!;
    const call = (safetyCar = false) => {
      const calm = race.t + yellow.lasts[0]! + yellow.counts;
      state!.now = { calledAt: race.t, from: race.t + yellow.counts, until: safetyCar ? 1e9 : calm, car: 0, why: 'stopped', told: 'nothing', order: null, inPits: {}, ...(safetyCar && { safety: { at: null, v: 0, cleared: calm } }) };
      step(race);
    };
    return { race, car: car!, call };
  }

  test('a stop is cheaper under a yellow, unless the green comes first, and behind a safety car it costs the leader most', () => {
    const { race, car, call } = near(0, 200);
    const last = race.cars[race.order.findLast((i) => race.cars[i]!.path === 'main' && race.racing(race.cars[i]!))!]!;
    const usual = choice(race, car).stop;
    assert.equal(choice(race, last).stop, usual);
    call();
    const cheap = choice(race, car).stop;
    assert.ok(cheap > 0 && cheap < usual * 0.7, `${cheap} s against ${usual}`);
    // Half a lap from the pits it will be green again.
    assert.ok(choice(race, { ...car, s: car.s - race.lapLength / 2 }).stop > usual * 0.95);
    call(true);
    const [first, back] = [choice(race, car).stop, choice(race, { ...car, idx: last.idx }).stop];
    assert.ok(first > back + 5 && first <= usual, `${first} s for the leader, ${back} for the last`);
    race.dispose();
  });

  test('a driver with a teammate in the box counts what is left of that stop, and that never makes a stop look cheaper', () => {
    const { race, car, call } = near(12, 200);
    const mate = race.cars.find((c) => c !== car && c.entry.driver.team === car.entry.driver.team)!;
    // The teammate stands in its box, with this many seconds to go.
    const boxed = <T>(stop: number, asks: () => T): T => {
      const was = { path: mate.path, s: mate.s, stop: mate.ext.stop };
      Object.assign(mate, { path: 'pit', s: 100 });
      mate.ext.stop = stop;
      const answer = asks();
      Object.assign(mate, { path: was.path, s: was.s });
      mate.ext.stop = was.stop;
      return answer;
    };
    const costs = () => choice(race, car).stop;
    assert.equal(boxed(60, costs), costs(), 'without a yellow nothing changes');
    for (const safetyCar of [false, true]) {
      call(safetyCar);
      // Its teammate is in the lane, done with its stop: from there it can't go by, wherever it was in the line.
      const alone = boxed(0, costs);
      // Gone before this car gets there, or not.
      assert.equal(boxed(5, costs), alone);
      assert.ok(boxed(60, costs) > alone + 5, `${boxed(60, costs)} s against ${alone}`);
    }
    // A teammate just ahead on its way in, also when it has stopped before.
    call();
    const alone = costs();
    Object.assign(mate, { path: 'main', state: 'drive', s: car.s + 20, lap: car.lap, branch: 'pit', branchLap: car.lap });
    mate.ext.parts = { ...whole(), nose: 2, tail: 2 };
    const costsBehind = [null, 0, -0.01].map((stop) => {
      mate.ext.stop = stop;
      return costs();
    });
    assert.ok(costsBehind[0]! > alone + 2, `${costsBehind[0]} s against ${alone}`);
    assert.deepEqual(costsBehind, [costsBehind[0], costsBehind[0], costsBehind[0]]);
    Object.assign(mate, { branch: 'main', branchLap: -1 });

    // A compulsory stop, from every place in the line: the wait is on the bill, not on the price it is compared with.
    race.state.series = { stop: { kind: 'boost', from: car.lap, to: car.lap + 1 } } as StreetRace['series'];
    // Everyone has one, or the race stumbles when another car comes to the pit entry.
    for (const each of race.cars) each.ext.series = { stop: { at: car.lap + 1, made: null, serves: false, charge: 'medium' } } as StreetCar['series'];
    let cheap = 0;
    for (const safetyCar of [false, true]) {
      call(safetyCar);
      for (const idx of race.order.filter((i) => race.cars[i]!.path === 'main' && i !== mate.idx)) {
        const there = { ...car, idx };
        const alone = boxed(0, () => cheapNow(race, there));
        if (alone) cheap++;
        assert.ok(alone || !boxed(25, () => cheapNow(race, there)), `car ${idx} comes in because its teammate is there`);
      }
      assert.ok(!boxed(60, () => cheapNow(race, car)));
    }
    assert.ok(cheap > 0);
    race.dispose();
  });

  test('damage that is not worth a stop is worth one under a yellow, also for a driver who has just decided to go round again', () => {
    for (const comes of [true, false]) {
      const { race, car, call } = near(12, 180);
      car.ext.parts = { ...whole(), nose: 1, tail: 1 };
      assert.equal(car.branchDecided.pit, car.lap, 'it has decided');
      assert.ok(!wouldStop(race, car));
      if (comes) call();
      const { lap } = car;
      drive(race, () => car.path === 'pit' || car.lap > lap);
      assert.equal(car.path, comes ? 'pit' : 'main');
      race.dispose();
    }
  });

  test('every stop puts on new tires while the car is mended, and drivers count them in', () => {
    const { race, car } = near(12, 400, 3, { yellows: true, wear: true });
    const { wear: worn, parts } = car.ext;
    assert.ok(worn! > 0.2);
    const stay = choice(race, car).stay;
    car.ext.wear = 0;
    assert.ok(choice(race, car).stay < stay - 0.3);
    Object.assign(car.ext, { wear: worn, parts: { ...parts, nose: 0, tail: 0 } });
    step(race, [{ car: car.idx, type: 'box', value: true }]);
    drive(race, () => car.ext.stop !== null);
    assert.ok(car.ext.stop! > config.pit.stand + wear.change - 0.1);
    drive(race, () => car.ext.stops === 1);
    assert.ok(car.ext.wear < 0.01);
    race.dispose();
  });
});

test('in a weekend only the race has them', () => {
  const event = { seed: 1, laps: 2, entries: standInSetup(1, 2).entries, conditions: { rain: 'wet' as const } };
  const laps: QualifyingLap[][] = [];
  for (let session = nextSession(event, laps)!; session.kind !== 'race'; session = nextSession(event, laps)!) {
    assert.ok(!('conditions' in session.setup));
    laps.push(session.entries.map((entry) => ({ entry, time: 90 + entry })));
  }
  assert.deepEqual((nextSession(event, laps)!.setup as { conditions?: StreetConditions }).conditions, { rain: 'wet' });
  assert.ok(!('conditions' in nextSession({ ...event, conditions: undefined }, laps)!.setup));
});

test('the page reads the yellow, the weather and the address', () => {
  const at = (t: number, type: string, value?: number, note?: string) => ({ t, tick: t * 60, type, cars: [], value, note }) as RaceEvent;
  const events = [at(10, 'yellow', 4, 'stopped'), at(40, 'yellow-ends', 4), at(44, 'green')];
  const flag = (t: number) => {
    const now = flagAt(events, t);
    return now && flagWords(now);
  };
  assert.deepEqual([flag(9), flag(10.5), flag(20), flag(42.5), flag(44)], [null, 'Full course yellow in 4', 'Full course yellow', 'Green in 2', null]);

  const report = (rain: number, water: number, ...laps: number[]): RainReport => ({ rain, water, laps: laps.map((amount, i) => ({ lap: i + 3, rain: amount })) });
  assert.equal(weatherAt(events, 50), null);
  assert.deepEqual(weatherAt([at(0, 'weather', 0, JSON.stringify(report(0, 0, 0))), at(9, 'weather', 1, JSON.stringify(report(1, 1, 1)))], 8), report(0, 0, 0));
  assert.deepEqual([weatherWords(report(0, 0)), weatherWords(report(0.5, 0.2)), weatherWords(report(0, 0.6))], ['Dry track', 'Rain, damp track', 'Wet track']);
  assert.deepEqual([weatherWords(report(0, 0), true), weatherWords(report(0.5, 0.2), true)], ['Dry', 'Rain, damp']);
  assert.equal(forecastWords(report(0, 0, 0, 0, 0.4, 0)), 'Rain expected around lap 5');
  assert.equal(forecastWords(report(0.6, 0.5, 0.6, 0.5, 0)), 'Rain expected to stop around lap 5');
  assert.deepEqual([forecastWords(report(0, 0, 0, 0)), forecastWords(report(1, 1, 1, 1))], ['No rain expected', 'Rain expected to the flag']);

  assert.equal(conditionsIn(new URLSearchParams('rain=dry&yellows=0&track=bern')), undefined);
  assert.equal(conditionsIn(new URLSearchParams('rain=hail')), undefined);
  const all: StreetConditions = { yellows: true, rain: 'wet', wear: true };
  assert.deepEqual(conditionsIn(new URLSearchParams(addressOf(all))), all);
  assert.deepEqual(conditionsIn(new URLSearchParams('yellows=safety')), { yellows: true, safetyCar: true });
  assert.equal(addressOf({ yellows: true, safetyCar: true }).yellows, 'safety');
  assert.equal(flagWords(flagAt([...events.slice(0, 1), at(10, 'safety-car', 4)], 20)!), 'Safety car');
  assert.deepEqual(addressOf({ rain: 'dry' }), { yellows: '', rain: '', wear: '' });
});

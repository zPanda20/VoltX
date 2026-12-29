import assert from 'node:assert/strict';
import { before, test } from 'node:test';
import { createRace, createRaceContext, initPhysics, raceChecksum, raceRecord, raceResults, replayRace, step, Track, type Car, type Race, type RaceContext, type RulesPlugin } from 'race-manager-3d-engine';
import config from '../config/street.json' with { type: 'json' };
import { partsSlow } from '../rules/street/damage.ts';
import { driving, PLANS, pull, rolling, toPassing } from '../rules/street/energy.ts';
import { street, type StreetCar, type StreetRace } from '../rules/street/index.ts';
import { qualify } from '../rules/street/qualifying.ts';
import { GRID, standInSetup } from '../src/viewer/standIn.ts';
import { monaco, tempelhof, tempelhofClockwise } from '../tracks/index.ts';

const LAPS = 3;
let ctx: RaceContext;
before(async () => {
  await initPhysics();
  ctx = createRaceContext(new Track(monaco), street);
});

type StreetRun = Race<StreetCar, StreetRace>;
const start = (seed: number): StreetRun => createRace(ctx, standInSetup(seed, LAPS), { frames: 'none' });
/** Drives until `done`, or for half an hour at most. */
function drive(race: StreetRun, done: (race: StreetRun) => boolean, each?: (type: string, cars: number[]) => void): StreetRun {
  while (!done(race) && !race.finished && race.tick < 60 * 1800) for (const e of step(race).events) each?.(e.type, e.cars);
  return race;
}

test('flat out the battery does not reach the flag, and lifting does', () => {
  const race = start(1);
  step(race);
  const { battery, lap, shares } = race.state.energy!;
  // How far it falls short is Luke's choice (2026-12-27): enough that the pack races for the tow.
  assert.ok(lap * LAPS > battery * 1.2, 'flat out it is empty well before the end');
  for (let i = 1; i < shares.length; i++) assert.ok(shares[i]! <= shares[i - 1]!, 'a longer lift never costs more');
  assert.ok(shares.at(-1)! * lap * LAPS < battery, 'even without a tow');
});

test('the battery is the share of a real one for the distance, so a short race is saved for like a long one', () => {
  const need = (laps: number) => {
    const race = createRace(ctx, standInSetup(1, laps), { frames: 'none' });
    step(race);
    return race.state.energy!;
  };
  const [short, long] = [need(4), need(30)];
  assert.ok(Math.abs(long.battery / short.battery - 30 / 4) < 1e-9, 'the battery grows with the distance');
  assert.ok(Math.abs(long.flat - short.flat) < 1e-9 && Math.abs(long.saving - short.saving) < 1e-9, 'and the share to save stays the same');
  // 30 laps of Monaco are a full race: the whole battery, in the paper car's kilowatt-hours.
  const kwh = (long.battery * config.vehicle.mass * config.energy.thirst) / 3.6e6;
  assert.ok(Math.abs(kwh - config.energy.usable) < 0.5, `a full race has ${kwh} kWh`);
});

test('a lap in the race takes from the battery what the lap on paper says', () => {
  const kept = { ...config.energy };
  // Nobody lifts: flat out, as the paper lap is driven.
  Object.assign(config.energy, { leastLift: 0, finaleLift: 0, longestLift: 0, ease: 0 });
  try {
    const setup = standInSetup(1, 5);
    const race: StreetRun = createRace(ctx, { ...setup, entries: [setup.entries[4]!] }, { frames: 'none' });
    const car = race.cars[0]!;
    // The first lap round has the start in it.
    drive(race, () => car.lap >= 2);
    const before = car.ext.energy;
    drive(race, () => car.lap >= 3);
    const { battery, lap } = race.state.energy!;
    const used = ((before - car.ext.energy) * battery) / car.ext.uses;
    assert.ok(Math.abs(used / lap - 1) < 0.03, `the race takes ${used / lap} of the paper lap`);
  } finally {
    Object.assign(config.energy, kept);
  }
});

test('a clean qualifying lap at Monaco takes 1:28.5 to 1:30.9', () => {
  // Luke's target, 2026-12-27: flat out, on the motor's qualifying power.
  const { sessions } = qualify(new Track(monaco), { seed: 1, laps: LAPS, entries: standInSetup(1, LAPS).entries });
  const laps = sessions[0]!.laps.map((lap) => lap.time).filter((time): time is number => time !== null);
  assert.ok(laps.length >= 4);
  const quickest = Math.min(...laps);
  assert.ok(quickest >= 88.5 && quickest <= 90.9, `the quickest lap of the first group is ${quickest} s`);
  // The middle of the group as well: a lap with a mistake may be slower.
  const middle = laps.sort((x, y) => x - y)[laps.length >> 1]!;
  assert.ok(middle <= 90.9, `the middle lap is ${middle} s`);
});

test('everyone gets home, and the winner has little left', () => {
  const race = drive(start(2), () => false);
  assert.ok(race.finished);
  assert.ok(race.cars.filter((c) => c.ext.empty).length <= GRID * 0.05);
  const { energy } = raceResults(race)[0]!.extra as { energy: number };
  assert.ok(energy >= 0 && energy < 0.06, `the winner has ${energy} left`);
});

test('everyone drives at full power, and a tow is worth speed', () => {
  const race = drive(start(1), (race) => race.cars[0]!.v > 40);
  const car = race.cars[0]!;
  const with_ = (tow: number) => driving({ ...car, ext: { ...car.ext, tow } } as Car<StreetCar>);
  assert.ok(with_(1) > with_(0) && with_(0) > car.v, 'more pull in a tow, and some in clean air');
  // Flat out the leader of a race reaches the speed of a car alone, not a share of it.
  let top = 0;
  const flat = drive(start(3), (race) => {
    const lead = race.cars[race.order[0]!]!;
    top = Math.max(top, lead.v);
    return race.t > race.startTime + 60;
  });
  // Where the motor and the air are even in clean air: no street has the straight for it, but the leader gets most of the way.
  let most = 0;
  while (pull(most, 0) > 0) most++;
  assert.ok(flat.t > 0 && top > 0.7 * most, `the leader reached ${top} m/s of ${most}`);
});

test('a car in a tow rolls on for longer', () => {
  const race = drive(start(1), (race) => race.cars[0]!.v > 30);
  const car = race.cars[0]!;
  const behind = (tow: number) => rolling({ ...car, ext: { ...car.ext, tow } } as Car<StreetCar>);
  assert.ok(behind(1) > behind(0) && behind(1) < car.v + 0.2);
});

test('drivers spend by their plan', () => {
  // Over three laps the plans have hardly parted by halfway.
  const laps = 5;
  // Every car gets each of the plans in turn on the same day: its form that day counts as much as the plan, so it has to cancel out.
  // Halfway is when the leader gets there: car 0 may have retired, and then the race would run to the flag.
  const cars = [1, 2, 3, 4].flatMap((seed) =>
    PLANS.flatMap((_, turn) => {
      const setup = standInSetup(seed, laps);
      setup.entries.forEach((entry, i) => (entry.calls = { plan: PLANS[(i + turn) % PLANS.length]! }));
      const race: StreetRun = createRace(ctx, setup, { frames: 'none' });
      return drive(race, () => Math.max(...race.cars.map((c) => c.progress)) > race.lapLength * laps * 0.5).cars.filter((c) => c.state === 'drive');
    }),
  );
  const left = (plan: string) => {
    const these = cars.filter((c) => c.ext.plan === plan);
    return these.reduce((sum, c) => sum + c.ext.energy, 0) / these.length;
  };
  assert.ok(left('early') < left('even') && left('even') < left('late'), `left: early ${left('early')}, even ${left('even')}, late ${left('late')}`);
});

test('a car without energy crawls, says so once, and may be passed anywhere', () => {
  const race = drive(start(1), (race) => race.t > 40);
  const car = race.cars[5]!;
  car.ext.energy = 1e-6;
  let told = 0;
  const watch = (done: () => boolean) => drive(race, done, (type, cars) => void (type === 'empty' && cars[0] === car.idx && told++));
  watch(() => car.ext.empty);
  const from = race.t;
  // It rolls until it has slowed down, and one stretch of Monaco goes downhill.
  watch(() => car.v <= 8.1 || race.t > from + 120);
  assert.equal(told, 1);
  assert.ok(car.v <= 8.1, `it still does ${car.v} m/s`);
  assert.ok(street.mayPass!(race, race.cars[0]!, car));
});

test('before the finale a pass takes a heavy braking zone and energy to spare', () => {
  const race = drive(start(1), (race) => race.cars[0]!.lap >= 1 && race.t > race.startTime + config.energy.opening);
  const [car, other] = [race.cars[0]!, race.cars[1]!];
  const L = race.lapLength;
  const at = (s: number, spare: number) => ({ ...car, path: 'main', s, progress: L, ext: { ...car.ext, spare } }) as Car<StreetCar>;
  const them = { ...other, state: 'drive', ext: { ...other.ext, spare: 0, empty: false } } as Car<StreetCar>;
  const places = Array.from({ length: Math.floor(L / 10) }, (_, i) => i * 10);
  const near = places.find((s) => toPassing(race, at(s, 0)) < config.energy.passFrom)!;
  const far = places.find((s) => toPassing(race, at(s, 0)) > config.energy.passFrom)!;
  assert.ok(street.mayPass!(race, at(near, 0.05), them));
  // The tow pulls a car alongside, so one that is a little worse off than the car ahead still goes (`passSpare` is below zero). Far worse off it stays.
  assert.ok(!street.mayPass!(race, at(near, config.energy.passSpare - 0.01), them), 'too far behind the other');
  assert.ok(!street.mayPass!(race, at(far, 0.05), them), 'no corner to do it into');
  // Off the grid nobody has saved anything yet, and everyone races for places (Luke, 2026-12-27).
  race.t = race.startTime + 1;
  assert.ok(street.mayPass!(race, at(far, -0.05), them), 'on the run to the first corners anyone goes');
});

test('the rules never slow a car harder than rolling does', () => {
  let looked = 0;
  let knocked = 0;
  const dived = new Set<object>();
  // Asked at every car and step of a race: the speed the engine wants for the corner, and what the rules make of it.
  const watched: RulesPlugin<StreetCar, StreetRace> = {
    ...street,
    drive(race, car, target) {
      const corner = target.v;
      street.drive!(race, car, target);
      if (car.finished) return;
      looked++;
      // Knocked by a lean, a driver brakes to catch the car. No other slide may.
      const { slide } = car.ext;
      if (slide?.hit && race.t >= slide.slowsFrom && race.t < slide.slowsTo) {
        assert.ok(slide.loss <= config.lean.loss * 1.3, `car ${car.idx} brakes by ${slide.loss} after a hit`);
        return void knocked++;
      }
      // Its own mistake costs a share of what the corner allows. So does a dive that doesn't come off, which costs more.
      if (slide && car.ext.dive?.sticks === false) dived.add(slide);
      const scrubs = slide && !slide.hit ? 1 - slide.loss : 1;
      assert.ok(scrubs >= 1 - (slide && dived.has(slide) ? config.dive.loss : config.knobs.mistakeSpeedLoss), `car ${car.idx} loses ${slide?.loss} of its speed by a mistake`);
      // Beside another car, the inside of a bend is the tighter way round: that is the corner's doing.
      const { cornerLeast, cornerMost } = config.battle;
      assert.ok(cornerLeast >= 0.85 && cornerMost <= 1.15 && car.ext.battle.corner >= cornerLeast && car.ext.battle.corner <= cornerMost, `car ${car.idx} takes the bend at ${car.ext.battle.corner} of its speed`);
      assert.ok(target.v >= Math.min(corner * (1 - partsSlow(car.ext.parts)) * scrubs * car.ext.battle.corner, rolling(car)) - 1e-9 || car.path === 'pit', `car ${car.idx} at ${race.t} s: ${car.v} to ${target.v} m/s`);
    },
  };
  const race = createRace<StreetCar, StreetRace>(createRaceContext(new Track(monaco), watched), standInSetup(7, LAPS), { frames: 'none' });
  drive(race, () => false);
  assert.ok(race.finished && looked > 100_000 && knocked < looked / 50, `${knocked} of ${looked} looks at a car that was knocked`);
});

test('the same race at Monaco comes out the same, also as a replay', () => {
  const race = drive(start(77), () => false);
  assert.equal(raceChecksum(drive(start(77), () => false)), raceChecksum(race));
  assert.equal(raceChecksum(replayRace(ctx, JSON.parse(JSON.stringify(raceRecord(race))))), raceChecksum(race));
});

test('off the grid the field gets up to speed and races side by side into the first corners, both ways round Tempelhof', () => {
  for (const def of [tempelhof, tempelhofClockwise]) {
    const on = createRaceContext(new Track(def), street);
    const speeds: number[] = [];
    const beside: number[] = [];
    const later: number[] = [];
    for (const seed of [1, 2, 3]) {
      const race: StreetRun = createRace(on, standInSetup(seed, LAPS), { frames: 'none' });
      drive(race, (race) => {
        const t = race.t - race.startTime;
        if (t <= 0 || race.tick % 6) return false;
        const fighting = race.cars.filter((car) => car.ext.battle.left + car.ext.battle.right > 0).length;
        // Until Luke asked for battles (2026-12-27) the two columns had folded into one line by now.
        if (t > 6 && t < config.energy.opening) beside.push(fighting);
        if (t > 30) later.push(fighting);
        for (const car of race.cars) if (car.state === 'drive') speeds.push(car.v);
        return t > 40;
      });
    }
    const mean = (list: number[]) => list.reduce((sum, n) => sum + n, 0) / list.length;
    // Before the lift was held to speed it was 52 and 56 km/h.
    assert.ok(mean(speeds) * 3.6 > 68, `${def.id}: ${mean(speeds) * 3.6} km/h`);
    assert.ok(mean(beside) >= 10, `${def.id}: ${mean(beside)} cars side by side on the run to the first corners`);
    // And it sorts itself out: the field does not stay two wide.
    assert.ok(mean(later) < mean(beside) / 2, `${def.id}: still ${mean(later)} side by side after half a minute`);
  }
});

// Luke, 2026-12-27, on the card "Pick how much a car's battery luck on the day may differ": a spread of 5%, with which a lucky
// car no longer gains places from the back, and this is marked as not met. With 10% it held, and 9 to 11% of the cars ran dry.
test('a car that is easy on the battery today gains places, wherever it starts', { todo: 'not met with a spread of 5%, by Luke\'s choice' }, () => {
  // The same races twice: once as drawn, once with the form of every car turned round.
  const gained = (turned: boolean) => {
    let thrifty = 0;
    let thirsty = 0;
    for (const seed of [11, 12, 13, 14]) {
      const race = start(seed);
      if (turned) for (const car of race.cars) car.ext.uses = 2 - car.ext.uses;
      const uses = race.cars.map((car) => car.ext.uses);
      assert.ok(uses.every((u) => u >= 1 - config.energy.form && u <= 1 + config.energy.form));
      drive(race, () => false);
      for (const car of race.cars) {
        if (!car.finished) continue;
        const places = car.idx - race.positionOf(car.idx);
        if (uses[car.idx]! < 1 - config.energy.form / 2) thrifty += places;
        if (uses[car.idx]! > 1 + config.energy.form / 2) thirsty += places;
      }
    }
    return thrifty - thirsty;
  };
  assert.ok(gained(false) > 20, `as drawn: ${gained(false)} places`);
  assert.ok(gained(true) > 20, `turned round: ${gained(true)} places`);
});

/** Car 8 on the grid, told what to do at the start of these laps. */
const TOLD = 7;
/** What a call does is held on this distance; the race itself is longer (`config.race.laps`), and has a test of its own. */
const CALLED = 8;
const SEEDS = [21, 22, 23, 24];

/** Race with these calls to car TOLD. `early` is its place at half distance, `emptyAt` the laps it had done when the battery was empty (0: never), `passes` the steps in which it went for a pass before the finale. */
function withCalls(seed: number, laps: number, calls: [number, string][]): Called {
  // Several tests ask for the same race.
  const key = JSON.stringify([seed, laps, calls]);
  const known = called.get(key) ?? raceWithCalls(seed, laps, calls);
  called.set(key, known);
  return known;
}
interface Called {
  race: StreetRun;
  early: number;
  emptyAt: number;
  passes: number;
  /** In the battery `keepFor` laps before the flag: from there a saver spends what it has saved. */
  kept: number;
}
const called = new Map<string, Called>();
function raceWithCalls(seed: number, laps: number, calls: [number, string][]): Called {
  const race: StreetRun = createRace(ctx, standInSetup(seed, laps), { frames: 'none' });
  const todo = [...calls];
  const car = race.cars[TOLD]!;
  let [early, emptyAt, passes, kept] = [-1, 0, 0, -1];
  while (!race.finished && race.tick < 60 * 1800) {
    const due = todo.length > 0 && race.t >= race.startTime && car.progress >= (todo[0]![0] - 1) * race.lapLength;
    const { rejected } = step(race, due ? [{ car: TOLD, type: 'energy', value: todo.shift()![1] }] : []);
    assert.deepEqual(rejected, []);
    if (early < 0 && car.progress >= (laps / 2) * race.lapLength) early = race.positionOf(TOLD);
    if (kept < 0 && car.progress >= (laps - config.energy.keepFor) * race.lapLength) kept = car.ext.energy;
    if (car.ext.empty && emptyAt === 0) emptyAt = car.progress / race.lapLength;
    // Steps in which it is out to pass a car that is racing, before the finale.
    const ahead = race.cars[car.ext.behind];
    if (car.ext.attacks && car.passSide === 0 && ahead?.state === 'drive' && !ahead.ext.empty && car.progress < (laps - config.energy.finale) * race.lapLength) passes++;
  }
  return { race, early, emptyAt, passes, kept };
}

test('a team chooses the plan, and no call is the same as hold', () => {
  const setup = standInSetup(5, LAPS);
  const drawn = createRace(ctx, setup, { frames: 'none' }) as StreetRun;
  const other = drawn.cars[TOLD]!.ext.plan === 'late' ? 'early' : 'late';
  setup.entries[TOLD]!.calls = { plan: other };
  const chosen = createRace(ctx, setup, { frames: 'none' }) as StreetRun;
  chosen.cars.forEach((car, i) => assert.equal(car.ext.plan, i === TOLD ? other : drawn.cars[i]!.ext.plan));
  assert.equal(chosen.cars[TOLD]!.ext.uses, drawn.cars[TOLD]!.ext.uses, 'the other draws stay as they were');

  assert.equal(raceChecksum(withCalls(5, LAPS, [[1, 'hold']]).race), raceChecksum(drive(start(5), () => false)));
  const race = start(5);
  step(race);
  assert.equal(street.command!(race, race.cars[TOLD]!, { type: 'energy', value: 'faster', car: TOLD, tick: race.tick } as never), 'save, hold or attack');
  assert.equal(race.cars[TOLD]!.ext.call, 'hold');
});

test('save keeps energy and stays in the tow; attack gains places fast and empties the battery', () => {
  const LONG = CALLED;
  let [heldPasses, savedPasses, heldEarly, attackedEarly, empty] = [0, 0, 0, 0, 0];
  const saved: number[] = [];
  const spent: number[] = [];
  // One car's place swings a lot from race to race: two more than the other tests.
  const seeds = [...SEEDS, 25, 26];
  for (const seed of seeds) {
    const hold = withCalls(seed, LONG, []);
    const save = withCalls(seed, LONG, [[1, 'save']]);
    const attack = withCalls(seed, LONG, [[1, 'attack']]);
    savedPasses += save.passes;
    heldPasses += hold.passes;
    heldEarly += hold.early;
    attackedEarly += attack.early;
    // A car that broke down keeps what it had, and one that came in lost its tow.
    const whole = ({ race }: Called) => race.cars[TOLD]!.state === 'drive' && race.cars[TOLD]!.ext.stops === 0;
    if (whole(hold) && whole(save)) saved.push(save.kept - hold.kept);
    if (whole(hold) && whole(attack)) spent.push(hold.kept - attack.kept);
    if (attack.emptyAt > 0) empty++;
    assert.ok(attack.emptyAt === 0 || attack.emptyAt > LONG / 2, `attacking all race lasts past half distance, not ${attack.emptyAt} laps`);
  }
  const sum = (list: number[]) => list.reduce((a, b) => a + b, 0);
  assert.ok(saved.length >= 2 && spent.length >= 2, 'races to compare');
  assert.ok(sum(saved) > 0.04 && sum(spent) > 0, `more in the battery than holding: ${saved}, less when attacking: ${spent}`);
  assert.ok(attackedEarly < heldEarly, `places at half distance: attack ${attackedEarly}, hold ${heldEarly}`);
  assert.ok(empty >= seeds.length / 2, `attacking all race emptied the battery in ${empty} of ${seeds.length} races`);
  // Saving all race costs 0.8 to 2.6 places on average (100 races a layout, docs/street-rules.md), but one car's finish swings by
  // far more than that from race to race, so a few races cannot show it. What can be shown: a saver stays in the tow.
  // The few steps a saver has are the end of a move past a car in trouble.
  assert.ok(savedPasses * 100 < heldPasses, `steps out to pass before the finale: saving ${savedPasses}, holding ${heldPasses}`);
});

test('attacking on saved energy in the finale does not flicker', () => {
  for (const seed of SEEDS) {
    const race = createRace(ctx, standInSetup(seed, CALLED), { frames: 'none' });
    const car = race.cars[TOLD]!;
    let [was, turns] = [false, 0];
    while (!race.finished && !car.finished && race.racing(car)) {
      const call = race.tick === 1200 ? 'save' : car.lap === 5 && car.ext.call === 'save' ? 'attack' : null;
      step(race, call ? [{ car: TOLD, type: 'energy', value: call }] : []);
      if (car.ext.onAttack !== was) turns++;
      was = car.ext.onAttack;
    }
    assert.ok(turns <= 10, `seed ${seed}: it changed its mind ${turns} times`);
  }
});

test('attacking all race empties the battery well before the flag', () => {
  const early = SEEDS.filter((seed) => {
    const { emptyAt } = withCalls(seed, CALLED, [[1, 'attack']]);
    return emptyAt > 5 && emptyAt < CALLED - 1;
  });
  // A car that breaks down gets out of it.
  assert.ok(early.length >= SEEDS.length - 1, `${early.length} of ${SEEDS.length}`);
});

test('three laps of attack gain places, and a driver can pay for them and get home', () => {
  let [held, attacked, dry] = [0, 0, 0];
  // Four races are too few: over 72 the gain is 3.6 places, give or take 0.7, but one car's place swings by six.
  const seeds = [...SEEDS, 25, 26, 27, 28];
  for (const seed of seeds) {
    held += withCalls(seed, CALLED, []).early;
    const { early, emptyAt, race } = withCalls(seed, CALLED, [[1, 'attack'], [4, 'save']]);
    attacked += early;
    if (emptyAt > 0) dry++;
    // Back on its plan by the flag, or close to it.
    assert.ok(race.cars[TOLD]!.state !== 'drive' || race.cars[TOLD]!.ext.spare > -0.15, `seed ${seed}: ${race.cars[TOLD]!.ext.spare} behind its plan`);
  }
  assert.ok(attacked < held, `places at half distance: attacked ${attacked}, held ${held}`);
  // Before drivers could roll for longer to make up for it, half of these cars ran dry on the last lap.
  assert.ok(dry <= 1, `${dry} of ${seeds.length} ran dry`);
});

// Luke's two strategies (2026-12-26): attack early and save hard late, or save early and attack hard late. Over 100 races a layout the first
// about matches holding except at Bern and the second is about a place behind. Both are kept here, as not yet met, until they win.
// Luke accepted that for now (2026-12-27); they are tuned again with the call buttons, in milestone 3.
test('saving first and attacking later beats holding', { todo: 'not met yet at eight laps' }, () => {
  let [held, timed] = [0, 0];
  for (const seed of SEEDS) {
    held += withCalls(seed, CALLED, []).race.positionOf(TOLD);
    timed += withCalls(seed, CALLED, [[1, 'save'], [6, 'attack']]).race.positionOf(TOLD);
  }
  assert.ok(timed < held, `places: timed ${timed}, hold ${held}`);
});

test('attacking first and saving later beats holding', { todo: 'not met yet at eight laps' }, () => {
  let [held, timed] = [0, 0];
  for (const seed of SEEDS) {
    held += withCalls(seed, CALLED, []).race.positionOf(TOLD);
    timed += withCalls(seed, CALLED, [[1, 'attack'], [4, 'save']]).race.positionOf(TOLD);
  }
  assert.ok(timed < held, `places: timed ${timed}, hold ${held}`);
});

test('over the full distance the battery lasts, the plans differ, and attacking all race still empties it', () => {
  const { laps } = config.race;
  assert.ok(laps > CALLED);
  const race: StreetRun = createRace(ctx, standInSetup(21, laps), { frames: 'none' });
  step(race, [{ car: TOLD, type: 'energy', value: 'attack' }]);
  let emptyAt = 0;
  const halfway = { early: [] as number[], even: [] as number[], late: [] as number[] };
  while (!race.finished) {
    step(race);
    for (const car of race.cars) {
      if (car.idx === TOLD) emptyAt ||= car.ext.empty ? car.progress / race.lapLength : 0;
      else if (car.lapTimes.length === laps / 2 && race.racing(car)) halfway[car.ext.plan].push(car.ext.energy);
    }
  }
  const dry = race.cars.filter((car) => car.idx !== TOLD && car.ext.empty).length;
  assert.ok(dry <= 1, `${dry} cars ran dry`);
  const left = race.cars[race.order[0]!]!.ext.energy;
  assert.ok(left < 0.03, `the winner has ${left} left`);
  assert.ok(emptyAt > laps / 2 && emptyAt < laps - 1, `attacking all race: empty after ${emptyAt} laps`);
  const mean = (list: number[]) => list.reduce((sum, one) => sum + one, 0) / list.length;
  assert.ok(mean(halfway.early) < mean(halfway.even) && mean(halfway.even) < mean(halfway.late), `left at half distance: ${mean(halfway.early)}, ${mean(halfway.even)}, ${mean(halfway.late)}`);
});

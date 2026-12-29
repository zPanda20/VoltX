/**
 * Races many seeds and holds the averages against the targets of milestone 1 (docs/DIVISION_OF_WORK.md).
 *
 *   npm run drama                  200 races on Monaco
 *   npm run drama -- --races 24    a quick look
 *   npm run drama -- --quick       without the races that show what a lean is worth without its push
 *   npm run drama -- --laps 4      a shorter race
 *   npm run drama -- --track tempelhof-clockwise
 *   npm run drama -- --from 1001   other seeds than 1 to 200
 *   npm run drama -- --set energy.thirst=0.6   try another number
 *   npm run drama -- --series attackMode    with a series rule on: attackMode, pitBoost or carSwap, or two as attackMode+pitBoost
 *   npm run drama -- --safety        yellows with a safety car for some of them
 *   npm run drama -- --yellows --rain wet --wear   with these conditions on: rain is dry, showers, wet or any
 *
 * Only Luke changes a target. How each number is counted is said beside it.
 */
import { fork } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';
import { createRace, createRaceContext, initPhysics, raceResults, step, Track, type CarResult, type Race, type RaceContext } from 'race-manager-3d-engine';
import config from '../config/street.json' with { type: 'json' };
import { PLANS } from '../rules/street/energy.ts';
import { neutral, RAINS, type RainCall, type StreetConditions } from '../rules/street/conditions/index.ts';
import { gripIn } from '../rules/street/conditions/rain.ts';
import { street, type StreetCar, type StreetRace } from '../rules/street/index.ts';
import { standInSetup } from '../src/viewer/standIn.ts';
import { bern, monaco, tempelhof, tempelhofClockwise } from '../tracks/index.ts';
import { PARC } from '../tracks/parc.ts';

const TRACKS = { monaco, bern, tempelhof, 'tempelhof-clockwise': tempelhofClockwise, ...Object.fromEntries(Object.entries(PARC).map(([id, { def }]) => [id, def])) };

/** Luke chose 20 laps (2026-12-28): about 32 minutes at Monaco. */
const LAPS = option<number>('--laps', config.race.laps);
const TICKS = 60;
/** Seconds after which a race is given up (s): three minutes a lap is far longer than it takes. */
const LONGEST = 180 * (LAPS + 2);
const LOOK = 6;
/** Braking that starts this close to where a car on its own would brake is for the corner (m). Further back it is for a queue. */
const NEAR = 50;
/** Seconds after the lights at which the start is looked at: the field is at the first corners. */
const START = 10;

function option<T extends number | string>(name: string, usual: T): T {
  const at = process.argv.indexOf(name);
  if (at < 0) return usual;
  return (typeof usual === 'number' ? Number(process.argv[at + 1]) : process.argv[at + 1]) as T;
}

/** The series rules that are on. */
const series = Object.fromEntries(option<string>('--series', '').split('+').filter(Boolean).map((name) => [name, true]));
for (const name of Object.keys(series)) if (!['attackMode', 'pitBoost', 'carSwap'].includes(name)) throw new Error(`no series rule ${name}`);

// Try other numbers without editing the file: --set energy.thirst=0.6,battle.beaten=5
for (const pair of option<string>('--set', '').split(',').filter(Boolean)) {
  const [key, value] = pair.split('=');
  const names = key!.split('.');
  const block = names.slice(0, -1).reduce((at, name) => at[name] as Record<string, unknown>, config as Record<string, unknown>);
  block[names.at(-1)!] = Number(value);
}

const asked = option<string>('--track', 'monaco');
if (!Object.hasOwn(TRACKS, asked)) throw new Error(`no track ${asked}: pick one of ${Object.keys(TRACKS).join(', ')}`);
const track = TRACKS[asked as keyof typeof TRACKS];

const rain = option<string>('--rain', 'dry') as RainCall;
if (!RAINS.includes(rain)) throw new Error(`no rain ${rain}: pick one of ${RAINS.join(', ')}`);
const conditions: StreetConditions = { ...(process.argv.includes('--yellows') && { yellows: true }), ...(process.argv.includes('--safety') && { yellows: true, safetyCar: true }), ...(rain !== 'dry' && { rain }), ...(process.argv.includes('--wear') && { wear: true }) };
const setupFor = (seed: number) => ({ ...standInSetup(seed, LAPS), ...(Object.keys(series).length && { series }), ...(Object.keys(conditions).length && { conditions }) });

interface Job {
  seed: number;
  push: boolean;
}

interface RaceNumbers {
  seed: number;
  /** Seconds from lights out to the winner's flag. */
  minutes: number;
  overtakes: number;
  leads: number;
  /** Those because the leader was in the pits. */
  leadsInPits: number;
  /** Of these, in the finale: when everyone races with what is left. */
  lateOvertakes: number;
  lateLeads: number;
  /** Overtakes on a car with a puncture, engine trouble, no energy, or just after a spin or a mistake. */
  easy: number;
  /** Cars within 5 s of the leader at three-quarter distance, the leader not counted. */
  close: number;
  /** The same at three quarters. */
  closeLate: number;
  /** Contacts the engine or the rules report as side to side. */
  side: number;
  /** All other contacts: nose to tail. */
  other: number;
  spins: number;
  /** Retired within 5 s of a contact or a barrier. */
  out: number;
  retired: number;
  poleWins: boolean;
  /** The winner started in the back half of the grid. */
  backWins: boolean;
  /** Where the winner stands among the cars for how easy it is on the battery today: 1 is the easiest. */
  thrift: number;
  /** What the field had left, on average. */
  field: number;
  /** The same as `lift` before every braking zone, not only the heavy ones. */
  liftAll: number;
  /** Times a car with a clear road slowed by more than rolling does while the corner ahead allowed 5 m/s more. Mostly cars that
   *  go round somebody, clear a queue or touch the wall. */
  early: number;
  /** Median distance off power before a heavy braking zone (m), seen in the cars' speed. */
  lift: number;
  /** Median speed lost while off power there (m/s). */
  lifted: number;
  /** Share of its battery the winner had left. */
  left: number;
  /** Leans, and how they ended. */
  leans: number;
  /** Dives that went in, and those that got the place or cost something. */
  dives: number;
  diveGained: number;
  diveCost: number;
  gained: number;
  /** Tries in which the bodies met, and how many of those gained the place. */
  touched: number;
  touchGained: number;
  cost: number;
  /** Parts bent or broken, stops in the pits, and the time in the lane of each. */
  broken: number;
  stops: number;
  lane: number[];
  /** Attack Modes taken and missed. */
  modes: number;
  modesMissed: number;
  /** Places a car had before the zone, right after it, and as its power ran out, one for each Attack Mode seen to its end. */
  modePlaces: [number, number, number][];
  /** Compulsory stops made, by the lap they were made on, and cars that reached the flag without theirs. */
  madeOn: number[];
  unserved: number;
  /** Cars that ran out. */
  empty: number;
  /** Cars with another beside them `START` seconds after the lights, and cars that are not in their grid place then. */
  besideStart: number;
  moved: number;
  /** Cars with another beside them, on average from the second lap on. */
  beside: number;
  plan: string;
  /** Full course yellows, and the seconds they held. */
  yellows: number;
  slow: number;
  /** Water on the road, on average, and the wear of the winner's tires at the flag and of the field's most worn. */
  water: number;
  worn: number;
  mostWorn: number;
  /** Punctures: all, on a bent hub, and of the others those on tires worn enough to be in danger. And hubs bent. */
  punctures: number;
  flatHub: number;
  flatWorn: number;
  hubs: number;
  /** Laps from the second on in which nothing happened to the car: no mistake, spin, contact, lean, damage or stop (s), and the water on the road at the end of each. */
  clean: { seconds: number; water: number }[];
}

/**
 * The same rules, but nobody pushes: a try starts as before and only waits to see who ends up ahead. What these tries
 * gain is what the pass alone was worth.
 */
const gentle: typeof street = {
  ...street,
  drive(race, car, target) {
    street.drive!(race, car, target);
    target.lean = null;
  },
};
const { works, backfires } = config.lean;
/** One in this many races is run a second time like that. */
const COMPARE = 2;

const median = (list: number[]) => list.sort((a, b) => a - b)[list.length >> 1] ?? 0;

/** What ends a clean lap for the cars it names. */
const UNCLEAN = new Set(['mistake', 'spin', 'contact', 'barrier', 'damage', 'puncture', 'failure', 'hub', 'lean', 'lean-over', 'pit-in', 'pit-out', 'empty']);

/** In the rain a lap flat out is timed in this many steps from dry to soaked. */
const WETS = 4;

/** After these a car is not whole until it has been to the pits. */
const HURTS = new Set(['damage', 'puncture', 'failure', 'empty']);

/**
 * A lap flat out at race power by a middling driver alone on the road: no lifting, and a battery that never runs low.
 * What a clean race lap is held against, on a road as wet as it was.
 */
function flatOut(ctx: RaceContext, water: number): number {
  const kept = { ...config.energy };
  Object.assign(config.energy, { leastLift: 0, finaleLift: 0, longestLift: 0, thirst: 1e-3, ease: 0 });
  const setup = standInSetup(1, 4);
  const race: Race<StreetCar, StreetRace> = createRace(ctx, { ...setup, entries: [setup.entries[4]!] }, { frames: 'none' });
  if (water) race.setGrip(race.cars[0]!, { asphalt: gripIn(water) });
  const laps: number[] = [];
  while (!race.finished && race.tick < TICKS * 60 * 20) for (const e of step(race).events) if (e.type === 'lap') laps.push(e.t);
  Object.assign(config.energy, kept);
  return Math.min(...laps.slice(1).map((t, i) => t - laps[i]!).slice(1));
}

function measure(ctx: RaceContext, seed: number): RaceNumbers {
  const race: Race<StreetCar, StreetRace> = createRace(ctx, setupFor(seed), { frames: 'none' });
  const mark = race.lapLength * LAPS * 0.5;
  const at: number[] = [];
  /** The same as `at` at three quarters: by then everyone has made a compulsory stop. */
  const late: number[] = [];
  const speed = race.cars.map(() => 0);
  /** What each car has rolled since it was last on power. One look on power is a wobble, two are not. */
  const fresh = () => ({ metres: 0, lost: 0, braking: false, power: 0 });
  const coast = race.cars.map(fresh);
  const lifts: number[] = [];
  const liftsAll: number[] = [];
  const troubleAt = race.cars.map(() => -99);
  const losses: number[] = [];
  const hitAt = race.cars.map(() => -99);
  const cameIn = race.cars.map(() => 0);
  const lane: number[] = [];
  // Every car's laps count, not only the leader's: the engine sends `lap` only for the car in front, so they are read from `lapTimes`.
  const dirty = race.cars.map(() => false);
  const hurt = race.cars.map(() => false);
  const timed = race.cars.map(() => 0);
  const clean: RaceNumbers['clean'] = [];
  let secondLap = Infinity;
  const start = { beside: -1, moved: 0 };
  const besides: number[] = [];
  const count = { overtakes: 0, leads: 0, leadsInPits: 0, lateOvertakes: 0, lateLeads: 0, easy: 0, early: 0, side: 0, other: 0, spins: 0, out: 0, retired: 0, empty: 0, leans: 0, dives: 0, diveGained: 0, diveCost: 0, gained: 0, cost: 0, touched: 0, touchGained: 0, broken: 0, stops: 0, modes: 0, modesMissed: 0, unserved: 0 };
  const madeOn: number[] = [];
  let leader = race.order[0]!;
  const modePlaces: [number, number, number][] = [];
  const placeAt = race.cars.map(() => ({ before: 0, after: 0 }));
  const waters: number[] = [];
  let [yellows, slow] = [0, 0];
  const flats = { punctures: 0, flatWorn: 0, flatHub: 0, hubs: 0 };
  while (!race.finished && race.tick < TICKS * LONGEST) {
    for (const car of race.cars) {
      if (car.lapTimes.length === timed[car.idx]) continue;
      timed[car.idx] = car.lapTimes.length;
      // Not the lap from the grid.
      if (timed[car.idx]! > 1 && !dirty[car.idx] && !hurt[car.idx]) clean.push({ seconds: car.lapTimes[timed[car.idx]! - 1]!, water: race.state.conditions?.rain?.water ?? 0 });
      dirty[car.idx] = false;
    }
    for (const car of race.cars) if (car.ext.series?.mode?.goes === false && car.ext.series.mode.left === 0) placeAt[car.idx]!.before = race.positionOf(car.idx) + 1;
    for (const e of step(race).events) {
      if (e.type === 'attack-mode') {
        count.modes++;
        placeAt[e.cars[0]!]!.after = race.positionOf(e.cars[0]!) + 1;
      }
      if (e.type === 'attack-mode-missed') count.modesMissed++;
      if (e.type === 'attack-mode-over') {
        const { before, after } = placeAt[e.cars[0]!]!;
        modePlaces.push([before, after, race.positionOf(e.cars[0]!) + 1]);
      }
      if (e.type === 'pit-boost' || e.type === 'car-swap') madeOn.push(e.value!);
      if (e.type === 'penalty' && e.note === 'no stop') count.unserved++;
      if (e.type === 'lap' && e.value === 2) secondLap = e.t;
      if (e.type === 'yellow') yellows++;
      if (UNCLEAN.has(e.type))
        for (const c of e.cars) {
          dirty[c] = true;
          // A car that is damaged or empty has no clean lap until it has been to the pits.
          if (HURTS.has(e.type)) hurt[c] = true;
          if (e.type === 'pit-out') hurt[c] = false;
        }
      // An overtake is only reported once it has held for a while.
      if (e.type === 'overtake' && e.t >= secondLap) {
        count.overtakes++;
        const passed = race.cars[e.cars[1]!]!;
        if (passed.puncture || passed.engine || passed.ext.empty || e.t - troubleAt[passed.idx]! < 8) count.easy++;
        if (finale(race)) count.lateOvertakes++;
      }
      if (e.type === 'empty') count.empty++;
      if (e.type === 'lead') {
        count.leads++;
        if (race.cars[leader]!.path === 'pit') count.leadsInPits++;
        leader = e.cars[0]!;
        if (finale(race)) count.lateLeads++;
      }
      if (e.type === 'dive') count.dives++;
      if (e.type === 'dive-over' && e.note === 'gained') count.diveGained++;
      if (e.type === 'dive-over' && e.note === 'cost') count.diveCost++;
      if (e.type === 'lean-over') {
        count.leans++;
        if (e.note === 'gained') count.gained++;
        if (e.value! > 0) {
          count.touched++;
          if (e.note === 'gained') count.touchGained++;
        }
        if (e.note === 'cost') count.cost++;
      }
      if (e.type === 'damage') count.broken++;
      if (e.type === 'hub') flats.hubs++;
      if (e.type === 'failure' && e.note === 'puncture') {
        const { wear = 0, hubs } = race.cars[e.cars[0]!]!.ext;
        flats.punctures++;
        if (hubs) flats.flatHub++;
        else if (wear > config.conditions.punctures.from) flats.flatWorn++;
      }
      if (e.type === 'pit-in') cameIn[e.cars[0]!] = e.t;
      if (e.type === 'pit-out') {
        count.stops++;
        lane.push(e.t - cameIn[e.cars[0]!]!);
      }
      if (e.type === 'spin') count.spins++;
      if (e.type === 'contact') count[e.note === 'side' || (e.note === 'punt' && race.cars[e.cars[1]!]!.state === 'drive' && sideBySide(race, e.cars)) ? 'side' : 'other']++;
      if (e.type === 'contact' || e.type === 'barrier') for (const c of e.cars) hitAt[c] = e.t;
      if (e.type === 'failure' && e.note === 'retired') {
        count.retired++;
        if (e.t - hitAt[e.cars[0]!]! < 5) count.out++;
      }
    }
    if (neutral(race)) {
      slow += 1 / TICKS;
      // Nobody drives a clean lap under a yellow.
      dirty.fill(true);
    }
    if (race.tick % TICKS === 0) waters.push(race.state.conditions?.rain?.water ?? 0);
    const fighting = () => race.cars.filter((c) => c.state === 'drive' && !c.finished && c.ext.battle.left + c.ext.battle.right > 0).length;
    if (start.beside < 0 && race.t >= race.startTime + START) {
      start.beside = fighting();
      // Entry order is grid order.
      start.moved = race.cars.filter((c) => race.positionOf(c.idx) !== c.idx).length;
    }
    if (race.tick % LOOK === 0 && race.t >= secondLap) besides.push(fighting());
    race.cars.forEach((c, i) => {
      if (at[i] === undefined && c.progress >= mark && race.racing(c)) at[i] = race.t;
      if (late[i] === undefined && c.progress >= mark * 1.5 && race.racing(c)) late[i] = race.t;
      // Looked at ten times a second: from one step to the next the speed wobbles a little.
      if (race.tick % LOOK) return;
      if (c.state === 'spin' || c.ext.slide) troubleAt[i] = race.t;
      const slowing = ((speed[i]! - c.v) * TICKS) / LOOK;
      speed[i] = c.v;
      const run = coast[i]!;
      if (c.path !== 'main' || c.state !== 'drive' || c.finished || c.lap < 1) coast[i] = fresh();
      else if (slowing > 8) {
        if (!run.braking) {
          if (zoneAt(race, c.s, 0) >= 0) liftsAll.push(run.metres);
          if (zoneAt(race, c.s) >= 0) {
            lifts.push(run.metres);
            losses.push(run.lost);
          }
          if (clearRoad(race, i) && !c.ext.slide && race.t - hitAt[i]! > 3 && race.baseSpeed(c) > c.v + 5) count.early++;
        }
        run.braking = true;
      } else if (slowing > 0.2) {
        run.power = 0;
        // Above 5 the brakes are only just coming on.
        if (!run.braking && slowing < 5) {
          run.metres += (c.v * LOOK) / TICKS;
          run.lost += (slowing * LOOK) / TICKS;
        }
      } else if (++run.power > 1) coast[i] = fresh();
    });
  }
  const close = (times: number[]) => {
    const passed = times.filter((t) => t !== undefined);
    return passed.filter((t) => t <= Math.min(...passed) + 5).length - 1;
  };
  const winner = raceResults(race)[0]!;
  return {
    seed,
    minutes: race.cars[winner.car]!.finishTime / 60,
    ...count,
    ...flats,
    lane,
    madeOn,
    modePlaces,
    clean,
    besideStart: start.beside,
    moved: start.moved,
    beside: mean(besides),
    close: close(at),
    closeLate: close(late),
    poleWins: winner.car === 0,
    backWins: winner.car >= race.cars.length / 2,
    thrift: 1 + race.cars.filter((c) => c.ext.uses < race.cars[winner.car]!.ext.uses).length,
    field: mean(race.cars.filter((c) => race.racing(c) || c.finished).map((c) => c.ext.energy)),
    lift: median(lifts),
    liftAll: median(liftsAll),
    lifted: median(losses),
    left: extra(winner).energy,
    plan: extra(winner).plan,
    yellows,
    slow,
    water: mean(waters),
    worn: race.cars[winner.car]!.ext.wear ?? 0,
    mostWorn: Math.max(...race.cars.map((c) => c.ext.wear ?? 0)),
  };
}

/** Which heavy braking zone starts here, or -1. A zone worth a pass is a heavy one. */
function zoneAt(race: Race<StreetCar, StreetRace>, s: number, least = config.energy.passDrop) {
  return race.state.energy!.zones.findIndex(({ brake, drop }) => {
    const to = (((brake - s) % race.lapLength) + race.lapLength) % race.lapLength;
    return drop >= least && (to < NEAR || race.lapLength - to < 30);
  });
}

/** Nobody within 25 m ahead to brake for. */
const clearRoad = (race: Race, car: number) => race.cars.every((o) => o.progress <= race.cars[car]!.progress || o.progress - race.cars[car]!.progress > 25);

const finale = (race: Race) => Math.max(...race.cars.map((c) => c.progress)) > (LAPS - config.energy.finale) * race.lapLength;

/** Level with each other: their middles less than half a car apart. */
function sideBySide(race: Race, [a, b]: number[]) {
  return Math.abs(race.cars[a!]!.progress - race.cars[b!]!.progress) < street.vehicle.length * 0.45;
}

const extra = (result: CarResult) => result.extra as { energy: number; plan: string };

const mean = (list: number[]) => list.reduce((sum, n) => sum + n, 0) / list.length;
/** "3: 40%, 4: 60%". */
const countBy = (list: number[]) =>
  [...new Set(list)].sort((a, b) => a - b).map((n) => `${n}: ${share(list.map((one) => one === n)).toFixed(0)}%`).join(', ');
const share = (list: boolean[]) => (100 * list.filter(Boolean).length) / list.length;

function report(races: RaceNumbers[], compared: RaceNumbers[], flats: number[]) {
  // Luke, 2026-12-27: counted on clean laps over a full race of about 30 laps at Monaco. First 13 to 20 s; shown what that does to the
  // pack, Luke chose about 110 s, and then said 120 to 160 s is fine if the racing is better for it. Other tracks have no target.
  // In a race that is wet all the way 110 s is enough (Luke, 2026-12-29): with a smaller battery there were fewer passes.
  const least = rain === 'wet' ? 110 : 120;
  const fullRace = (config.energy.raceKm * 1000) / new Track(track).paths.main!.length;
  const flat = flats[0]!;
  const flatIn = (water: number) => {
    const at = Math.min(Math.floor(water * WETS), WETS - 1);
    return water ? flats[at]! + (flats[at + 1]! - flats[at]!) * (water * WETS - at) : flat;
  };
  const lost = median(races.flatMap((r) => r.clean.map(({ seconds, water }) => seconds - flatIn(water)))) * fullRace;
  const avg = (key: 'overtakes' | 'leads' | 'leadsInPits' | 'close' | 'closeLate' | 'side' | 'other' | 'spins' | 'out' | 'retired' | 'lift' | 'lifted' | 'minutes' | 'left' | 'empty' | 'lateOvertakes' | 'lateLeads' | 'easy' | 'early' | 'field' | 'liftAll' | 'leans' | 'dives' | 'diveGained' | 'diveCost' | 'broken' | 'stops' | 'thrift' | 'besideStart' | 'moved' | 'beside' | 'yellows' | 'slow' | 'water' | 'worn' | 'mostWorn' | 'punctures' | 'flatHub' | 'flatWorn' | 'hubs') => mean(races.map((r) => r[key]));
  const part = (key: 'gained' | 'cost' | 'touched', list = races) => (100 * list.reduce((sum, r) => sum + r[key], 0)) / Math.max(1, list.reduce((sum, r) => sum + r.leans, 0));
  const plans = PLANS.map((plan) => [plan, share(races.map((r) => r.plan === plan))] as const);
  const most = Math.max(...plans.map(([, won]) => won));
  const rows: [string, string, string, boolean | null][] = [
    ['Overtakes after lap 1', '60 or more', avg('overtakes').toFixed(1), avg('overtakes') >= 60],
    ['Lead changes', '5 or more', avg('leads').toFixed(1), avg('leads') >= 5],
    ['Of those, with the leader in the pits', '', avg('leadsInPits').toFixed(1), null],
    ['Cars within 5 s of the leader at half distance', '6 or more', avg('close').toFixed(1), avg('close') >= 6],
    ['The same at three quarters', '', avg('closeLate').toFixed(1), null],
    ['Side-to-side contacts', '10 to 70', avg('side').toFixed(1), avg('side') >= 10 && avg('side') <= 70],
    ['Cars put out by contact', '3.5 or fewer', avg('out').toFixed(2), avg('out') <= 3.5],
    ["Winner's energy left", 'under 3%', `${(100 * avg('left')).toFixed(1)}%`, avg('left') < 0.03],
    ['Cars running out of energy', '5% or less', `${((100 * avg('empty')) / 24).toFixed(1)}%`, avg('empty') / 24 <= 0.05],
    ['Any one energy plan wins', '50% or less', plans.map(([plan, won]) => `${plan} ${won.toFixed(0)}%`).join(', '), most <= 50],
    ['Pole sitter wins', '35% or less', `${share(races.map((r) => r.poleWins)).toFixed(0)}%`, share(races.map((r) => r.poleWins)) <= 35],
    // Luke first chose about 1 in 10, then said 1 in 15 is fine for now. No target here until Luke sets one in docs/DIVISION_OF_WORK.md.
    ['Winner starts in the back half of the grid', '', `${share(races.map((r) => r.backWins)).toFixed(0)}%`, null],
    ["The winner's car among the 24 for being easy on the battery, 1 the easiest", '', avg('thrift').toFixed(1), null],
    // Luke asked for different starts and battles off the grid (2026-12-27). No targets until Luke sets some.
    [`Cars side by side ${START} s after the lights`, '', avg('besideStart').toFixed(1), null],
    [`Cars out of their grid place ${START} s after the lights`, '', avg('moved').toFixed(1), null],
    ['Cars side by side at any moment, from lap 2 on', '', avg('beside').toFixed(1), null],
    ['Off power before a braking zone', '30 m or more', `${avg('lift').toFixed(0)} m`, avg('lift') >= 30],
    ['A clean race lap against a lap flat out, over a full race distance', asked === 'monaco' ? `${least} to 160 s` : '', `${lost.toFixed(0)} s (${(lost / fullRace).toFixed(2)} s a lap of ${flat.toFixed(1)} s, ${fullRace.toFixed(0)} laps)`, asked === 'monaco' ? lost >= least && lost <= 160 : null],
    ['The same, before every braking zone', '', `${avg('liftAll').toFixed(0)} m`, null],
    ['Braking on a clear road without a corner', '', avg('early').toFixed(1), null],
    ['Overtakes on cars in trouble', '', avg('easy').toFixed(1), null],
    ['Overtakes in the finale', '', avg('lateOvertakes').toFixed(1), null],
    ['Lead changes in the finale', '', avg('lateLeads').toFixed(1), null],
    ["The field's energy left", '', `${(100 * avg('field')).toFixed(1)}%`, null],
    ['A lean gains the place', '25% to 60%', `${part('gained').toFixed(0)}%`, part('gained') >= 25 && part('gained') <= 60],
    ['The same tries without the push', 'fewer', `${part('gained', compared).toFixed(0)}%`, null],
    ['A lean costs the car that tried', '10% or more', `${part('cost').toFixed(0)}%`, part('cost') >= 10],
    ['The same without the push: a place lost within 5 s, to anyone', '', `${part('cost', compared).toFixed(0)}%`, null],
    ['Leans', '', avg('leans').toFixed(1), null],
    ['Dives', '', `${avg('dives').toFixed(1)}: ${avg('diveGained').toFixed(1)} got the place, ${avg('diveCost').toFixed(1)} cost one or a part`, null],
    ['Of the leans, the cars touched', '', `${part('touched').toFixed(0)}%`, null],
    ['Of those, gained the place', '', `${((100 * races.reduce((sum, r) => sum + r.touchGained, 0)) / Math.max(1, races.reduce((sum, r) => sum + r.touched, 0))).toFixed(0)}%`, null],
    ['Parts bent or broken', '', avg('broken').toFixed(1), null],
    ['Stops for repairs', '', avg('stops').toFixed(2), null],
    ['Time in the pit lane', '', `${median(races.flatMap((r) => r.lane)).toFixed(0)} s`, null],
    ['Speed lost in that', '', `${avg('lifted').toFixed(1)} m/s`, null],
    ['Nose-to-tail contacts', '', avg('other').toFixed(1), null],
    ['Spins', '', avg('spins').toFixed(1), null],
    ['Retired, all causes', '', avg('retired').toFixed(2), null],
    ...(series.attackMode
      ? ([
          ['Attack Modes taken, and tries that missed the zone', '', `${mean(races.map((r) => r.modes)).toFixed(1)}, ${mean(races.map((r) => r.modesMissed)).toFixed(1)}`, null],
          ['Place before the zone, after it, and when the power is gone', '', [0, 1, 2].map((k) => mean(races.flatMap((r) => r.modePlaces.map((places) => places[k]!))).toFixed(2)).join(', '), null],
        ] as [string, string, string, null][])
      : []),
    ...(series.pitBoost || series.carSwap
      ? ([
          ['Compulsory stops, by lap', '', countBy(races.flatMap((r) => r.madeOn)), null],
          ['Cars home without their stop', '', mean(races.map((r) => r.unserved)).toFixed(2), null],
        ] as [string, string, string, null][])
      : []),
    ['Race time', '', `${avg('minutes').toFixed(1)} min`, null],
    ...(conditions.yellows ? ([['Full course yellows', '', `${avg('yellows').toFixed(2)}, ${avg('slow').toFixed(0)} s a race; ${share(races.map((r) => r.yellows > 0)).toFixed(0)}% of races have one`, null]] as [string, string, string, null][]) : []),
    ...(conditions.rain ? ([['Water on the road, 0 to 1', '', avg('water').toFixed(2), null]] as [string, string, string, null][]) : []),
    ...(conditions.wear ? ([["Tire wear at the flag: the winner's, and the most in the field", '', `${avg('worn').toFixed(2)}, ${avg('mostWorn').toFixed(2)}`, null], ['Punctures, and of those on a bent hub, on worn tires, from bad luck or a hit', '', `${avg('punctures').toFixed(2)}: ${avg('flatHub').toFixed(2)}, ${avg('flatWorn').toFixed(2)}, ${(avg('punctures') - avg('flatHub') - avg('flatWorn')).toFixed(2)}; ${share(races.map((r) => r.punctures > 0)).toFixed(0)}% of races have one`, null], ['Wheel hubs bent', '', avg('hubs').toFixed(2), null]] as [string, string, string, null][]) : []),
  ];
  console.log(`\n${races.length} races of ${LAPS} laps at ${track.name}, ${street.id} ${street.version}${Object.keys(series).length ? `, with ${Object.keys(series).join(' and ')}` : ''}${Object.keys(conditions).length ? `, ${JSON.stringify(conditions)}` : ''}\n`);
  console.log('| Measure | Target | Result | |\n|---|---|---|---|');
  for (const [name, target, result, ok] of rows) console.log(`| ${name} | ${target} | ${result} | ${ok === null ? '' : ok ? 'yes' : '**no**'} |`);
}

if (process.send) {
  await initPhysics();
  const ctx = createRaceContext(new Track(track), street);
  const without = createRaceContext(new Track(track), gentle);
  process.on('message', ({ seed, push }: Job) => {
    // Bodies can touch without a push too, and then nothing may come of it.
    Object.assign(config.lean, push ? { works, backfires } : { works: -9, backfires: -9 });
    process.send!({ push, numbers: measure(push ? ctx : without, seed) });
  });
  process.send('ready');
} else {
  const total = option<number>('--races', 200);
  const races: RaceNumbers[] = [];
  const from = option<number>('--from', 1);
  const compared: RaceNumbers[] = [];
  const jobs: Job[] = Array.from({ length: total }, (_, i) => ({ seed: from + i, push: true }));
  if (!process.argv.includes('--quick')) jobs.push(...jobs.filter((_, i) => i % COMPARE === 0).map(({ seed }) => ({ seed, push: false })));
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(jobs.length, availableParallelism()) }, () =>
      new Promise<void>((done) => {
        const worker = fork(fileURLToPath(import.meta.url), process.argv.slice(2));
        worker.on('message', (message: 'ready' | { push: boolean; numbers: RaceNumbers }) => {
          if (message !== 'ready') (message.push ? races : compared).push(message.numbers);
          if (next < jobs.length) worker.send(jobs[next++]!);
          else {
            worker.kill();
            done();
          }
        });
        worker.on('exit', (code) => {
          // One that crashed has said why; the others are of no use then.
          if (code) process.exit(1);
        });
      }),
    ),
  );
  const inOrder = (list: RaceNumbers[]) => list.sort((a, b) => a.seed - b.seed);
  await initPhysics();
  report(inOrder(races), inOrder(compared), Array.from({ length: conditions.rain ? WETS + 1 : 1 }, (_, i) => flatOut(createRaceContext(new Track(track), street), i / WETS)));
}

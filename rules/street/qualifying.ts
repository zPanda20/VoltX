/**
 * Qualifying: groups, then a shootout for the quickest (CLAUDE.md, Default). Every session is an ordinary race of the
 * engine with these rules: the cars wait in the pit lane, each in a box, line up at the pit exit, are sent out one
 * after the other, and drive an out lap and one timed lap flat out. No energy is counted and nobody comes back in.
 * What breaks stays broken for the lap.
 *
 * `sessions` says what comes next, so a page shows one session after the other and hands the results back.
 */
import { createRace, createRaceContext, dmath, step, TICK, type Car, type DriveTarget, type Entry, type Race, type RaceEvent, type RaceSetup, type RulesPlugin, type Track } from 'race-manager-3d-engine';
import config from '../../config/street.json' with { type: 'json' };
import type { StreetConditions } from './conditions/index.ts';
import { partsSlow } from './damage.ts';
import { alone } from './energy.ts';
import { scrubbed, slideAlong, slides } from './slides.ts';
import { street, type StreetCar, type StreetRace } from './index.ts';

const numbers = config.qualifying;
const { vehicle, pit } = config;

type R = Race<StreetCar, StreetRace>;
type C = Car<StreetCar>;

/** A car's run in a session. */
export interface TimedRun {
  /** When it is sent out: seconds after the pit exit opens (after the lights, on a track without a pit lane). */
  release: number;
  /** Its place in the line at the pit exit, 0 at the front. */
  place: number;
  /** Where it waits in the pit lane (m along it), or null on a track without one: then it waits on the grid. */
  box: number | null;
  /** The moment it is sent out (s of the session), once the line has formed. */
  at: number | null;
  out: boolean;
  /** Its laps as it came out on the lap: the out lap and the timed lap are counted from there. */
  joined: number | null;
  /** When its timed lap began, and the lap (s) once it has one. */
  from: number | null;
  lap: number | null;
}

interface Lane {
  boxes: { from: number; spacing: number; side: number; count: number };
  /** The line at the pit exit, where the speed limit ends: the cars line up behind it. */
  exit: number;
}
/** The pit lane, if the track has one with boxes. */
function laneOf(track: Track): Lane | null {
  const { pitBoxes, pitLimit } = (track.def.data ?? {}) as { pitBoxes?: Lane['boxes']; pitLimit?: { to: number } };
  return track.branch('pit') && pitBoxes && pitLimit ? { boxes: pitBoxes, exit: pitLimit.to } : null;
}

const run = (car: C): TimedRun => car.ext.timed!;
/** Still in the pit lane, in its box or in the line. One that broke down there no longer counts. */
const waiting = (car: C): boolean => car.path === 'pit' && !run(car).out && car.state !== 'retired';
const left = (car: C): boolean => car.s > run(car).box! + 1;
/** Where it stops in the line: the first at the exit, the others behind those still waiting. */
const slot = (race: R, car: C, lane: Lane): number =>
  lane.exit - numbers.lineAt - race.cars.filter((c) => waiting(c) && run(c).place < run(car).place).length * numbers.lineGap;

/** Before the first step: from the grid, where the engine puts every car, into its box. */
function intoBox(race: R, car: C, lane: Lane): void {
  const path = race.track.paths.pit!;
  const s = run(car).box!;
  const [x, z] = path.pointAt(s, lane.boxes.side);
  const { tx, tz } = path.sample(s);
  Object.assign(car, { path: 'pit', s, d: lane.boxes.side, x, z, yaw: dmath.atan2(tx, tz), tx, tz, i: path.indexAt(s) });
}

/** In the pit lane: out of the box in the order of the line, up to the exit, and away when it is sent. */
function driveInLane(race: R, car: C, target: DriveTarget, lane: Lane): void {
  const timed = run(car);
  target.v = Math.min(target.v, pit.speed);
  // A car that broke down in the lane is pushed to the side (see `aside`): wait behind it until it is out of the way.
  const blocked = race.cars.some((c) => inTheWay(c, lane) && c.s > car.s && c.s < car.s + vehicle.length + 4);
  if (blocked) target.v = 0;
  if (timed.out) return;
  // Standing in the box or in the line is no jam.
  car.parked = true;
  target.follow = false;
  // Out of the box once those ahead of it in the line are on their way and in front of it.
  const clear = race.cars.every((c) => run(c).place >= timed.place || !waiting(c) || (left(c) && c.s > car.s + vehicle.length + 2));
  if (!left(car) && !clear) {
    target.v = 0;
    target.d = lane.boxes.side;
    return;
  }
  const to = slot(race, car, lane);
  target.d = 0;
  target.v = car.s > to - 0.3 ? 0 : Math.min(target.v, Math.max(1.5, race.brakingSpeed(car, to - car.s)));
}

/** Broken down in the pit lane and not yet at its side. */
const inTheWay = (car: C, lane: Lane): boolean => car.state === 'retired' && car.path === 'pit' && Math.abs(car.d - lane.boxes.side) > 0.1;
/** The marshals push a car that broke down in the pit lane to the side where the boxes are, at walking pace. */
function aside(race: R, car: C, lane: Lane): void {
  const { side } = lane.boxes;
  const d = car.d + Math.sign(side - car.d) * Math.min(Math.abs(side - car.d), numbers.push * TICK);
  const [x, z] = race.track.paths.pit!.pointAt(car.s, d);
  Object.assign(car, { d, x, z });
}

export const qualifying: RulesPlugin<StreetCar, StreetRace> = {
  ...street,
  id: 'voltx-street-qualifying',
  version: '5',
  // On the limit, and with nobody to follow: more goes wrong than in a race.
  knobs: { ...street.knobs, mistakeRate: numbers.mistakeRate },
  // The pit lane is only where they start from: nobody comes back in.
  takeBranch: () => false,
  onBranchIn: undefined,
  onBranchOut: undefined,

  setupCar(ctx) {
    const car = street.setupCar(ctx);
    const release = (ctx.entry.calls as { release?: unknown } | undefined)?.release;
    car.ext.timed = { release: typeof release === 'number' ? release : ctx.index * numbers.gap, place: ctx.index, box: null, at: null, out: false, joined: null, from: null, lap: null };
    return car;
  },

  afterMove(race, car, dt) {
    if (dt > 0) return;
    const lane = laneOf(race.track);
    const timed = run(car);
    // On the grid it has the lap from the lights to the line behind it when it comes by the first time.
    if (!lane) return void Object.assign(timed, { at: race.startTime + timed.release, joined: 1 });
    // The first of the line has the box nearest the exit, so they all drive off at once and nobody is in anybody's way.
    // With more cars than boxes, the rest stand behind the others.
    const boxes = Math.min(lane.boxes.count, race.cars.length);
    timed.box = lane.boxes.from + (boxes - 1 - (timed.place % boxes)) * lane.boxes.spacing - Math.floor(timed.place / boxes) * (vehicle.length + 1.2);
    intoBox(race, car, lane);
  },

  beforeTick(race) {
    slides(race);
    const lane = laneOf(race.track);
    // The exit opens when everyone stands in the line (or after a while, should one never get there).
    if (lane && race.cars.every((car) => run(car).at === null)) {
      const formed = race.cars.every((car) => !race.racing(car) || (car.v < 0.2 && car.s > slot(race, car, lane) - 1));
      if (formed || race.t > race.startTime + numbers.lineWithin) for (const car of race.cars) run(car).at = race.t + numbers.green + run(car).release;
    }
    for (const car of race.cars) {
      const timed = run(car);
      car.ext.rolled = 0;
      if (lane && inTheWay(car, lane)) aside(race, car, lane);
      if (!timed.out && timed.at !== null && race.t >= timed.at) {
        timed.out = true;
        car.parked = false;
        race.event('out', [car.idx]);
      }
      // Not `race.racing`: the engine has the car finished in the step in which it crosses the line.
      if (timed.lap !== null || car.state === 'retired' || car.path !== 'main') continue;
      // Where the pit lane ends just before the line, the first time over it is too slow to start a lap from.
      if (timed.joined === null) timed.joined = car.lap + (race.lapLength - car.s < numbers.runUp ? 1 : 0);
      // The line is crossed between two steps: count back to the moment. `s` is the car's metres past it.
      const crossed = race.t - car.s / Math.max(1, car.v);
      if (timed.from === null && car.lap >= timed.joined + numbers.outLaps) {
        timed.from = crossed;
        race.event('lap-start', [car.idx]);
      } else if (timed.from !== null && (car.finished || car.lap > timed.joined + numbers.outLaps)) {
        timed.lap = Math.round((crossed - timed.from) * 1000) / 1000;
        race.event('lap-time', [car.idx], timed.lap);
      }
    }
  },

  command: () => 'no calls in qualifying',

  drive(race, car, target) {
    if (car.finished) return;
    const timed = run(car);
    const lane = laneOf(race.track);
    if (car.path === 'pit' && lane) return driveInLane(race, car, target, lane);
    // Waiting on the grid for its turn. `parked` tells the engine that this is no jam.
    car.parked = !timed.out;
    if (car.parked) target.v = 0;
    // Flat out in clean air, as the leader of a race is.
    else {
      target.v = Math.min(target.v * (1 - partsSlow(car.ext.parts)) * scrubbed(race, car), alone(car));
      slideAlong(race, car, target);
    }
  },
  // Nobody passes in the pit lane. A car on its out lap lets a car on its timed lap by; otherwise they leave each other alone.
  mayPass: (_race, car, other) => car.path !== 'pit' && (other.state !== 'drive' || (run(car).from !== null && run(other).from === null)),
  result: (_race, car) => ({ lap: run(car).lap, parts: car.ext.parts }),
  // The engine asks as a car crosses the line with a lap behind it, a step before the lap is worked out here:
  // the out lap's end comes before `from` is set, the timed lap's end after.
  isFinished: (_race, car) => run(car).lap !== null || run(car).from !== null,
};

/** One car's lap in a session. */
export interface QualifyingLap {
  /** The car's place in the list of entries handed to `sessions`. */
  entry: number;
  /** Seconds, or null when it set no time (a spin into retirement, a breakdown). */
  time: number | null;
}

/** One session to show: a group or the shootout in qualifying, or the race. Play its `setup` with its `rules`. */
export interface Session {
  kind: 'group' | 'shootout' | 'race';
  /** Group 1, 2...; 1 for the shootout and the race. */
  number: number;
  label: string;
  rules: 'qualifying' | 'street';
  setup: RaceSetup;
  /** For each car of `setup.entries`, its place in the event's entries. */
  entries: number[];
  /** In the shootout: each car's lap from its group, in `setup.entries` order. The quickest of them is the time to beat. */
  before?: QualifyingLap[];
}

/** What a weekend needs: every car once, in any order (championship order later), and the race's length. */
export interface EventSetup {
  seed: number;
  laps: number;
  entries: Entry[];
  weather?: string;
  /** For the race only: qualifying is always dry and without yellows. */
  conditions?: StreetConditions;
}

/** The laps of a finished session, quickest first, cars without a time last in the order they went out. */
export function lapsOf(session: Session, events: readonly RaceEvent[]): QualifyingLap[] {
  const laps: QualifyingLap[] = session.entries.map((entry) => ({ entry, time: null }));
  for (const e of events) if (e.type === 'lap-time') laps[e.cars[0]!]!.time = e.value!;
  return inOrder(laps);
}

const inOrder = (laps: QualifyingLap[]): QualifyingLap[] =>
  laps.map((lap, i) => ({ lap, i })).sort((a, b) => (a.lap.time ?? Infinity) - (b.lap.time ?? Infinity) || a.i - b.i).map(({ lap }) => lap);

/** A small generator of its own, so that the draw doesn't depend on a race. */
function shuffled(count: number, seed: number): number[] {
  let state = (seed ^ 0x9e3779b9) >>> 0;
  const next = () => {
    state = (Math.imul(state ^ (state >>> 15), 0x2c1b3c6d) + 0x297a2d39) >>> 0;
    state = Math.imul(state ^ (state >>> 12), 0x297a2d39) >>> 0;
    return ((state ^ (state >>> 15)) >>> 0) / 4294967296;
  };
  const order = Array.from({ length: count }, (_, i) => i);
  for (let i = count - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    [order[i], order[j]] = [order[j]!, order[i]!];
  }
  return order;
}

/** Who is in which group: drawn from the seed, as evenly as it goes. */
export function groupsOf(event: EventSetup): number[][] {
  const groups: number[][] = Array.from({ length: Math.min(numbers.groups, event.entries.length) }, () => []);
  shuffled(event.entries.length, event.seed).forEach((entry, i) => groups[i % groups.length]!.push(entry));
  return groups;
}

/**
 * The grid so far, pole first: the shootout's cars by their shootout lap, then everyone else by their group lap.
 * A car without a lap in the shootout keeps its place among the shootout's cars, behind those with one.
 */
export function gridOf(groups: QualifyingLap[][], shootout: QualifyingLap[] | null): QualifyingLap[] {
  const all = inOrder(groups.flat());
  if (!shootout) return all;
  const inShootout = new Set(shootout.map((lap) => lap.entry));
  return [...inOrder(shootout), ...all.filter((lap) => !inShootout.has(lap.entry))];
}

const session = (event: EventSetup, kind: Session['kind'], number: number, label: string, entries: number[], seed: number, release?: (i: number) => number): Session => ({
  kind,
  number,
  label,
  rules: kind === 'race' ? 'street' : 'qualifying',
  entries,
  setup: {
    seed,
    laps: kind === 'race' ? event.laps : numbers.outLaps + 1,
    weather: event.weather,
    ...(kind === 'race' && event.conditions && { conditions: event.conditions }),
    entries: entries.map((entry, i) => ({ ...event.entries[entry]!, calls: release ? { release: release(i) } : event.entries[entry]!.calls })),
  },
});

/**
 * The next session of the weekend, from the laps of those already run (in the order they were run), or null after the
 * race. First the groups, then the shootout, in which the quickest goes last, then the race on the grid they made.
 */
export function nextSession(event: EventSetup, done: QualifyingLap[][]): Session | null {
  const groups = groupsOf(event);
  if (done.length < groups.length) {
    const number = done.length + 1;
    return session(event, 'group', number, `Qualifying, group ${number}`, groups[number - 1]!, event.seed * 16 + number, (i) => i * numbers.gap);
  }
  const inGroups = done.slice(0, groups.length);
  const quickest = gridOf(inGroups, null).slice(0, numbers.shootout).filter((lap) => lap.time !== null);
  // With fewer than two cars with a lap there is nothing to shoot out.
  const shootout = quickest.length > 1;
  if (shootout && done.length === groups.length) {
    const runs = [...quickest].reverse();
    return { ...session(event, 'shootout', 1, 'Qualifying, shootout', runs.map((lap) => lap.entry), event.seed * 16 + 15, (i) => i * numbers.shootoutGap), before: runs };
  }
  if (done.length > groups.length + (shootout ? 1 : 0)) return null;
  const grid = gridOf(inGroups, shootout ? done[groups.length]! : null);
  return session(event, 'race', 1, 'Race', grid.map((lap) => lap.entry), event.seed);
}

/**
 * Runs the whole of qualifying without a picture and gives the race that follows it, with every session's laps.
 * For a page that only wants the grid, and for measuring. Call `initPhysics` first.
 */
export function qualify(track: Track, event: EventSetup): { race: Session; sessions: { session: Session; laps: QualifyingLap[] }[] } {
  const ctx = createRaceContext(track, qualifying);
  const sessions: { session: Session; laps: QualifyingLap[] }[] = [];
  for (;;) {
    const next = nextSession(
      event,
      sessions.map(({ laps }) => laps),
    )!;
    if (next.kind === 'race') return { race: next, sessions };
    const race = createRace(ctx, next.setup, { frames: 'none' });
    const events: RaceEvent[] = [];
    // An hour is far longer than it takes.
    while (!race.finished && race.tick < 60 * 3600) events.push(...step(race).events);
    sessions.push({ session: next, laps: lapsOf(next, events) });
  }
}

/** A car's line in a timed session, at one moment. */
export interface TimedStanding {
  /** Its place in the session's `setup.entries`. */
  car: number;
  /** 1 for the quickest lap so far; cars without a lap follow in the order they went out. */
  position: number;
  lap: number | null;
  /** Seconds behind the quickest lap, or null. */
  gap: number | null;
  /** waiting in its box or in the line at the pit exit, on its out lap or timed lap, done, or stopped: out of the session without a lap. */
  state: 'waiting' | 'out' | 'timed' | 'done' | 'stopped';
}

/**
 * The order of a timed session at time `t`, from its events and what the cars have driven: works on a finished
 * timeline and on one that is still running. The last two arguments are no longer used.
 */
export function timedStandings(events: readonly RaceEvent[], cars: number, t: number, _lapLength?: number, _progress?: (car: number) => number): TimedStanding[] {
  const lap: (number | null)[] = Array.from({ length: cars }, () => null);
  const out = Array.from({ length: cars }, () => false);
  const stopped = Array.from({ length: cars }, () => false);
  const flying = Array.from({ length: cars }, () => false);
  for (const e of events) {
    if (e.t > t) continue;
    if (e.type === 'lap-time') lap[e.cars[0]!] = e.value!;
    if (e.type === 'out') out[e.cars[0]!] = true;
    if (e.type === 'lap-start') flying[e.cars[0]!] = true;
    if (e.type === 'failure' && e.note === 'retired') stopped[e.cars[0]!] = true;
  }
  const best = Math.min(...lap.map((time) => time ?? Infinity));
  return lap
    .map((time, car) => ({ time, car }))
    .sort((a, b) => (a.time ?? Infinity) - (b.time ?? Infinity) || a.car - b.car)
    .map(({ time, car }, i) => ({
      car,
      position: i + 1,
      lap: time,
      gap: time === null ? null : Math.round((time - best) * 1000) / 1000,
      state: time !== null ? 'done' : stopped[car] ? 'stopped' : !out[car] ? 'waiting' : flying[car] ? 'timed' : 'out',
    }));
}

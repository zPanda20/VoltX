/**
 * Qualifying: groups, then a shootout for the quickest (CLAUDE.md, Default). Every session is an ordinary race of the
 * engine with these rules: the cars stand on the grid, leave one after the other, drive an out lap and one timed lap
 * flat out. No energy is counted and nobody pits. What breaks stays broken for the lap.
 *
 * `sessions` says what comes next, so a page shows one session after the other and hands the results back.
 */
import { createRace, createRaceContext, step, type Entry, type Race, type RaceEvent, type RaceSetup, type RulesPlugin, type Track } from 'race-manager-3d-engine';
import config from '../../config/street.json' with { type: 'json' };
import { partsSlow } from './damage.ts';
import { alone } from './energy.ts';
import { street, type StreetCar, type StreetRace } from './index.ts';

const numbers = config.qualifying;

type R = Race<StreetCar, StreetRace>;

/** The lap that counts, from the line to the line (m of progress). `outLaps` is a whole number. */
const timedFrom = (race: R): number => numbers.outLaps * race.lapLength;

export const qualifying: RulesPlugin<StreetCar, StreetRace> = {
  ...street,
  id: 'voltx-street-qualifying',
  version: '1',
  branches: {},
  takeBranch: undefined,
  onBranchIn: undefined,
  onBranchOut: undefined,

  setupCar(ctx) {
    const car = street.setupCar(ctx);
    const release = (ctx.entry.calls as { release?: unknown } | undefined)?.release;
    car.ext.timed = { release: typeof release === 'number' ? release : ctx.index * numbers.gap, out: false, from: null, lap: null };
    return car;
  },

  beforeTick(race) {
    for (const car of race.cars) {
      const timed = car.ext.timed!;
      car.ext.rolled = 0;
      if (!timed.out && race.t >= race.startTime + timed.release) {
        timed.out = true;
        race.event('out', [car.idx]);
      }
      // Not `race.racing`: the engine has the car finished in the step in which it crosses the line.
      if (timed.lap !== null || car.state === 'retired') continue;
      // The line is crossed between two steps: count back to the moment.
      const crossed = (at: number) => race.t - (car.progress - at) / Math.max(1, car.v);
      const from = timedFrom(race);
      if (timed.from === null && car.progress >= from) timed.from = crossed(from);
      if (timed.from !== null && car.progress >= from + race.lapLength) {
        // The engine holds a finished car's progress at the line. `s` is still its metres past it.
        const end = car.finished ? race.t - car.s / Math.max(1, car.v) : crossed(from + race.lapLength);
        timed.lap = Math.round((end - timed.from) * 1000) / 1000;
        race.event('lap-time', [car.idx], timed.lap);
      }
    }
  },

  command: () => 'no calls in qualifying',

  drive(_race, car, target) {
    if (car.finished) return;
    // Waiting for its turn. `parked` tells the engine that this is no jam.
    car.parked = !car.ext.timed!.out;
    if (car.parked) target.v = 0;
    // Flat out in clean air, as the leader of a race is.
    else target.v = Math.min(target.v * (1 - partsSlow(car.ext.parts)), alone(car.v));
  },
  // A car on its out lap lets a car on its timed lap by; otherwise they leave each other alone.
  mayPass: (_race, car, other) => other.state !== 'drive' || (car.ext.timed!.from !== null && other.ext.timed!.from === null),
  result: (_race, car) => ({ lap: car.ext.timed!.lap, parts: car.ext.parts }),
  // The engine asks as the car crosses the line, a step before its lap is worked out here.
  isFinished: (_race, car) => car.ext.timed!.lap !== null || car.lap >= numbers.outLaps + 1,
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
  /** waiting on the grid, on its out lap or timed lap, done, or stopped: out of the session without a lap. */
  state: 'waiting' | 'out' | 'timed' | 'done' | 'stopped';
}

/**
 * The order of a timed session at time `t`, from its events and what the cars have driven: works on a finished
 * timeline and on one that is still running. `progress` gives each car's metres at `t` (the engine's `sampleCar`).
 */
export function timedStandings(events: readonly RaceEvent[], cars: number, t: number, lapLength: number, progress: (car: number) => number): TimedStanding[] {
  const lap: (number | null)[] = Array.from({ length: cars }, () => null);
  const out = Array.from({ length: cars }, () => false);
  const stopped = Array.from({ length: cars }, () => false);
  for (const e of events) {
    if (e.t > t) continue;
    if (e.type === 'lap-time') lap[e.cars[0]!] = e.value!;
    if (e.type === 'out') out[e.cars[0]!] = true;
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
      state: time !== null ? 'done' : stopped[car] ? 'stopped' : !out[car] ? 'waiting' : progress(car) >= numbers.outLaps * lapLength ? 'timed' : 'out',
    }));
}

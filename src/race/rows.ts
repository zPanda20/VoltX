/** The numbers behind the timing tower and the results, without the page. */
import type { CarResult, Standing, TimelineView } from 'race-manager-3d-engine';
import { FLAG, blankSample, sampleCar, sampleChannel } from 'race-manager-3d-engine';
import { CALLS, PARTS, timedStandings, unpackDoing, unpackHubs, unpackParts, type Doing, type EnergyCall, type Parts, type QualifyingLap, type Session, type StreetResult, type TimedStanding, type Wheel } from '../../shared/street.ts';
import { gapWords, lapWords, raceWords } from './story.ts';

export interface TowerRow {
  car: number;
  position: number;
  /** Places won since the grid: negative for lost. */
  moved: number;
  /** "Leader", "+1.3", "Pit", "Out"... */
  gap: string;
  /** Share of the battery left, 0 to 1. */
  energy: number;
  damage: Parts;
  /** Wheels with a bent hub, and whether it has a puncture. */
  hubs: Wheel[];
  flat: boolean;
  /** 0 nothing wrong, 1 something bent, 2 something broken off. */
  hurt: 0 | 1 | 2;
  /** Lift and coast, attacking, leaning on a car, standing in its box. */
  doing: Doing;
  /** The team's live call. */
  call: EnergyCall;
  inPit: boolean;
  out: boolean;
  finished: boolean;
  /** In a timed session: its lap, and whether it waits, is on its out lap, on its timed lap, or is done. */
  timed?: Pick<TimedStanding, 'lap' | 'state'>;
}

/** How bad the worst of it is. */
export const hurtOf = (parts: Parts, hubs = 0, flat = false): 0 | 1 | 2 => Math.max(flat ? 2 : hubs ? 1 : 0, ...PARTS.map((part) => parts[part] ?? 0)) as 0 | 1 | 2;

/**
 * @param order standingsAt(view, t)
 * @param interval gaps to the car ahead instead of to the leader
 */
export function towerRows(view: TimelineView, t: number, order: readonly Standing[], interval: boolean): TowerRow[] {
  const leaderLap = order[0]?.lap ?? 0;
  /** The biggest gap so far down the order. Off the grid a car can be measured a moment ahead of the one in front. */
  let behind = 0;
  return order.map((s, i) => {
    const packed = sampleChannel(view, t, s.car, 'damage');
    const [damage, hubs] = [unpackParts(packed), unpackHubs(packed)];
    const flat = (sampleCar(view, t, s.car, sample).flags & FLAG.puncture) > 0;
    let gap: string;
    if (s.retired) gap = 'Out';
    else if (i === 0) gap = s.finished ? 'Winner' : t < view.startTime ? '' : 'Leader';
    else if (s.onBranch && !s.finished) gap = 'Pit';
    else if (s.gap === null) gap = '';
    else if (!s.finished && leaderLap - s.lap > 1) gap = `+${leaderLap - s.lap - 1} lap${leaderLap - s.lap > 2 ? 's' : ''}`;
    else {
      const before = behind;
      behind = Math.max(behind, s.gap);
      gap = gapWords(interval ? behind - before : behind);
    }
    return {
      car: s.car,
      position: s.position,
      moved: s.retired ? 0 : s.car + 1 - s.position,
      gap,
      energy: Math.min(1, Math.max(0, sampleChannel(view, t, s.car, 'energy'))),
      damage,
      hubs,
      flat,
      hurt: hurtOf(damage, hubs.length, flat),
      doing: unpackDoing(s.retired || s.finished ? 0 : sampleChannel(view, t, s.car, 'doing')),
      call: CALLS[sampleChannel(view, t, s.car, 'call')] ?? 'hold',
      inPit: s.onBranch && !s.finished && !s.retired,
      out: s.retired,
      finished: s.finished,
    };
  });
}

/** Short enough for the tower of a phone. */
const TIMED_WORDS: Record<TimedStanding['state'], string> = { waiting: '', out: 'Out lap', timed: 'Flying', done: '', stopped: 'Out' };
const TIMED_CARD: Record<TimedStanding['state'], string> = { waiting: 'Waiting', out: 'Out lap', timed: 'Flying lap', done: 'No time', stopped: 'Out' };
const sample = blankSample();

/**
 * The tower of a timed session: quickest lap first, then the cars still without one in the order they go out.
 * The quickest shows its lap, the others what they are short of it.
 * @param lapLength of the track (m)
 */
export function timedRows(view: TimelineView, t: number, lapLength: number): TowerRow[] {
  const lines = timedStandings(view.events, view.carCount, t, lapLength, (car) => sampleCar(view, t, car, sample).progress);
  return lines.map((line) => {
    const damage = unpackParts(sampleChannel(view, t, line.car, 'damage'));
    const out = line.state === 'stopped';
    return {
      car: line.car,
      position: line.position,
      moved: 0,
      gap: out ? 'Out' : line.lap === null ? TIMED_WORDS[line.state] : line.position === 1 ? lapWords(line.lap) : `+${(line.gap ?? 0).toFixed(3)}`,
      // No energy is counted in qualifying.
      energy: 1,
      damage,
      hubs: [],
      flat: false,
      hurt: hurtOf(damage),
      doing: unpackDoing(0),
      call: 'hold',
      inPit: false,
      out,
      finished: line.state === 'done',
      timed: { lap: line.lap, state: line.state },
    };
  });
}

/** Seconds the lift and coast mark stays once it is up: many spells are shorter than the eye can read. */
export const COAST_SHOWN = 0.5;

/**
 * Keeps `doing.rolling` up for at least COAST_SHOWN seconds of the race. `until` is the caller's memory, one number a car.
 */
export function holdCoast(rows: TowerRow[], t: number, until: number[]): void {
  for (const row of rows) {
    if (row.doing.rolling) until[row.car] = t + COAST_SHOWN;
    else {
      const left = (until[row.car] ?? -Infinity) - t;
      // Not after a jump back in time, and not for a car that has stopped racing.
      row.doing.rolling = left > 0 && left <= COAST_SHOWN && !row.out && !row.finished;
    }
  }
}

/** What a car is up to, in the two or three words there is room for. */
export function doingWords(row: TowerRow): string {
  if (row.out) return 'Out';
  if (row.timed) return row.timed.lap !== null ? 'Lap time' : TIMED_CARD[row.timed.state];
  if (row.doing.inBox) return 'In the box';
  if (row.inPit) return 'In the pits';
  if (row.doing.crossing) return 'Going for Attack Mode';
  if (row.doing.leaning) return 'Elbows out';
  if (row.doing.diving) return 'Going to dive';
  if (row.doing.swapping) return 'Letting past';
  if (row.doing.attackMode) return 'Attack Mode';
  if (row.doing.attacking) return 'Attacking';
  if (row.doing.rolling) return 'Lift and coast';
  if (row.flat) return 'Puncture';
  if (row.hurt) return row.hurt === 2 ? 'Broken part' : 'Bent part';
  return row.call === 'hold' ? 'Battery' : `Call: ${row.call}`;
}

export interface ResultRow {
  car: number;
  position: number;
  /** The winner's race time, the others' gap, or why there is none. */
  time: string;
  /** Seconds of penalty in that time. */
  penalty: number;
  grid: number;
  moved: number;
  best: string;
  /** Nobody went quicker. */
  fastest: boolean;
  /** Battery left, in whole percent. */
  energy: number;
  stops: number;
  hurt: 0 | 1 | 2;
  out: boolean;
}

/** `results` best first, as raceResults gives them. */
export function resultRows(results: readonly CarResult[]): ResultRow[] {
  const winner = results[0]?.totalTime ?? null;
  const quickest = Math.min(...results.map((r) => r.bestLap ?? Infinity));
  return results.map((r) => {
    const extra = r.extra as Partial<StreetResult> | undefined;
    const out = r.status === 'dnf';
    let time: string;
    if (out) time = 'Out';
    else if (r.totalTime === null) time = '';
    else if (r.lapsDown > 0) time = `+${r.lapsDown} lap${r.lapsDown > 1 ? 's' : ''}`;
    else if (r.position === 1 || winner === null) time = raceWords(r.totalTime);
    else time = gapWords(r.totalTime - winner);
    return {
      car: r.car,
      position: r.position,
      time,
      penalty: r.penalty,
      grid: r.gridPosition,
      moved: out ? 0 : r.gridPosition - r.position,
      best: r.bestLap === null ? '' : lapWords(r.bestLap),
      fastest: r.bestLap !== null && r.bestLap === quickest,
      energy: Math.round((extra?.energy ?? 0) * 100),
      stops: extra?.stops ?? 0,
      hurt: extra?.parts ? hurtOf(extra.parts, extra.hubs) : 0,
      out,
    };
  });
}

export interface TimedResultRow {
  /** Its place in the session's `setup.entries`. */
  car: number;
  position: number;
  /** Its lap, or "No time". */
  lap: string;
  /** What it is short of the quickest: empty for the quickest and for a car without a lap. */
  gap: string;
  /** In the shootout: the lap from its group that got it there. */
  before: string;
  /** In a group: quick enough for the shootout as things stand. */
  through: boolean;
}

/**
 * @param laps lapsOf(session, events): quickest first
 * @param through the event's entries that would be in the shootout now
 */
export function timedResultRows(session: Session, laps: readonly QualifyingLap[], through: ReadonlySet<number> = new Set()): TimedResultRow[] {
  const best = laps[0]?.time ?? null;
  return laps.map((lap, i) => {
    const car = session.entries.indexOf(lap.entry);
    const before = session.before?.find((earlier) => earlier.entry === lap.entry)?.time ?? null;
    return {
      car,
      position: i + 1,
      lap: lap.time === null ? 'No time' : lapWords(lap.time),
      gap: lap.time === null || best === null || i === 0 ? '' : `+${(lap.time - best).toFixed(3)}`,
      before: before === null ? '' : lapWords(before),
      through: lap.time !== null && through.has(lap.entry),
    };
  });
}

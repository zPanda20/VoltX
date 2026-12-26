/** The numbers behind the timing tower and the results, without the page. */
import type { CarResult, Standing, TimelineView } from 'race-manager-3d-engine';
import { sampleChannel } from 'race-manager-3d-engine';
import { CALLS, PARTS, unpackDoing, unpackParts, type Doing, type EnergyCall, type Parts, type StreetResult } from '../../shared/street.ts';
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
  /** 0 nothing wrong, 1 something bent, 2 something broken off. */
  hurt: 0 | 1 | 2;
  /** Lift and coast, attacking, in a hip check, standing in its box. */
  doing: Doing;
  /** The team's live call. */
  call: EnergyCall;
  inPit: boolean;
  out: boolean;
  finished: boolean;
}

export const hurtOf = (parts: Parts): 0 | 1 | 2 => Math.max(0, ...PARTS.map((part) => parts[part] ?? 0)) as 0 | 1 | 2;

/**
 * @param order standingsAt(view, t)
 * @param interval gaps to the car ahead instead of to the leader
 */
export function towerRows(view: TimelineView, t: number, order: readonly Standing[], interval: boolean): TowerRow[] {
  const leaderLap = order[0]?.lap ?? 0;
  /** The biggest gap so far down the order. Off the grid a car can be measured a moment ahead of the one in front. */
  let behind = 0;
  return order.map((s, i) => {
    const damage = unpackParts(sampleChannel(view, t, s.car, 'damage'));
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
      hurt: hurtOf(damage),
      doing: unpackDoing(s.retired || s.finished ? 0 : sampleChannel(view, t, s.car, 'doing')),
      call: CALLS[sampleChannel(view, t, s.car, 'call')] ?? 'hold',
      inPit: s.onBranch && !s.finished && !s.retired,
      out: s.retired,
      finished: s.finished,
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
  if (row.doing.inBox) return 'In the box';
  if (row.inPit) return 'In the pits';
  if (row.doing.leaning) return 'Hip check';
  if (row.doing.attacking) return 'Attacking';
  if (row.doing.rolling) return 'Lift and coast';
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
      hurt: extra?.parts ? hurtOf(extra.parts) : 0,
      out,
    };
  });
}

/** The numbers behind the timing tower and the results, without the page. */
import type { CarResult, Standing, TimelineView } from 'race-manager-3d-engine';
import { sampleChannel } from 'race-manager-3d-engine';
import { brokenness, CHANNEL, damageFrom, extraOf, type Damage } from './session.ts';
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
  damage: Damage;
  /** 0 nothing wrong, 1 something bent, 2 something broken off. */
  hurt: 0 | 1 | 2;
  inPit: boolean;
  out: boolean;
  finished: boolean;
}

export const hurtOf = (damage: Damage): 0 | 1 | 2 => (brokenness(damage) === 0 ? 0 : Object.values(damage).some((level) => level === 2) ? 2 : 1);

/**
 * @param order standingsAt(view, t)
 * @param interval gaps to the car ahead instead of to the leader
 */
export function towerRows(view: TimelineView, t: number, order: readonly Standing[], interval: boolean): TowerRow[] {
  const leaderLap = order[0]?.lap ?? 0;
  return order.map((s, i) => {
    const damage = damageFrom(sampleChannel(view, t, s.car, CHANNEL.damage));
    let gap: string;
    if (s.retired) gap = 'Out';
    else if (i === 0) gap = s.finished ? 'Winner' : t < view.startTime ? '' : 'Leader';
    else if (s.onBranch && !s.finished) gap = 'Pit';
    else if (s.gap === null) gap = '';
    else if (!s.finished && leaderLap - s.lap > 1) gap = `+${leaderLap - s.lap - 1} lap${leaderLap - s.lap > 2 ? 's' : ''}`;
    else gap = gapWords(interval ? s.gap - (order[i - 1]!.gap ?? 0) : s.gap);
    return {
      car: s.car,
      position: s.position,
      moved: s.retired ? 0 : s.car + 1 - s.position,
      gap,
      energy: Math.min(1, Math.max(0, sampleChannel(view, t, s.car, CHANNEL.energy))),
      damage,
      hurt: hurtOf(damage),
      inPit: s.onBranch && !s.finished && !s.retired,
      out: s.retired,
      finished: s.finished,
    };
  });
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
    const extra = extraOf(r.extra);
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
      energy: Math.round(extra.energy * 100),
      stops: extra.stops,
      hurt: hurtOf(extra.parts),
      out,
    };
  });
}

/**
 * The safety car. It comes out for a car that has stopped, in place of a full course yellow, and the field closes up
 * behind it: every lead is gone when it goes in. It isn't one of the engine's cars, only a place on the lap and a
 * speed. The leader drives behind it, the others catch up in their order, and the pages draw it.
 *
 * It waits at a marshals' post ahead of the leader: from the pits it would take most of a lap to be picked up.
 */
import { TICK, type Car, type DriveTarget, type Race } from 'race-manager-3d-engine';
import config from '../../../config/street.json' with { type: 'json' };
import type { StreetCar, StreetRace } from '../index.ts';
import type { Yellow } from './yellow.ts';

/** `until` of a yellow whose safety car isn't going in yet. A number, because the race's state has to survive JSON. */
export const OPEN = 1e9;

const { safety: numbers } = config.conditions;

export interface SafetyCar {
  /** Metres it is into the race, counted like a car's `progress`. Null until it is on the road. */
  at: number | null;
  v: number;
  /** When the marshals have cleared the track. */
  cleared: number;
}

type R = Race<StreetCar, StreetRace>;
type C = Car<StreetCar>;

/** Is there enough left of the race for one, and does this stop need it? `draw`: 0 to 1. */
export function comesOut(race: R, draw: number): boolean {
  const leader = Math.max(...race.cars.map((car) => car.progress));
  return draw < numbers.share && leader < (race.setup.laps - numbers.lastLaps) * race.lapLength;
}

/** Once a step while it is out: where it is, and is the field together? */
export function leadsField(race: R, now: Yellow, safety: SafetyCar): void {
  const queue = (now.order ?? race.order).map((idx) => race.cars[idx]!).filter((car) => race.racing(car) && car.path === 'main' && !car.ext.empty);
  const leader = queue[0];
  if (!leader) return;
  safety.at ??= leader.progress + numbers.ahead;
  if (race.t >= now.until - numbers.ends) {
    // Its lights are out: it drives away, and the leader sets the pace.
    safety.v = Math.min(numbers.leaves, safety.v + 6 * TICK);
  } else {
    // It waits for a leader who has fallen back, in a slow corner say.
    const gap = safety.at - leader.progress - numbers.gap;
    const wants = Math.min(numbers.speed, Math.max(0, numbers.speed + 2 - gap * 0.15));
    safety.v += Math.max(-4 * TICK, Math.min(4 * TICK, wants - safety.v));
    const together = queue.every((car, i) => i === 0 || queue[i - 1]!.progress - car.progress < numbers.closedUp) && gap < numbers.closedUp;
    // However long the gaps take to close, never before the track is clear.
    if (now.until === OPEN && race.t >= safety.cleared && (together || race.t >= now.from + numbers.longest)) now.until = race.t + numbers.ends;
  }
  safety.at += safety.v * TICK;
}

/**
 * Is the end of the pit lane shut for this car? It is from when the safety car leads the field until the last car of the
 * line has gone by, also when it goes green meanwhile. Otherwise a stop would cost nothing where the lane is a short cut.
 */
export function mustWait(race: R, car: C): boolean {
  const near = config.vehicle.length + 1;
  // Where it will be when it joins the lap, however long the way there is.
  const lane = race.track.branch('pit')!;
  const joins = car.progress + (1 - car.s / lane.path.length) * lane.bypassed;
  return race.cars.some((other) => {
    if (other === car || other.path !== 'main' || !race.racing(other) || other.state !== 'drive' || other.ext.empty) return false;
    const behind = joins - other.progress;
    // A car half a lap back isn't coming by: it has been lapped.
    return behind > -near && behind < race.lapLength / 2;
  });
}

/** In `drive`, for a car on the lap: catch up with whoever is ahead, then follow. */
export function behindSafetyCar(race: R, car: C, target: DriveTarget, now: Yellow, safety: SafetyCar): void {
  const place = now.order?.indexOf(car.idx) ?? -1;
  let ahead: { at: number; v: number } | null = null;
  for (let i = place - 1; i >= 0 && !ahead; i--) {
    const other = race.cars[now.order![i]!]!;
    if (!other.ext.empty) ahead = { at: other.progress, v: other.v };
  }
  const leads = !ahead;
  if (!ahead && safety.at !== null && race.t < now.until - numbers.ends) ahead = { at: safety.at, v: safety.v };
  let v = leads ? numbers.speed : numbers.catches;
  if (ahead) {
    const room = ahead.at - car.progress - (leads ? numbers.gap : config.vehicle.length + numbers.queue);
    // As fast as still lets it slow down gently to the speed of the one ahead.
    v = Math.min(numbers.catches, room > 0 ? Math.sqrt(ahead.v * ahead.v + 2 * numbers.slows * room) : ahead.v * 0.9);
  }
  // Coming down from racing speed it brakes no harder than in the warning.
  target.v = Math.min(target.v, Math.max(v, car.v - config.conditions.yellow.slows * TICK));
}

/**
 * What a car's battery will do from here to the flag under a call, on paper: the same sums a driver does in energy.ts,
 * for a car that runs in the field. It only looks: nothing here changes a race.
 */
import config from '../../config/street.json' with { type: 'json' };
import { attackLift, callKeeps, forLaps, liftFor, planned, tired, type EnergyCall, type EnergyMap, type EnergyPlan } from './energy.ts';
import { batteries, refilled, tankAt, type StopPlan } from './series/stops.ts';

const { energy: numbers } = config;
/** Steps in a lap. */
const STEPS = 20;
/** What a lap in the field takes against one in clean air: most cars have a tow for most of it. Measured at Monaco, Bern and Tempelhof. */
const TOWED = 0.93;

/** The car now. A car on the grid: `{ work: 0, energy: 1, uses: 1, attacked: 0 }`. */
export interface BatteryNow {
  /** Laps done, counted in work (`workDone`). */
  work: number;
  /** Share of the battery left. */
  energy: number;
  /** How thirsty the car is, against an average one. */
  uses: number;
  /** How long it has been attacking (laps). */
  attacked: number;
}

export interface Forecast {
  /** Share of the battery each lap still takes, by lap from 0. The present lap counts from here on, laps that are done are 0. */
  laps: number[];
  /** Laps done when the battery is empty, or null if it lasts. */
  dry: number | null;
  /** Laps, from 0, on which the call moves the car off its plan. */
  called: boolean[];
}

/** What is left in the battery at this point when a car is right on its plan. `stop`: the compulsory stop as it is planned, not made yet. */
function onPlan(map: EnergyMap, plan: EnergyPlan, laps: number, stop: StopPlan | null, work: number): number {
  const { done, laps: to, map: tank } = tankAt(map, laps, stop, 0, work);
  const share = planned(plan, Math.min(1, done / to), to, tank);
  return stop?.kind === 'boost' ? share * batteries(stop, laps) - (stop.made === null ? refilled('boost', 0, 0, laps) : 0) : share * (stop?.kind === 'swap' && stop.made !== null ? refilled('swap', 0, laps - stop.made, laps) : 1);
}

/**
 * What a plan gives each lap: `uses` are shares of the battery, by lap from 0, and `left` is what is in it at the end of each.
 * With a compulsory stop the battery is fuller after it.
 */
export function planOf(map: EnergyMap, plan: EnergyPlan, laps: number, stop: StopPlan | null = null): { uses: number[]; left: number[] } {
  const due = stop && { ...stop, made: null, at: (stop.made ?? stop.at - 1 + stop.out) + 1 - stop.out };
  const at = stop ? (stop.made ?? stop.at - 1 + stop.out) : Infinity;
  const made = stop && { ...stop, made: at };
  // Right at the stop, before it and after it.
  const [before, after] = stop ? [onPlan(map, plan, laps, due, at - 1e-9), onPlan(map, plan, laps, made, at)] : [0, 0];
  const point = (work: number) => (work < at ? onPlan(map, plan, laps, due, work) : onPlan(map, plan, laps, made, work));
  const left = Array.from({ length: laps }, (_, lap) => point(lap + 1));
  const uses = left.map((end, lap) => point(lap) - end + (at > lap && at <= lap + 1 ? after - before : 0));
  return { uses, left };
}
export const planLaps = (map: EnergyMap, plan: EnergyPlan, laps: number, stop: StopPlan | null = null): number[] => planOf(map, plan, laps, stop).uses;

/** The share of a flat-out lap's energy that a lap with this lift takes. */
function shareWith({ shares }: EnergyMap, lift: number): number {
  const at = Math.min(shares.length - 1.001, Math.max(0, lift / numbers.liftStep));
  const from = Math.floor(at);
  return shares[from]! + (shares[from + 1]! - shares[from]!) * (at - from);
}

export function forecast(map: EnergyMap, plan: EnergyPlan, laps: number, call: EnergyCall, now: BatteryNow, compulsory: StopPlan | null = null): Forecast {
  const uses = Array.from({ length: laps }, () => 0);
  const called = uses.map(() => false);
  let { energy, attacked } = now;
  let attacking = false;
  let stop = compulsory;
  for (let work = now.work; work < laps - 1e-6; ) {
    const lap = Math.floor(work + 1e-6);
    const pits = stop?.made === null ? stop.at - 1 + stop.out : Infinity;
    if (stop && work >= pits - 1e-6) {
      energy = refilled(stop.kind, energy, laps - work, laps);
      if (stop.kind === 'swap') attacked = 0;
      stop = { ...stop, made: work };
      continue;
    }
    const step = Math.min(1 / STEPS, laps - work, lap + 1 - work, pits - work);
    const { left, done, laps: to, map: tank } = tankAt(map, laps, stop, energy, work);
    const spare = (left - planned(plan, done / to, to, tank)) / tank.saving;
    attacking = call === 'attack' && (work < laps - numbers.finale || spare > (attacking ? 0 : numbers.attackAgain * forLaps(laps)));
    const ahead = Math.max(0.03, Math.min(1, to - done));
    // Whoever is behind its plan after an attack is back to the plan first.
    const kept = (call === 'attack' ? 0 : callKeeps(call)) * tank.saving * Math.max(0, Math.min(1, ((to - done - ahead) * forLaps(laps)) / numbers.keepFor));
    const wants = ((left - kept - planned(plan, Math.min(1, (done + ahead) / to), to, tank)) * tank.battery) / (ahead * tank.lap * now.uses);
    const lift = liftFor(map, wants) * (attacking ? attackLift(attacked) : 1);
    const used = ((shareWith(map, lift) * map.lap * TOWED) / map.battery) * now.uses * (1 + (attacking ? numbers.attackHeat * tired(attacked) : 0)) * step;
    if (attacking || kept >= callKeeps('save') * tank.saving) called[lap] = true;
    if (used >= energy) {
      uses[lap]! += energy;
      return { laps: uses, dry: work + (step * energy) / used, called };
    }
    uses[lap]! += used;
    energy -= used;
    attacked = Math.max(0, attacked + (attacking ? step : -step));
    work += step;
  }
  return { laps: uses, dry: null, called };
}

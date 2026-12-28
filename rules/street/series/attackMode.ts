/**
 * Attack Mode: a zone on the outside of a slow corner. A car that drives through it loses a little time, and often a place,
 * and then has more power for a while. Every car has to use it a set number of times.
 */
import { TICK, type Car, type DriveTarget, type Race } from 'race-manager-3d-engine';
import config from '../../../config/street.json' with { type: 'json' };
import { underYellow } from '../conditions/yellow.ts';
import type { StreetCar, StreetRace } from '../index.ts';
import { comesIn } from '../pits.ts';
import { TIMINGS, type Timing } from './index.ts';
import { stopDue, stopsAt } from './stops.ts';

const { attackMode: numbers } = config.series;

type R = Race<StreetCar, StreetRace>;
type C = Car<StreetCar>;

/** Room to the edge of the road from the middle of a car (m), as in the engine. */
const EDGE = 1.1;

/** Where it is: from and to along the lap (m), and on which side of the road (+1 right). A picture can draw it from this. */
export interface ModeZone {
  from: number;
  to: number;
  side: number;
  /** How far from the middle of the road, to that side (m). */
  d: number;
  /** The speed through it (m/s). */
  speed: number;
}

/** One car's Attack Mode. */
export interface ModeUse {
  /** Seconds of extra power left, or 0. */
  left: number;
  used: number;
  /** For each use: from how far into the race the driver means to take it, as a share of the distance. */
  plan: number[];
  /** The live call: take it the next time round, wait (until its last chance), or null for the driver's own plan. */
  told: 'take' | 'wait' | null;
  /** On its way through the zone. */
  goes: boolean;
  /** The last lap for whose zone it has made up its mind. */
  asked: number;
}

/**
 * The zone of this track: `attackZone` in the track's data (metres along the lap), or else the slow corner with the longest run
 * after it to use the power on. Never beside the pit lane's ways in and out, where cars line up,
 * and never right after another corner: there is no room to move over. Null when no corner will do.
 */
export function findZone(race: R): ModeZone | null {
  const { main } = race.cars[0]!.lines.lines;
  const { path, corners, vCap, d } = main!;
  const { length } = path;
  const given = (race.track.def.data as { attackZone?: number } | undefined)?.attackZone;
  const pit = race.track.branch('pit');
  const { zones } = race.state.energy!;
  const after = (from: number, to: number) => (((to - from) % length) + length) % length;
  let best: ModeZone | null = null;
  let score = 0;
  for (const { apex, dir } of corners) {
    const i = path.indexAt(apex);
    const speed = vCap[i]!;
    // How far off the racing line the outside of the road is there.
    const off = path.halfAt(apex) - EDGE + dir * d[i]!;
    if (given === undefined) {
      const beside = pit && after(pit.out.mainS - numbers.clearOfPits, apex) < after(pit.out.mainS - numbers.clearOfPits, pit.in.mainS + numbers.clearOfPits);
      if (speed > numbers.slowest || off < numbers.offLine || beside || corners.some((other) => other.apex !== apex && after(other.apex, apex) < numbers.clearBefore)) continue;
    }
    const run = Math.min(...zones.map(({ brake }) => after(apex, brake)));
    const now = given === undefined ? run : length - Math.min(after(given, apex), after(apex, given));
    if (now <= score) continue;
    score = now;
    best = { from: (apex - numbers.before + length) % length, to: (apex + numbers.after) % length, side: -dir, d: Math.min(path.halfAt(apex) - EDGE - 0.2, numbers.offLine - dir * d[i]!), speed: speed * (1 - numbers.loses) };
  }
  return best;
}

export function planModes(race: R): void {
  for (const car of race.cars) {
    const drawn = TIMINGS[Math.floor(race.rng() * TIMINGS.length)]!;
    const asked = (car.entry.calls as { attackMode?: unknown } | undefined)?.attackMode;
    const timing: Timing = TIMINGS.find((t) => t === asked) ?? drawn;
    // Not everyone on the same lap: a little earlier or later than the others with that plan.
    const by = (race.rng() - 0.5) * numbers.spread;
    car.ext.series!.mode = { left: 0, used: 0, plan: numbers.plans[timing].map((share) => share + by), told: null, goes: false, asked: -1 };
  }
}

/** Is Attack Mode to be had now? Not under a yellow, or the power would be gone before the green. */
const allowed = (race: R, car: C): boolean => !underYellow(race) && car.path === 'main' && car.state === 'drive' && !car.finished && !car.ext.empty && !car.ext.slide && !car.ext.dive;

/** Metres from the car to the middle of the zone. */
function toZone(race: R, car: C, { from }: ModeZone): number {
  return (((from + numbers.before - car.s) % race.lapLength) + race.lapLength) % race.lapLength;
}

/** The lap on which it comes to the zone next: past it, or with the zone just after the line, that is the lap after this one. */
const zoneLap = (race: R, car: C, { from }: ModeZone): number => car.lap + (car.s > (from + numbers.before) % race.lapLength ? 1 : 0);

/** How far round the lap the way into the pits begins (m). */
const pitsAt = (race: R): number => race.track.branch('pit')?.out.mainS ?? 0;
/** Does a car that stops on a lap come through the zone first, and take the power into the pit lane? */
const zoneBeforePits = (race: R): boolean => (race.state.series!.zone!.from + numbers.before) % race.lapLength < pitsAt(race);
/** Does it go into the pits on `lap`, the one on which it reaches the zone, or before it gets there? */
function stopsOn(race: R, car: C, lap: number): boolean {
  if (lap === car.lap) return zoneBeforePits(race) && comesIn(race, car);
  return (car.s < pitsAt(race) && comesIn(race, car)) || (zoneBeforePits(race) && stopDue(car) && stopsAt(race, car) === lap);
}

/** Does it go for the zone this time round, on `lap`? Asked once a lap. */
function wants(race: R, car: C, mode: ModeUse, lap: number): boolean {
  if (mode.used >= numbers.uses) return false;
  if (mode.told === 'take') return true;
  const { laps } = race.setup;
  // On the last lap there is no time to use it up.
  if (lap >= laps) return false;
  // The laps after this one on which it still can. The one on which it stops is no good: half of it would go to waste in the pit lane.
  const later = laps - 1 - lap - (zoneBeforePits(race) && stopDue(car) && stopsAt(race, car) > lap ? 1 : 0);
  // It needs one for each use that is left, whatever the team says.
  if (later < numbers.uses - mode.used) return true;
  if (mode.told === 'wait') return false;
  if (stopsOn(race, car, lap)) return false;
  const over = car.progress / (laps * race.lapLength) - mode.plan[mode.used]!;
  if (over < 0) return false;
  // Its lap has come. With a car right behind, going wide gives the place away, so a driver waits a lap for a gap, but not for ever.
  const gap = Math.min(...race.cars.filter((o) => o !== car && o.path === 'main' && race.racing(o) && o.progress < car.progress).map((o) => car.progress - o.progress));
  return over > numbers.waits / laps || gap > numbers.gapBehind * car.v;
}

/** Once a step: who goes for it, who has got it, and whose power has run out. */
export function modes(race: R): void {
  const zone = race.state.series!.zone!;
  for (const car of race.cars) {
    const mode = car.ext.series!.mode!;
    if (mode.left > 0) {
      mode.left = race.racing(car) ? Math.max(0, mode.left - TICK) : 0;
      if (mode.left === 0) race.event('attack-mode-over', [car.idx], mode.used);
    }
    const ahead = toZone(race, car, zone);
    if (!mode.goes) {
      const lap = zoneLap(race, car, zone);
      if (ahead > numbers.decides || ahead < numbers.decides / 2 || lap < numbers.fromLap || !allowed(race, car)) continue;
      // On a short lap the last one may still run when it gets there. A few seconds of that are worth giving up.
      if (mode.left - ahead / Math.max(1, car.v) > numbers.renews) continue;
      // It asks itself once, but a call that comes a moment later still counts.
      if (mode.asked === lap && mode.told !== 'take') continue;
      mode.asked = lap;
      mode.goes = wants(race, car, mode, lap);
      continue;
    }
    if (!allowed(race, car)) {
      mode.goes = false;
      continue;
    }
    // Through the middle of the zone it has to be well out, or it has missed it: another car may be in the way.
    if (ahead < race.lapLength / 2) continue;
    mode.goes = false;
    if (zone.side * car.d < zone.d - numbers.wide) {
      race.event('attack-mode-missed', [car.idx], car.lap);
      continue;
    }
    mode.used++;
    mode.told = null;
    mode.left = numbers.seconds;
    race.event('attack-mode', [car.idx], mode.used);
  }
}

/** Is it on the way over to the zone, or in it? Then it does nothing else. */
export function crossing(race: R, car: C): boolean {
  const mode = car.ext.series?.mode;
  const zone = race.state.series?.zone;
  if (!mode || !zone || car.path !== 'main') return false;
  const ahead = toZone(race, car, zone);
  // Past the middle it has its power already, and stays out to the end of the zone.
  return mode.goes ? ahead <= numbers.movesOver : ahead > race.lapLength - numbers.after && mode.left > numbers.seconds - 3;
}

/** Metres that `other` is ahead of the car along the road. */
const aheadOf = (other: C, car: C): number => (other.x - car.x) * car.tx + (other.z - car.z) * car.tz;
/** Cars this close along the road (m) are in each other's way. A little more than the engine's own idea of alongside. */
const BESIDE = config.vehicle.length + 2;

/**
 * A car beside one that is on its way to the zone keeps to its own side of it. Its racing line swings across the road
 * there, and the engine would have the other make way: it was pushed past the zone and got nothing for it.
 */
function leavesRoom(race: R, car: C, target: DriveTarget): void {
  if (!race.state.series?.zone || car.path !== 'main') return;
  for (const other of race.cars) {
    if (other === car || !race.racing(other) || !crossing(race, other) || Math.abs(aheadOf(other, car)) > BESIDE) continue;
    const side = Math.sign(car.d - other.d);
    // Nose to tail there is nothing to share.
    if (Math.abs(car.d - other.d) < config.vehicle.width - 0.2) continue;
    const edge = other.d + side * (config.vehicle.width + numbers.room);
    if (side * (target.d - edge) >= 0) continue;
    target.d = edge;
    target.follow = false;
    car.ffW = 0;
  }
}

/** In `drive`: out to the zone and through it, slower than on the line. */
export function throughZone(race: R, car: C, target: DriveTarget): void {
  if (!crossing(race, car)) return leavesRoom(race, car, target);
  const zone = race.state.series!.zone!;
  const ahead = toZone(race, car, zone);
  const inside = ahead > race.lapLength / 2;
  target.follow = false;
  // It has given up on passing and on covering a side. And it lets go of its line: with a car beside it, `battle` had it go on
  // swinging across the road with that, past the zone.
  Object.assign(car, { passSide: 0, passTarget: -1, defendTimer: 0, ffW: 0 });
  target.d = zone.side * Math.min(race.pathOf(car).halfAt(car.s) - EDGE, zone.d);
  target.v = Math.min(target.v, inside || ahead < numbers.before ? zone.speed : Math.max(zone.speed, race.brakingSpeed(car, ahead - numbers.before, zone.speed)));
  // Two that want it side by side: there is room for one, so the one behind drops in behind.
  for (const other of race.cars) {
    const metres = aheadOf(other, car);
    if (other === car || !race.racing(other) || !crossing(race, other) || Math.abs(metres) > BESIDE || Math.abs(car.d - other.d) < config.vehicle.width - 0.2) continue;
    if (metres > 0 || (metres === 0 && other.idx < car.idx)) target.v = Math.min(target.v, other.v - numbers.dropsBack);
  }
}

/** Kilowatts it has on top of the others. */
export const extraPower = (car: C): number => ((car.ext.series?.mode?.left ?? 0) > 0 ? numbers.power : 0);

/** The live call. */
export function callMode(car: C, value: unknown): true | string {
  const mode = car.ext.series?.mode;
  if (!mode) return 'there is no Attack Mode in this race';
  if (value === true) {
    if (mode.used >= numbers.uses) return 'it has used all its Attack Mode';
    if (mode.left > 0) return 'it is in Attack Mode';
    mode.told = 'take';
  } else {
    mode.told = value === false ? 'wait' : null;
    if (value === false) mode.goes = false;
  }
  return true;
}

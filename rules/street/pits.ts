/**
 * The pit lane: a speed limit, one box for each team, and repairs that take time. The two cars of a team share a box,
 * so the second waits behind the first. Tracks without a branch called `pit` have no stops.
 */
import { TICK, type Car, type DriveTarget, type Race, type RacingLine } from 'race-manager-3d-engine';
import config from '../../config/street.json' with { type: 'json' };
import { changeTime, punctureChance, stopUnderYellow, tiresHold, underYellow } from './conditions/index.ts';
import { PUNCTURE, repairTime, slowed, whole } from './damage.ts';
import { losesALap, pull, racingOn, secondsFor, workDone } from './energy.ts';
import { compulsory, limpsIn, served, stands, staysOut, stopDue, swapsCar, tooEarly, untilStop, wantsStop } from './series/stops.ts';
import type { StreetCar, StreetRace } from './index.ts';

const { vehicle, asphalt, pit: numbers } = config;

type R = Race<StreetCar, StreetRace>;
type C = Car<StreetCar>;

interface PitLane {
  boxes: { from: number; spacing: number; count: number; side: number };
  limit: { from: number; to: number };
}
const laneOf = (race: R): PitLane => {
  const { pitBoxes, pitLimit } = race.track.def.data as { pitBoxes: PitLane['boxes']; pitLimit: PitLane['limit'] };
  return { boxes: pitBoxes, limit: pitLimit };
};

/** Teams have their boxes in the order in which they stand in the entries. */
function boxAt(race: R, car: C): number {
  const teams = [...new Set(race.cars.map((c) => c.entry.driver.team))];
  const { from, spacing } = laneOf(race).boxes;
  return from + teams.indexOf(car.entry.driver.team) * spacing;
}

/**
 * What a stop loses on this track before anyone touches the car: a drive through the pit lane on paper, to a halt at
 * the middle box, and back up to speed, against driving past.
 */
export function pitLoss(race: R, car: C): number {
  const branch = race.track.branch('pit');
  if (!branch) return Infinity;
  const { main, pit } = car.lines.lines as { main: RacingLine; pit: RacingLine };
  const { zones } = race.state.energy!;
  const speeds: number[] = [];
  const at: number[] = [];
  const lap = secondsFor(main, zones, 0, (i, v, seconds) => {
    speeds[i] = v;
    at[i] = seconds;
  });
  const count = main.vCap.length;
  const h = main.path.length / count;
  const [out, back] = [branch.out, branch.in].map(({ mainS }) => Math.round(mainS / h) % count) as [number, number];

  // The pit lane, with its limit and a stop. Seen from the back, each place allows what the next one can brake from.
  const { boxes, limit } = laneOf(race);
  const step = pit.path.length / pit.vCap.length;
  const box = Math.round((boxes.from + (boxes.spacing * boxes.count) / 2) / step);
  const caps = Array.from(pit.vCap, (cap, i) => (i === box ? 0 : i * step > limit.from && i * step < limit.to ? Math.min(cap, numbers.speed) : cap));
  for (let i = caps.length - 2; i >= 0; i--) caps[i] = Math.min(caps[i]!, Math.sqrt(caps[i + 1]! * caps[i + 1]! + 2 * asphalt.brake * 0.8 * step));
  let v = Math.min(speeds[out]!, caps[0]!);
  let seconds = 0;
  for (let i = 1; i < caps.length; i++) {
    const to = Math.min(caps[i]!, Math.sqrt(v * v + 2 * pull(v, 0) * step));
    seconds += (2 * step) / Math.max(1, v + to);
    v = to;
  }
  seconds -= (at[back]! - at[out]! + lap) % lap;
  // And until it is as fast as the others again.
  for (let k = 0; k < count; k++) {
    const i = (back + k) % count;
    const next = (i + 1) % count;
    if (v >= speeds[i]! - 0.2) break;
    const to = Math.min(racingOn(main, zones, i, v), main.vCap[next]!);
    seconds += (2 * h) / (v + to) - (2 * h) / (speeds[i]! + speeds[next]!);
    v = to;
  }
  return seconds;
}

/** Seconds in the box for what the car needs: to be put right, and new tires when tires wear. */
const work = (car: C): number => numbers.stand + Math.max(repairTime(car), changeTime(car));

/**
 * What a stop costs in seconds when the car stands this long. The car catches up part of it: the pack ahead is saving energy. Under a yellow it
 * costs less. `usual` is a stop on another lap, with the box free; `now` counts what is left of a teammate's stop, too.
 */
function stopCosts(race: R, car: C, standing: number): { usual: number; now: number } {
  const costs = (stood: number): number => (race.state.pitLoss + stood) * (1 - numbers.wonBack);
  const usual = costs(standing);
  if (!underYellow(race)) return { usual, now: usual };
  const stood = standing + waitsFor(race, car);
  return { usual, now: stopUnderYellow(race, car, costs(stood), stood, boxAt(race, car)) ?? costs(stood) };
}

/** Seconds it would stand behind a teammate who is in the box, or on the way there ahead of it. Under a yellow, when nobody drives faster than another. */
function waitsFor(race: R, car: C): number {
  // For a change of cars there is room for two.
  const stop = race.state.series?.stop;
  if (stop?.kind === 'swap' && stopDue(car) && car.lap >= stop.from) return 0;
  const mate = race.cars.find((c) => c !== car && c.entry.driver.team === car.entry.driver.team);
  if (!mate || !race.racing(mate)) return 0;
  if (mate.path === 'pit' ? mate.ext.stop !== null && mate.ext.stop <= 0 : mate.branch !== 'pit' || mate.branchLap !== mate.lap) return 0;
  const box = boxAt(race, car);
  const way = race.track.branch('pit')!.out.mainS;
  const reaches = (c: C): number => (c.path === 'pit' ? Math.max(0, box - c.s) : ((((way - c.s) % race.lapLength) + race.lapLength) % race.lapLength) + box) / config.conditions.yellow.speed;
  const ahead = reaches(car) - reaches(mate);
  if (ahead <= 0) return 0;
  // On the road `stop` is still that of its last visit.
  const inBox = mate.path === 'pit' ? (mate.ext.stop ?? stands(race, mate, work(mate))) : stopDue(mate) && mate.lap >= stop!.from ? compulsory(race, mate, work(mate)) : work(mate);
  return Math.max(0, inBox - ahead);
}

/** What a puncture somewhere in the laps that are left costs, in seconds: half a lap on it and a stop, or on to the flag when that is close. */
function punctureCosts(race: R, car: C, lapsLeft: number): number {
  const lap = losesALap(race.state.energy!, PUNCTURE);
  return Math.min(lap / 2 + stopCosts(race, car, numbers.stand + changeTime(car)).usual, (lap * lapsLeft) / 2);
}

/**
 * What staying out and what stopping costs this driver by the flag, in seconds. New tires count too: as both sets wear alike from
 * here, the old ones stay behind by what they are worn now. Of the danger of a puncture only what a bent hub adds counts: when drivers counted
 * the danger of worn tires as well, they stopped more often and the field came apart.
 */
export function choice(race: R, car: C): { stay: number; stop: number } {
  // With a compulsory stop to come, the repair can wait for that and costs nothing more there.
  const lapsLeft = untilStop(race, car) ?? race.setup.laps - car.progress / race.lapLength;
  const { wear = 0, hubs = 0 } = car.ext;
  const chance = (bent: number) => punctureChance(wear, bent, lapsLeft / race.setup.laps);
  const danger = hubs && !car.puncture ? (chance(hubs) - chance(0)) * punctureCosts(race, car, lapsLeft) : 0;
  return {
    stay: losesALap(race.state.energy!, 1 - (1 - slowed(car)) * tiresHold(car)) * lapsLeft + danger,
    stop: stopCosts(race, car, work(car)).now,
  };
}

/** Does it turn into the pits when it next comes to them, as things stand? For its compulsory stop, on a call, or because a repair pays. */
export function comesIn(race: R, car: C): boolean {
  const { told } = car.ext;
  return wantsStop(race, car, told, (laps) => losesALap(race.state.energy!, slowed(car)) * laps, () => cheapNow(race, car)) || (told === 'box' && !tooEarly(race, car)) || (told !== 'stay' && wouldStop(race, car));
}

/** Is the compulsory stop so much cheaper now, under a yellow, that a driver makes it a lap early? */
export function cheapNow(race: R, car: C): boolean {
  if (!underYellow(race) || !stopDue(car)) return false;
  const { usual, now } = stopCosts(race, car, compulsory(race, car, work(car)));
  return now < usual - numbers.early;
}

/** The pit entry comes up: in, or once more round? */
export function wantsRepair(race: R, car: C): boolean {
  const comes = comesIn(race, car);
  if (!comes) staysOut(race, car);
  return comes;
}

/** Does the driver want to come in, whatever the team has said? */
export function wouldStop(race: R, car: C): boolean {
  // On the last lap there is nothing to win back.
  if (car.lap >= race.setup.laps - 1) return false;
  if (limpsIn(race, car, losesALap(race.state.energy!, slowed(car)))) return true;
  const { stay, stop } = choice(race, car);
  return stay > stop;
}

export function driveInPit(race: R, car: C, target: DriveTarget): void {
  const { boxes, limit } = laneOf(race);
  if (car.s < limit.to) target.v = Math.min(target.v, car.s > limit.from ? numbers.speed : Math.max(numbers.speed, race.brakingSpeed(car, limit.from - car.s, numbers.speed)));
  if (car.ext.stop !== null && car.ext.stop <= 0) return;
  const box = boxAt(race, car);
  // A teammate in the box: stop behind it. One that has retired there is pushed away and no longer counts.
  const busy = race.cars.some((c) => c !== car && race.racing(c) && c.entry.driver.team === car.entry.driver.team && c.path === car.path && c.s > car.s && c.s < box + 2 && !(c.ext.stop !== null && c.ext.stop <= 0));
  const at = busy ? box - vehicle.length - 1.2 : box;
  if (car.s < at - 40) return;
  if (car.s > at - 25) target.d = boxes.side;
  target.follow = false;
  target.v = Math.min(target.v, car.s > at - 0.3 ? 0 : Math.max(1.5, race.brakingSpeed(car, at - car.s)));
}

/** Once a step: stand, repair and go. */
export function stops(race: R): void {
  for (const car of race.cars) {
    const e = car.ext;
    if (car.path !== 'pit') continue;
    const box = boxAt(race, car);
    if (e.stop === null && car.v < 0.2 && car.s > box - vehicle.length - 2) {
      // Standing still behind a teammate isn't a jam either.
      car.parked = true;
      // For a change of cars the place behind the teammate will do.
      if (car.s < box - 1.5 && !swapsCar(race, car)) {
        const free = !race.cars.some((c) => c !== car && c.path === 'pit' && c.parked && c.s > car.s && c.s < box + 2);
        if (free) car.parked = false;
        continue;
      }
      e.stop = stands(race, car, work(car));
    }
    if (e.stop !== null && e.stop > 0) {
      e.stop -= TICK;
      if (e.stop > 0) continue;
      e.parts = whole();
      car.puncture = false;
      if (e.wear !== undefined) Object.assign(e, { wear: 0, risk: 0, hubs: 0 });
      e.stops++;
      served(race, car, workDone(race.state.energy!, car.progress / race.lapLength));
      car.parked = false;
    }
  }
}

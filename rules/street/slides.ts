/**
 * Cars that slide. Two things start one: losing a hip check (lean.ts), and a driver's mistake.
 *
 * A hip check that was only a lean gives the car a nudge and a small twitch. The harder the bodies met, the further the
 * tail steps out. From `hard` on it is a big slide that the driver has to catch by steering against it, and now and then
 * doesn't: then the car spins, and it may go into the wall.
 *
 * The angle is the engine's own snap (`snapT`, `snapAngle`): the tail steps out, comes back and swings a little the other
 * way, and the front wheels steer against it. The rules only say when, how far and to which side.
 */
import { dmath, type Car, type DriveTarget, type Race } from 'race-manager-3d-engine';
import config from '../../config/street.json' with { type: 'json' };
import { breakPart } from './damage.ts';
import type { StreetCar, StreetRace } from './index.ts';

const { slides: numbers, vehicle } = config;

/** One slide, from the moment it starts. */
export interface Sliding {
  /** Which way the car goes: +1 to the right, -1 to the left. */
  dir: number;
  /** Race time at which it began, from and to which it costs speed, and at which the driver has it back. */
  since: number;
  slowsFrom: number;
  slowsTo: number;
  until: number;
  /** How far across the road it is carried (m). */
  metres: number;
  /** Or it runs all the way to the edge of the road, from here on (its progress, m); else null. */
  edgeFrom: number | null;
  /** Knocked by another car, or the driver's own mistake? */
  hit: boolean;
  /** What it costs, as a share of speed: see slideAlong and scrubbed. */
  loss: number;
  /** When the tail steps out (null: not yet known), and how far (rad); 0 once it has. */
  snapAt: number | null;
  angle: number;
  /** The same of a slide that is showing (rad), or 0: the car stays far enough from the wall for its tail. */
  tail: number;
  /** When the driver loses it for good, or null when it is caught. */
  losesAt: number | null;
}

type R = Race<StreetCar, StreetRace>;
type C = Car<StreetCar>;

/** The engine's snap: out for 0.9 s, then back for 0.6 s. */
const SNAP = 1.5;
/** Room to the edge of the road from the middle of a car (m), as in the engine. */
const EDGE = 1.1;

/** Half a car's diagonal (m), and its angle to the side of the car. */
const CORNER = dmath.hypot(vehicle.length / 2, vehicle.width / 2);
const ACROSS = dmath.atan2(vehicle.width / 2, vehicle.length / 2);
/** Of a snap about this much shows: the engine eases into it. */
const SHOWS = 0.75;

/** How far out the corner of a car stands whose tail is out this far (m). */
const reach = (snap: number): number => Math.max(EDGE, CORNER * dmath.sin(snap * SHOWS + ACROSS));

/** The furthest the tail can be out with this much road beside the middle of the car (rad). A little always shows, even right beside the wall. */
const fits = (room: number): number => Math.max(numbers.atWall, (dmath.atan2(room, Math.sqrt(Math.max(0, CORNER * CORNER - room * room))) - ACROSS) / SHOWS);

const between = (from: number, to: number, share: number): number => from + (to - from) * share;

/** How hard the bodies met, from 0 for a lean to 1 at `hard` m/s and above. */
export const hardness = (force: number): number => Math.max(0, Math.min(1, (force - numbers.soft) / (numbers.hard - numbers.soft)));

/** Pushed off its line by a hip check. `force`: how fast the bodies came together (m/s). */
export function shoved(race: R, car: C, dir: number, force: number, loss: number, seconds: number): void {
  const share = hardness(force);
  const big = share >= 1;
  const { ratings } = car.entry.driver;
  // A driver with good hands saves more of them.
  const loses = big && race.rng() < numbers.lost * (1.5 - (ratings.racecraft + ratings.consistency) / 200);
  const angle = big ? between(numbers.bigFrom, numbers.bigTo, race.rng()) : numbers.twitch + (numbers.bigFrom - numbers.twitch) * share * share;
  car.ext.slide = {
    dir,
    since: race.t,
    // First the car jumps, then it loses speed: or it would drop back before anyone sees why.
    slowsFrom: race.t + numbers.slowsAfter,
    slowsTo: race.t + numbers.slowsAfter + seconds,
    until: race.t + numbers.slowsAfter + seconds,
    metres: between(numbers.metres, numbers.metresHard, share),
    edgeFrom: null,
    hit: true,
    loss,
    snapAt: race.t,
    angle,
    tail: 0,
    losesAt: loses ? race.t + numbers.losesAfter : null,
  };
  if (big) race.event('slide', [car.idx], angle, 'hit');
}

/**
 * The engine has drawn a mistake as the car came to a corner: too fast in. Either the tail steps out in the bend and the
 * driver catches it, or the car runs wide on the way out and all but touches the wall.
 */
function mistake(race: R, car: C): void {
  const tail = race.rng() < numbers.mistakeTail;
  // The engine asks where a corner begins, so it is the next one whose middle comes up.
  const { corners, path } = race.line(car);
  const ahead = (s: number) => (((s - car.s) % path.length) + path.length) % path.length;
  const next = Math.min(...corners.map(({ apex }) => ahead(apex)));
  // Far away: the corner's own has just gone by, so the way out begins here.
  const toApex = next > numbers.apexWithin ? 0 : next;
  car.ext.slide = {
    dir: car.mistakeDir,
    since: race.t,
    slowsFrom: race.t,
    slowsTo: race.t + car.mistakeTimer,
    // Running wide ends at the edge of the road (see slides).
    until: race.t + car.mistakeTimer + (tail ? 0 : numbers.wideFor),
    metres: 3.5,
    edgeFrom: tail ? null : car.progress + toApex,
    hit: false,
    loss: car.mistakeLoss,
    // In the bend, not on the way there. Running wide, it twitches as the driver pulls it back from the wall.
    snapAt: tail ? race.t + numbers.mistakeAfter : null,
    angle: tail ? between(numbers.mistakeFrom, numbers.mistakeTo, race.rng()) : numbers.twitch,
    tail: 0,
    losesAt: null,
  };
  car.mistakeTimer = 0;
}

/** Too late on the brakes for a corner: from its slowest point (`corner`, its progress there) on it runs out to the edge, slower. */
export function runsWide(race: R, car: C, dir: number, corner: number, loss: number): void {
  const away = Math.max(0, corner - car.progress) / Math.max(15, car.v);
  car.ext.slide = {
    dir,
    since: race.t,
    slowsFrom: race.t + away,
    slowsTo: race.t + away + numbers.wideFor,
    until: race.t + away + numbers.wideFor,
    metres: 0,
    edgeFrom: corner,
    hit: false,
    loss,
    snapAt: null,
    angle: numbers.twitch,
    tail: 0,
    losesAt: null,
  };
}

const slows = (race: R, slide: Sliding): boolean => race.t >= slide.slowsFrom && race.t < slide.slowsTo;

/** What a driver's own mistake leaves of the speed the road ahead allows: too fast in, slower out. */
export const scrubbed = (race: R, { ext: { slide } }: C): number => (slide && !slide.hit && slows(race, slide) ? 1 - slide.loss : 1);

/** In `drive`, after everything else: where a sliding car goes, and that a driver who was hit is on the brakes to catch it. */
export function slideAlong(race: R, car: C, target: DriveTarget): void {
  const { slide } = car.ext;
  if (!slide) return;
  const half = race.pathOf(car).halfAt(car.s) - EDGE;
  if (slide.edgeFrom !== null) {
    if (car.progress >= slide.edgeFrom) {
      // Off its line altogether: that would hold it in the bend.
      target.follow = false;
      target.d = slide.dir * half;
    }
  } else {
    // The tail needs its room too.
    const side = race.pathOf(car).halfAt(car.s) - reach(slide.tail);
    target.d = slide.dir * Math.min(side, slide.dir * target.d + slide.metres);
    target.d = Math.max(-half, Math.min(half, target.d));
  }
  // Less than it drives now, step after step: that is hard braking, from about 95 to 45 km/h in the middle of the field.
  if (slide.hit && slows(race, slide)) target.v *= 1 - slide.loss;
}

/** Once a step, before the cars drive. */
export function slides(race: R): void {
  for (const car of race.cars) {
    if (car.mistakeTimer > 0) mistake(race, car);
    const { slide } = car.ext;
    if (!slide) continue;
    if (car.state !== 'drive' || car.finished) {
      // A lost one goes on until the car stands: the wall may still be in its way.
      if (car.state !== 'spin' || slide.losesAt === null) car.ext.slide = null;
      else hitsWall(race, car, slide);
      continue;
    }
    if (slide.edgeFrom !== null && slide.snapAt === null && slide.dir * car.d > race.pathOf(car).halfAt(car.s) - EDGE - numbers.near) {
      slide.snapAt = race.t;
      slide.until = race.t + numbers.backAfter;
    }
    if (slide.angle && slide.snapAt !== null && race.t >= slide.snapAt) {
      // Not from the very start of the engine's snap: it has to show while the other car is still there.
      car.snapT = SNAP - numbers.quick;
      // The tail goes the way the car is pushed, so the nose points the other way.
      car.snapAngle = slide.dir * slide.angle;
      slide.tail = slide.angle;
      slide.angle = 0;
    }
    // The wall is in the way of a tail that goes out further than there is road.
    if (slide.tail && car.snapT > 0) {
      const most = fits(race.pathOf(car).halfAt(car.s) - slide.dir * car.d);
      if (Math.abs(car.snapAngle) > most) car.snapAngle = slide.dir * most;
    }
    if (slide.losesAt !== null && race.t >= slide.losesAt) lose(race, car, slide);
    else if (race.t >= slide.until) car.ext.slide = null;
  }
}

/** The driver doesn't catch it: round it goes, still moving the way it was pushed. */
function lose(race: R, car: C, slide: Sliding): void {
  race.startSpin(car, slide.dir * between(numbers.spinFrom, numbers.spinTo, race.rng()));
  const across = slide.dir * numbers.outward;
  car.vx += -car.tz * across;
  car.vz += car.tx * across;
  race.event('spin', [car.idx], car.lap, 'hip check');
}

/** A spinning car that meets the wall breaks what it hits it with. */
function hitsWall(race: R, car: C, slide: Sliding): void {
  // The engine has just stopped it there.
  if (!car.onWall || slide.metres === 0) return;
  slide.metres = 0;
  const side = car.d > 0 ? 1 : -1;
  // Where the wall is, seen from the car: ahead or behind, and left or right.
  const ahead = side * (-car.tz * dmath.sin(car.yaw) + car.tx * dmath.cos(car.yaw));
  const right = side * (car.tz * dmath.cos(car.yaw) + car.tx * dmath.sin(car.yaw));
  const part = Math.abs(ahead) > 0.7 ? (ahead > 0 ? 'nose' : 'tail') : right > 0 ? (ahead > 0 ? 'coverFR' : 'coverRR') : ahead > 0 ? 'coverFL' : 'coverRL';
  breakPart(race, car, part, race.rng() < numbers.wallBreaks ? 2 : 1);
  race.event('barrier', [car.idx], numbers.outward);
}

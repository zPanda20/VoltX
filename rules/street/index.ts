/**
 * VoltX's race rules, as one plug-in for the engine. Imports only the engine
 * and its own config, so Parc Fermé can take this folder as it is.
 *
 * So far: energy, tow, lift and coast, and when to go for a pass (energy.ts). The hip check is in lean.ts,
 * contact and damage in damage.ts, repairs in pits.ts.
 * What each number in config/street.json does is in docs/street-rules.md.
 */
import { drawStart, TICK, type Car, type Race, type RulesPlugin } from 'race-manager-3d-engine';
import config from '../../config/street.json' with { type: 'json' };
import { contact, packParts, partsSlow, slowed, whole, type Parts } from './damage.ts';
import { canLeanOn, leanings, leanInto, startLeaning, type Leaning } from './lean.ts';
import { driveInPit, pitLoss, stops, wantsRepair } from './pits.ts';
import { callKeeps, driving, inFinale, lifts, mapEnergy, opening, toPassing, CALLS, PLANS, rolling, useEnergy, type EnergyCall, type EnergyMap, type EnergyPlan } from './energy.ts';

const { vehicle, asphalt, knobs, paceSpread } = config;

/** State per car. Plain JSON data. */
export interface StreetCar {
  /** Share of the battery left. */
  energy: number;
  plan: EnergyPlan;
  /** The team's live call: save for later, hold to the plan, or attack now. */
  call: EnergyCall;
  /** How far before a braking zone it has to come off the power to make the battery last (m). */
  lift: number;
  /** 0 in clean air to 1 right behind another car. */
  tow: number;
  /** Battery above what the plan wants by now. */
  spare: number;
  /** Speed a step ago. */
  speed: number;
  empty: boolean;
  /** What it takes from the battery today, against an average car: under 1 is easy on it. */
  uses: number;
  /** Off the power for a corner. */
  rolls: boolean;
  /** Going for the car ahead. */
  attacks: boolean;
  /** Seconds it has rolled without a break, for the picture. */
  rolled: number;
  /** The next car up the road, or -1. */
  behind: number;
  /** In front, and in no hurry: see mood(). */
  leading: boolean;
  /** What is broken. */
  parts: Parts;
  /** The hip check it is in, and until when it won't try another by itself. */
  leaning: Leaning | null;
  calm: number;
  /** The live call about the pits, until its next stop. */
  told: 'box' | 'stay' | null;
  /** Seconds left standing in the box, or null before the stop. */
  stop: number | null;
  stops: number;
  /** In qualifying only: when it leaves (s after the lights), and its timed lap (s) once it has one. */
  timed?: { release: number; out: boolean; from: number | null; lap: number | null };
}
/** State per race. */
export interface StreetRace {
  /** Worked out in the first step. */
  energy: EnergyMap | null;
  /** Seconds a stop costs on this track, without the standing (pits.ts). */
  pitLoss: number;
}

/** Would it go for the car ahead here? Not on the run to the first corner: nobody has saved anything yet. */
const attacks = (race: Race<StreetCar, StreetRace>, car: Car<StreetCar>, other: Car<StreetCar>): boolean =>
  !opening(race) &&
  toPassing(race, car) <= config.energy.passFrom &&
  // Told to save, a driver stays in the tow. Told to attack, it goes with less in hand than it would by itself.
  car.ext.call !== 'save' &&
  car.ext.spare - callKeeps(car.ext.call) > other.ext.spare + (inFinale(race, car) ? config.energy.finaleSpare : config.energy.passSpare);

/** Does it stay on the power for that while the other rolls? Only a driver who is not behind its plan: the others pass with the tow alone. */
const spends = (race: Race<StreetCar, StreetRace>, car: Car<StreetCar>): boolean =>
  car.ext.spare - callKeeps(car.ext.call) > -(inFinale(race, car) ? config.energy.finaleUnder : config.energy.attackUnder);

export const street: RulesPlugin<StreetCar, StreetRace> = {
  id: 'voltx-street',
  // Change this whenever the same race would come out differently.
  version: '9',
  vehicle,
  surfaces: { asphalt },
  knobs,
  // Real hills (Luke): climbs and descents change speed and grip.
  slopes: true,

  branches: { pit: { decideAt: config.pit.decideAt, lineUpAt: config.pit.lineUpAt, catches: false } },
  channels: ['energy', 'damage', 'call', 'doing'],
  lapSeconds: 105,
  maxLapSeconds: 240,

  createState: () => ({ energy: null, pitLoss: Infinity }),
  setupCar: ({ entry, rng }) => {
    const start = drawStart(knobs, rng, entry.driver.ratings.starts);
    // Drawn even when the team chose, so that the rest of the field's draws stay as they were.
    const drawn = PLANS[Math.floor(rng() * PLANS.length)]!;
    const chosen = (entry.calls as { plan?: unknown } | undefined)?.plan;
    const plan = PLANS.find((p) => p === chosen) ?? drawn;
    return {
      pace: { asphalt: 1 + (paceSpread * (entry.driver.ratings.pace - 75)) / 25 },
      grip: { asphalt: 1 },
      aggression: entry.driver.ratings.aggression,
      style: 'balanced',
      start,
      ext: { energy: 1, plan, call: 'hold', uses: 1 + config.energy.form * (2 * rng() - 1), lift: 0, spare: 0, tow: 0, speed: 0, empty: false, rolls: false, attacks: false, rolled: 0, behind: -1, leading: false, parts: whole(), leaning: null, calm: 0, told: null, stop: null, stops: 0 },
    };
  },

  beforeTick(race) {
    if (!race.state.energy) {
      race.state.energy = mapEnergy(race.cars[0]!.lines.lines.main!, race.setup.laps);
      race.state.pitLoss = pitLoss(race, race.cars[0]!);
    }
    for (const car of race.cars) {
      useEnergy(race, car);
      // What drive() left a step ago. A car that spins or stops isn't asked, so it is checked here.
      car.ext.rolled = racing(car) && car.ext.rolls ? car.ext.rolled + TICK : 0;
    }
    leanings(race);
    stops(race);
  },
  onContact: contact,
  takeBranch: wantsRepair,
  onBranchIn(race, car) {
    car.ext.stop = null;
    race.event('pit-in', [car.idx], car.lap);
  },
  onBranchOut(race, car) {
    car.ext.told = null;
    race.event('pit-out', [car.idx], race.positionOf(car.idx) + 1);
  },
  /** Live calls: `energy` with save, hold or attack; `lean` on the car alongside; or `box`: true to come in, false to stay out in spite of the damage. */
  command(race, car, { type, value }) {
    if (!car) return 'say which car';
    if (!race.racing(car)) return 'it is out of the race';
    if (type === 'energy') {
      const call = CALLS.find((c) => c === value);
      if (!call) return 'save, hold or attack';
      car.ext.call = call;
      return true;
    }
    if (type === 'lean') {
      const other = canLeanOn(race, car);
      if (!other) return 'nobody is alongside';
      startLeaning(race, car, other);
      return true;
    }
    if (type === 'box') {
      if (car.path === 'pit') return 'it is in the pits already';
      car.ext.told = value === false ? 'stay' : 'box';
      // It may be past the point where it is usually asked.
      race.planBranch(car, null);
      delete car.branchDecided.pit;
      return true;
    }
    return 'no such call';
  },
  drive(race, car, target) {
    if (car.finished) return;
    if (car.path === 'pit') return driveInPit(race, car, target);
    target.v *= 1 - partsSlow(car.ext.parts);
    leanInto(car, target);
    // Not alongside by the corner: tuck in behind again.
    if (car.passSide && toPassing(race, car) > config.energy.passFrom) {
      const other = race.cars[car.passTarget]!;
      if (other.state === 'drive' && !other.ext.empty && other.progress - car.progress > config.vehicle.length / 2) car.passSide = 0;
    }
    // What the corner ahead allows. The rules only ever take off the power: nothing below slows a car harder than rolling does.
    const allowed = target.v;
    const ahead = race.cars[car.ext.behind];
    const attacking = !!ahead && (car.passSide !== 0 || (ahead.progress - car.progress < config.energy.attackGap && attacks(race, car, ahead)));
    car.ext.attacks = attacking;
    // Everyone drives at full power. In clean air that is worth a little less than in a tow.
    target.v = Math.min(target.v, driving(car));
    // In a train a driver keeps the tow but not the bumper: it closes in gently, and rolls when it gets too close. Off the grid that
    // starts after `launch` seconds: the two columns then fold into one line.
    if (ahead && !attacking && car.path === ahead.path && race.t > race.startTime + config.energy.launch) {
      // At low speed that is never so little that the engine takes them for side by side: then neither gets to the racing line.
      const { trainGap, trainRoom, closing } = config.energy;
      const room = ahead.progress - car.progress - Math.max(trainRoom, trainGap * car.v);
      target.v = Math.min(target.v, ahead.v + (room < 0 ? config.energy.opens : closing) * room);
    }
    // Off the power before the corner, and as soon as the car ahead is: the whole train rolls in together.
    // Rolling into a corner is cheap in time, so a driver does some of it anyway, unless there is a place to win or the end is near.
    const alone = lifts(race, car, attacking && spends(race, car) ? car.ext.lift * config.energy.passLift : Math.max(inFinale(race, car) ? config.energy.finaleLift : config.energy.leastLift, car.ext.lift));
    car.ext.rolls = !opening(race) && (alone || (!!ahead?.ext.rolls && !attacking && car.v > ahead.v - 1 && ahead.progress - car.progress < config.energy.chain * car.v));
    if (car.ext.rolls) target.v = 0;
    if (car.ext.empty) target.v = Math.min(target.v, 8);
    target.v = Math.min(allowed, Math.max(target.v, rolling(car)));
  },
  /**
   * Passes are made on the way into a heavy braking zone. Until the end nears, going past costs the tow, so only a
   * driver with energy to spare over the other one does it.
   */
  mayPass: (race, car, other) => other.state !== 'drive' || other.ext.empty || slowed(other) > slowed(car) + config.damage.lame || attacks(race, car, other),
  channelValues: (_race, car) => [car.ext.energy, packParts(car.ext.parts), CALLS.indexOf(car.ext.call), doing(car)],
  result: (_race, car) => ({ energy: car.ext.energy, plan: car.ext.plan, call: car.ext.call, parts: car.ext.parts, stops: car.ext.stops }),

  /** Once the winner is home, everyone finishes at the line. */
  isFinished: (race, car) => car.lap >= race.setup.laps || race.cars.some((other) => other.finished),
};

/** A car that is racing on the lap: only then do rolling and attacking mean anything. */
const racing = (car: Car<StreetCar>): boolean => car.path === 'main' && !car.finished && car.state === 'drive';

/** The `doing` channel: one bit each for rolling into a corner, going for a pass, leaning on a car, and standing in the box. */
const doing = (car: Car<StreetCar>): number =>
  (racing(car) && car.ext.rolled >= 0.25 ? 1 : 0) + (racing(car) && car.ext.attacks ? 2 : 0) + (car.ext.leaning ? 4 : 0) + (car.path === 'pit' && (car.ext.stop ?? 0) > 0 ? 8 : 0);

/**
 * VoltX's race rules, as one plug-in for the engine. Imports only the engine
 * and its own config, so Parc Fermé can take this folder as it is.
 *
 * So far: energy, tow, lift and coast, and when to go for a pass (energy.ts). Leaning on a car is in lean.ts,
 * what it and a driver's mistake do to a car in slides.ts, contact and damage in damage.ts, repairs in pits.ts.
 * Yellows, rain and tire wear are in conditions/.
 * What each number in config/street.json does is in docs/street-rules.md.
 */
import { drawStart, TICK, type Car, type Race, type RulesPlugin } from 'race-manager-3d-engine';
import config from '../../config/street.json' with { type: 'json' };
import { battle, beside, findBattles, inLaneAhead, newBattling, pullOut, type Battling } from './battle.ts';
import { conditionsFor, drivesUnderYellow, neutral, pitsUnderYellow, runConditions, slippery, tiresHold, type ConditionsState } from './conditions/index.ts';
import type { TimedRun } from './qualifying.ts';
import { contact, packParts, partsSlow, slowed, whole, type Parts } from './damage.ts';
import { leanings, leanInto, type Leaning } from './lean.ts';
import { aggressionOf, AGGRESSIONS, callSwap, comesBy, divedOn, dives, inTruce, lunges, makesWay, swaps, type Dive, type Swap } from './orders.ts';
import { driveInPit, pitLoss, stops, wantsRepair } from './pits.ts';
import { callMode, crossing, extraPower, throughZone } from './series/attackMode.ts';
import { series, startSeries, switchesOf, type SeriesCar, type SeriesRace } from './series/index.ts';
import { callCharge, callStopLap, intoPits, unserved } from './series/stops.ts';
import { scrubbed, slideAlong, slides, type Sliding } from './slides.ts';
import { attacksOn, driving, forLaps, inFinale, lifts, mapEnergy, opening, toPassing, CALLS, PLANS, rolling, secondsFor, useEnergy, type EnergyCall, type EnergyMap, type EnergyPlan } from './energy.ts';

const { vehicle, asphalt, knobs, paceSpread } = config;

/** State per car. Plain JSON data. */
export interface StreetCar {
  /** Share of the battery left. */
  energy: number;
  plan: EnergyPlan;
  /** The team's live call: save for later, hold to the plan, or attack now. */
  call: EnergyCall;
  /** Told to attack, and doing so: not in the finale with nothing in hand. */
  onAttack: boolean;
  /** How long it has been attacking (laps). It goes down again while the car does not. */
  attacked: number;
  /** It has attacked and is still behind its plan for it. */
  owes: boolean;
  /** How far before a braking zone it has to come off the power to make the battery last (m). */
  lift: number;
  /** 0 in clean air to 1 right behind another car. */
  tow: number;
  /** Battery above what the plan wants by now, as a share of what the race makes everyone save: on a track that asks for little saving, a little is a lot. */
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
  /** The cars beside it, and how it races them (battle.ts). */
  battle: Battling;
  /** What is broken. */
  parts: Parts;
  /** The lean it is in, and until when it won't try another by itself. */
  leaning: Leaning | null;
  /** It has been knocked off its line, or its driver made a mistake. */
  slide: Sliding | null;
  calm: number;
  /** The live call about the pits, until its next stop. */
  told: 'box' | 'stay' | null;
  /** The dive it is in, its team's order to let the teammate past, and whom it has just let past, until when. */
  dive: Dive | null;
  swap: Swap | null;
  truce: { car: number; until: number } | null;
  /** Seconds left standing in the box, or null before the stop. */
  stop: number | null;
  stops: number;
  /** With tire wear on: 0 new, 1 worn out, and on from there. */
  wear?: number;
  /** The danger of a puncture this set has been through, and the hubs that are bent, a bit for each wheel (conditions/punctures.ts). */
  risk?: number;
  hubs?: number;
  /** In qualifying only: its run, from the pit box to the end of its timed lap. */
  timed?: TimedRun;
  /** Only in a race with something of the series rules switched on. */
  series?: SeriesCar;
}
/** State per race. */
export interface StreetRace {
  /** Worked out in the first step. */
  energy: EnergyMap | null;
  /** Seconds a stop costs on this track, without the standing (pits.ts). */
  pitLoss: number;
  /** Only when something of the series rules is switched on. */
  series?: SeriesRace;
  /** Yellows and rain, when they are on. */
  conditions?: ConditionsState;
  /** With yellows: seconds a lap takes on paper. */
  lapTime?: number;
}

/** What a driver must have over its plan to go for a pass: little in the finale, when everyone races with what is left. */
const needs = (race: Race<StreetCar, StreetRace>, car: Car<StreetCar>): number => (!inFinale(race, car) ? config.energy.passSpare : forLaps(race.setup.laps) * (car.ext.owes ? config.energy.owesSpare : config.energy.finaleSpare));

/**
 * Is it out to attack whatever the plan says? Until the finale: from there only the energy that is left counts. In Attack Mode
 * a driver goes for places too, unless the battery is far behind the plan, or behind it at all near the end: that is what the extra power is for.
 */
const told = (race: Race<StreetCar, StreetRace>, car: Car<StreetCar>): boolean => attacksOn(car) || (extraPower(car) > 0 && car.ext.call !== 'save' && car.ext.spare > (inFinale(race, car) ? 0 : -config.series.attackMode.dares));

/**
 * Would it go for the car ahead here? Off the grid everyone does: nobody has saved anything yet, and places are there to
 * be had. After that a pass costs energy, so a driver goes when it has some over its plan. Told to save it stays in the
 * tow; told to attack it always goes.
 */
const attacks = (race: Race<StreetCar, StreetRace>, car: Car<StreetCar>): boolean =>
  opening(race) ||
  comesBy(race, car) ||
  (car.ext.dive !== null && car.ext.dive.car === car.ext.behind) ||
  (!inTruce(race, car, race.cars[car.ext.behind]) &&
    toPassing(race, car) <= config.energy.passFrom && (told(race, car) || ((car.ext.call !== 'save' || inFinale(race, car)) && car.ext.spare > needs(race, car))));

/**
 * The share of its lift an attacker keeps: the more it has over its plan, the longer it stays on the power while the
 * other rolls, down to `passLift`. With nothing in hand it passes with the tow alone. In the finale it may end `finaleUnder` short.
 */
const spends = (race: Race<StreetCar, StreetRace>, car: Car<StreetCar>): number =>
  told(race, car) || car.ext.dive || comesBy(race, car) ? config.energy.passLift : Math.max(config.energy.passLift, Math.min(1, 1 - (car.ext.spare + (inFinale(race, car) ? config.energy.finaleUnder * forLaps(race.setup.laps) : 0)) / config.energy.spendAll));

/**
 * Does it let a car that has pulled out beside it go? Fighting for a place costs both of them energy, so when the other
 * has `yieldSpare` more in hand, a driver rolls for a moment and takes the tow instead. A driver told to attack is let
 * by, and lets nobody by.
 */
const yields = (race: Race<StreetCar, StreetRace>, car: Car<StreetCar>): boolean => {
  if (told(race, car)) return false;
  const { yieldFrom, yieldBeside, yieldSpare } = config.energy;
  for (const other of race.cars) {
    // The car that has pulled out for it, or the one it is racing side by side.
    const comes = (other.passSide !== 0 && other.passTarget === car.idx) || (other.ext.battle.foe === car.idx && other.path === car.path);
    if (other === car || !comes || other.state !== 'drive' || other.ext.empty) continue;
    const gap = car.progress - other.progress;
    if (gap < -config.vehicle.length - 1) continue;
    // An attacker is let by as it closes in; anyone else only once it is alongside, or the whole train behind pays for it.
    if (told(race, other) ? gap < yieldFrom : gap < yieldBeside && other.ext.spare > car.ext.spare + yieldSpare) return true;
  }
  return false;
};

export const street: RulesPlugin<StreetCar, StreetRace> = {
  id: 'voltx-street',
  // Change this whenever the same race would come out differently.
  version: '26',
  vehicle,
  surfaces: { asphalt },
  knobs,
  // Real hills (Luke): climbs and descents change speed and grip.
  slopes: true,

  branches: { pit: { decideAt: config.pit.decideAt, lineUpAt: config.pit.lineUpAt, catches: false } },
  channels: ['energy', 'damage', 'call', 'doing'],
  lapSeconds: 105,
  maxLapSeconds: 240,

  createState: ({ setup }) => {
    switchesOf(setup);
    return { energy: null, pitLoss: Infinity, conditions: conditionsFor(setup) };
  },
  setupCar: ({ entry, rng, setup }) => {
    const start = drawStart(knobs, rng, entry.driver.ratings.starts, 'normal', slippery(setup));
    // Drawn even when the team chose, so that the rest of the field's draws stay as they were.
    const drawn = PLANS[Math.floor(rng() * PLANS.length)]!;
    const asked = (entry.calls ?? {}) as { plan?: unknown; aggression?: unknown };
    const plan = PLANS.find((p) => p === asked.plan) ?? drawn;
    return {
      pace: { asphalt: 1 + (paceSpread * (entry.driver.ratings.pace - 75)) / 25 },
      grip: { asphalt: 1 },
      aggression: aggressionOf(entry.driver.ratings.aggression, AGGRESSIONS.find((a) => a === asked.aggression)),
      style: 'balanced',
      start,
      ext: { energy: 1, plan, call: 'hold', onAttack: false, attacked: 0, owes: false, uses: 1 + config.energy.form * (2 * rng() - 1), lift: 0, spare: 0, tow: 0, speed: 0, empty: false, rolls: false, attacks: false, rolled: 0, behind: -1, leading: false, battle: newBattling(), parts: whole(), leaning: null, slide: null, calm: 0, told: null, dive: null, swap: null, truce: null, stop: null, stops: 0 },
    };
  },

  beforeTick(race) {
    if (!race.state.energy) {
      race.state.energy = mapEnergy(race.cars[0]!.lines.lines.main!, race.setup.laps);
      race.state.pitLoss = pitLoss(race, race.cars[0]!);
      if (race.state.conditions?.yellow) race.state.lapTime = secondsFor(race.cars[0]!.lines.lines.main!, race.state.energy.zones, 0);
      startSeries(race);
    }
    runConditions(race);
    for (const car of race.cars) {
      useEnergy(race, car);
      // What drive() left a step ago. A car that spins or stops isn't asked, so it is checked here.
      car.ext.rolled = racing(car) && car.ext.rolls ? car.ext.rolled + TICK : 0;
    }
    series(race);
    findBattles(race);
    swaps(race);
    dives(race);
    leanings(race);
    slides(race);
    stops(race);
  },
  onContact: contact,
  takeBranch: wantsRepair,
  onBranchIn(race, car) {
    car.ext.stop = null;
    intoPits(race, car);
    race.event('pit-in', [car.idx], car.lap);
  },
  onBranchOut(race, car) {
    car.ext.told = null;
    race.event('pit-out', [car.idx], race.positionOf(car.idx) + 1);
  },
  /**
   * Live calls: `energy` with save, hold or attack; `aggression` with clean, balanced or hard; `swap`: true to let
   * the teammate past, false to call that off; `box`: true to come in, false to stay out in spite of the damage, null to let the driver decide;
   * `attack-mode`; `stop-lap`: at the end of which lap to make the compulsory stop; `charge` with short, medium or long.
   */
  command(race, car, { type, value }) {
    if (!car) return 'say which car';
    if (!race.racing(car)) return 'it is out of the race';
    if (type === 'energy') {
      const call = CALLS.find((c) => c === value);
      if (!call) return 'save, hold or attack';
      car.ext.call = call;
      return true;
    }
    if (type === 'aggression') {
      const asked = AGGRESSIONS.find((a) => a === value);
      if (!asked) return 'clean, balanced or hard';
      car.aggr = aggressionOf(car.entry.driver.ratings.aggression, asked);
      return true;
    }
    if (type === 'swap') return callSwap(race, car, value);
    if (type === 'attack-mode') return callMode(car, value);
    if (type === 'stop-lap') {
      const taken = car.path === 'pit' ? 'it is in the pits already' : callStopLap(race, car, value);
      if (taken === true) thinksAgain(race, car);
      return taken;
    }
    if (type === 'charge') return race.state.series?.stop?.kind === 'boost' && !(car.path === 'pit' && car.ext.stop !== null) ? callCharge(car, value) : 'there is no charge to come';
    if (type === 'box') {
      if (car.path === 'pit') return 'it is in the pits already';
      car.ext.told = value === null ? null : value === false ? 'stay' : 'box';
      thinksAgain(race, car);
      return true;
    }
    return 'no such call';
  },
  drive(race, car, target) {
    if (car.finished) return;
    if (car.path === 'pit') {
      driveInPit(race, car, target);
      return pitsUnderYellow(race, car, target);
    }
    target.v *= (1 - partsSlow(car.ext.parts)) * scrubbed(race, car) * tiresHold(car);
    if (drivesUnderYellow(race, car, target)) return slideAlong(race, car, target);
    leanInto(car, target);
    // With a car beside it, a driver keeps to its own part of the road, and the inside of a bend is the slower way round.
    pullOut(race, car);
    const backsOut = battle(race, car, target, !opening(race) && attacks(race, car));
    // Not alongside by the corner: tuck in behind again. Off the grid there is no line to tuck into yet.
    if (car.passSide && !opening(race) && !comesBy(race, car) && toPassing(race, car) > config.energy.passFrom) {
      const other = race.cars[car.passTarget]!;
      if (other.state === 'drive' && !other.ext.empty && other.progress - car.progress > config.vehicle.length / 2) car.passSide = 0;
    }
    // A dive is on the brakes later than the corner asks for.
    // Up the inside it holds that speed round the corner, if it sticks. The other gives it room by rolling (below).
    if (lunges(car)) target.v *= (1 + config.dive.later) / Math.min(1, car.ext.battle.corner);
    // What the corner ahead allows. The rules only ever take off the power: nothing below slows a car harder than rolling does.
    const allowed = target.v;
    // The car it queues behind is the next one in its own lane: one in another lane is a car to race.
    const ahead = inLaneAhead(race, car);
    // Told to save, a driver does not fight a car beside it: it lifts as its battery wants, and lets one that is ahead go.
    const saves = car.ext.call === 'save' && !comesBy(race, car) && !inFinale(race, car) && !opening(race);
    const attacking = (beside(car) && !saves) || (!!ahead && (car.passSide !== 0 || (ahead.progress - car.progress < config.energy.attackGap && attacks(race, car))));
    // Off the grid everyone races everyone: that is not worth a sign on the screen.
    car.ext.attacks = attacking && !opening(race);
    // Everyone drives at full power. In clean air that is worth a little less than in a tow.
    target.v = Math.min(target.v, driving(car));
    // In a train a driver keeps the tow but not the bumper: it closes in gently, and rolls when it gets too close. Off the grid
    // nobody queues: the columns race each other until the corners sort them out.
    if (ahead && !attacking && !opening(race)) {
      // At low speed that is never so little that the engine takes them for side by side: then neither gets to the racing line.
      const { trainGap, trainRoom, closing } = config.energy;
      const room = ahead.progress - car.progress - Math.max(trainRoom, trainGap * car.v);
      target.v = Math.min(target.v, ahead.v + (room < 0 ? config.energy.opens : closing) * room);
    }
    // Off the power before the corner, and as soon as the car ahead is: the whole train rolls in together.
    // Rolling into a corner is cheap in time, so a driver does some of it anyway, unless there is a place to win or the end is near.
    const alone = lifts(race, car, attacking ? car.ext.lift * spends(race, car) : Math.max(inFinale(race, car) ? config.energy.finaleLift : config.energy.leastLift, car.ext.lift));
    car.ext.rolls = !opening(race) && (alone || (!!ahead?.ext.rolls && !attacking && car.v > ahead.v - 1 && ahead.progress - car.progress < config.energy.chain * car.v));
    // Or it lets a car with more in hand go.
    if (!car.ext.rolls && !opening(race) && ((backsOut && !lunges(car)) || makesWay(race, car) || divedOn(race, car) || yields(race, car))) car.ext.rolls = true;
    if (car.ext.rolls) target.v = 0;
    if (car.ext.empty) target.v = Math.min(target.v, 8);
    target.v = Math.min(allowed, Math.max(target.v, rolling(car)));
    throughZone(race, car, target);
    slideAlong(race, car, target);
  },
  /**
   * Passes are made on the way into a heavy braking zone. Until the end nears, going past costs the tow, so only a
   * driver with energy to spare over its own plan does it.
   */
  mayPass: (race, car, other) =>
    (!neutral(race) || other.state !== 'drive' || other.ext.empty) &&
    // Running wide, a driver has other things to do.
    (car.ext.slide?.edgeFrom ?? null) === null &&
    !crossing(race, car) &&
    (other.state !== 'drive' || other.ext.empty || slowed(other) > slowed(car) + config.damage.lame || attacks(race, car)),
  channelValues: (_race, car) => [car.ext.energy, packParts(car.ext.parts, car.ext.hubs), CALLS.indexOf(car.ext.call), doing(car)],
  result: (_race, car) => ({ energy: car.ext.energy, plan: car.ext.plan, call: car.ext.call, parts: car.ext.parts, ...(car.ext.hubs && { hubs: car.ext.hubs }), stops: car.ext.stops }),

  onFinish: unserved,

  /** Once the winner is home, everyone finishes at the line. */
  isFinished: (race, car) => car.lap >= race.setup.laps || race.cars.some((other) => other.finished),
};

/** A car that is racing on the lap: only then do rolling and attacking mean anything. */
const racing = (car: Car<StreetCar>): boolean => car.path === 'main' && !car.finished && car.state === 'drive';

/** A call about the pits may come past the point where a driver is usually asked. */
function thinksAgain(race: Race<StreetCar, StreetRace>, car: Car<StreetCar>): void {
  race.planBranch(car, null);
  delete car.branchDecided.pit;
}

/** The `doing` channel: one bit each for rolling into a corner, going for a pass, leaning on a car, standing in the box, diving, and told to let its teammate past. */
const doing = (car: Car<StreetCar>): number =>
  (racing(car) && car.ext.rolled >= 0.25 ? 1 : 0) + (racing(car) && car.ext.attacks ? 2 : 0) + (car.ext.leaning ? 4 : 0) + (car.path === 'pit' && (car.ext.stop ?? 0) > 0 ? 8 : 0) + (car.ext.dive ? 16 : 0) + (car.ext.swap ? 32 : 0) + (extraPower(car) > 0 ? 64 : 0) + (car.ext.series?.mode?.goes ? 128 : 0);

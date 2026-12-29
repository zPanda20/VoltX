/**
 * What the race rules tell the pages: the types between the lanes. Core owns this file; ask in docs/requests/ for a change.
 *
 * Everything here is read from an engine timeline or a live race.
 */
import type { EnergyCall, EnergyPlan } from '../rules/street/energy.ts';
import type { Aggression } from '../rules/street/orders.ts';
import type { StreetConditions } from '../rules/street/conditions/index.ts';
import type { SeriesSwitches, Timing } from '../rules/street/series/index.ts';
import type { Charge } from '../rules/street/series/stops.ts';
import { bentHubs, type Wheel } from '../rules/street/conditions/index.ts';
import { HUBS, PARTS, type Level, type Part, type Parts } from '../rules/street/damage.ts';

export { CALLS, PLANS, type EnergyCall, type EnergyPlan } from '../rules/street/energy.ts';
export { AGGRESSIONS, type Aggression } from '../rules/street/orders.ts';
export { PARTS, type Level, type Part, type Parts } from '../rules/street/damage.ts';
/** The series rules a race can switch on, in its setup's `series`, and what the race then keeps: the zone and the window for the stop. */
export { TIMINGS, type SeriesCar, type SeriesRace, type SeriesSwitches, type Timing } from '../rules/street/series/index.ts';
export type { ModeZone } from '../rules/street/series/attackMode.ts';
export { batteries, CHARGES, chargeOf, needsForLap, nextChance, outOf, secondsOf, stopOf, stopWindow, tankOf, type Charge, type StopPlan, type StopWindow } from '../rules/street/series/stops.ts';
export { bentHubs, neutral, RAINS, type Wheel, type RainCall, type RainReport, type StreetConditions } from '../rules/street/conditions/index.ts';

/**
 * The numbers each frame carries for a car, in this order (the engine's `channels`).
 * - `energy`: share of the battery left, 1 to 0.
 * - `damage`: every part's level and the bent wheel hubs, packed. Read it with `unpackParts` and `unpackHubs`.
 * - `call`: the team's live call, as its place in `CALLS` (0 save, 1 hold, 2 attack).
 * - `doing`: what the car is doing, packed. Read it with `unpackDoing`.
 *
 * `sampleChannel` gives the nearest frame's number, so the packed ones come out whole.
 */
export const CHANNELS = ['energy', 'damage', 'call', 'doing'] as const;
export type Channel = (typeof CHANNELS)[number];

/** A frame's `damage` number as parts: 0 whole, 1 bent, 2 broken off. */
export function unpackParts(packed: number): Parts {
  const parts = {} as Parts;
  PARTS.forEach((part, i) => (parts[part] = (Math.floor(packed / 4 ** i) % 4) as Level));
  return parts;
}
/** The wheels whose hub is bent, from the same number. Only with tire wear on. */
export const unpackHubs = (packed: number): Wheel[] => bentHubs(Math.floor(packed / HUBS));

/** What a car is doing in a frame. */
export interface Doing {
  /** Off the power, rolling into a corner: lift and coast. Only after a quarter of a second of it, so that an icon doesn't flicker. */
  rolling: boolean;
  /** Going for the car ahead. */
  attacking: boolean;
  /** Leaning on a car. */
  leaning: boolean;
  /** Standing in its pit box. */
  inBox: boolean;
  /** Diving on the car ahead: from pulling out until it is over. */
  diving: boolean;
  /** Told to let its teammate past. */
  swapping: boolean;
  /** It has the extra power of Attack Mode. */
  attackMode: boolean;
  /** On its way over to the Attack Mode zone. */
  crossing: boolean;
}
export const unpackDoing = (packed: number): Doing => ({ rolling: (packed & 1) > 0, attacking: (packed & 2) > 0, leaning: (packed & 4) > 0, inBox: (packed & 8) > 0, diving: (packed & 16) > 0, swapping: (packed & 32) > 0, attackMode: (packed & 64) > 0, crossing: (packed & 128) > 0 });

/**
 * Events of the street rules, beside the engine's own (`overtake`, `lead`, `lap`, `spin`, `puncture`, `finish`...).
 * An engine event is `{ t, tick, type, cars, value?, note? }`; this says what `cars`, `value` and `note` hold for each.
 */
export interface StreetEvents {
  /** A battery is empty. `cars`: [the car]. `value`: its lap. */
  empty: { value: number };
  /** A part bent or broke. `cars`: [the car]. `value`: its new level. `note`: the part. */
  damage: { value: Level; note: Part };
  /** With tire wear on: a wheel hub is bent, and its tire is likelier to puncture. `cars`: [the car]. `value`: its lap. `note`: the wheel. */
  hub: { value: number; note: Wheel };
  /** Two cars touch. `cars`: [who hit, who was hit]. `value`: closing speed (m/s). `note`: `side` is a knock door to door, the others are nose to tail. */
  contact: { value: number; note: 'side' | 'punt' | 'front' | 'rear' };
  /** A lean starts. `cars`: [who leans, on whom]. `value`: the lap. */
  lean: { value: number };
  /** It is over. `value`: the seconds the cars touched, 0 if they never did. `note`: what came of it for the car that leaned. */
  'lean-over': { value: number; note: 'gained' | 'cost' | 'held' };
  /** A dive goes in, at a corner. `cars`: [who dives, on whom]. `value`: the lap. */
  dive: { value: number };
  /** A dive is over, also when it never went in. The same `cars`. `note`: what came of it for the car that dived, or `off` when it never went in. */
  'dive-over': { value: number; note: 'gained' | 'cost' | 'held' | 'off' };
  /** A team orders its cars to swap. `cars`: [who lets by, who comes past]. `value`: the lap. */
  swap: { value: number };
  /** The teammate is past, or the order is off. The same `cars`. */
  'swap-over': { value: number; note: 'done' | 'off' };
  /** `cars`: [the car]. `value`: its lap. */
  'pit-in': { value: number };
  /** `cars`: [the car]. `value`: the place it rejoins in, 1 the leader. */
  'pit-out': { value: number };
  /** Attack Mode is on: the car went through the zone. `cars`: [the car]. `value`: 1 for its first time, 2 for its second. */
  'attack-mode': { value: number };
  /** The extra power is gone. The same `cars` and `value`. */
  'attack-mode-over': { value: number };
  /** It went for the zone and did not get far enough across: most often another car was in the way. `cars`: [the car]. `value`: its lap. */
  'attack-mode-missed': { value: number };
  /** The compulsory stop is made: a charge. `cars`: [the car]. `value`: the lap it came in on. */
  'pit-boost': { value: number };
  /** The compulsory stop is made: it goes on in its second car. `cars`: [the car]. `value`: the lap it came in on. */
  'car-swap': { value: number };
  /** A full course yellow is called. `cars`: [the car it is for]. `value`: the seconds until it holds, 0 when one that was about to end goes on. `note`: the car has stopped, or lost a big part. */
  yellow: { value: number; note: 'stopped' | 'debris' };
  /** With a `yellow`, at the same moment: it is a safety car that leads them. The same `cars` and `value`. */
  'safety-car': { value: number };
  /** The track is clear. `cars`: []. `value`: the seconds until racing goes on. */
  'yellow-ends': { value: number };
  /** Racing goes on. `cars`: []. */
  green: Record<string, never>;
  /** The weather or the forecast has changed. `cars`: []. `value`: water on the road, 0 to 1. `note`: a `RainReport` as JSON. */
  weather: { value: number; note: string };
  /** Qualifying only. A car leaves the grid for its out lap. `cars`: [the car]. */
  out: Record<string, never>;
  /** Qualifying only. A car has set its lap. `cars`: [the car]. `value`: seconds, to a thousandth. */
  'lap-time': { value: number };
}
export type StreetEvent = keyof StreetEvents;

/** Live calls a team may give one car: the engine's commands `{ car, type, value }`. */
export type StreetCommand =
  | { type: 'energy'; value: EnergyCall }
  /** How hard the driver races from now on: how often it leans on a car, dives and tries a pass. When it does is its own business. */
  | { type: 'aggression'; value: Aggression }
  /** To the car in front: let the teammate past. false calls it off. Refused when the teammate isn't within a few seconds behind. */
  | { type: 'swap'; value: boolean }
  /** true: come in, for repairs or for the compulsory stop. false: stay out in spite of the damage. null: the driver decides. */
  | { type: 'box'; value: boolean | null }
  /** true: Attack Mode the next time round. false: not yet; the driver still takes it at its last chance. null: the driver decides. */
  | { type: 'attack-mode'; value: boolean | null }
  /** At the end of which lap to make the compulsory stop. */
  | { type: 'stop-lap'; value: number }
  /** Pit boost: how long to charge at the stop to come. */
  | { type: 'charge'; value: Charge };

/** What a team sets before the race: an entry's `calls`. */
export interface StreetCalls {
  /** Left out, the driver draws one. */
  plan?: EnergyPlan;
  /** How hard the driver races. Left out, or balanced: its own way. */
  aggression?: Aggression;
  /** When to take Attack Mode, and when to make the compulsory stop. Left out, the driver picks. */
  attackMode?: Timing;
  /** A lap of the window (the stop is at its end), or roughly when. */
  stop?: number | Timing;
  /** Pit boost: how long to charge. Left out, the driver picks. */
  charge?: Charge;
}

/** What a race can have beside its entries: in the engine's setup, or in an `EventSetup` for the race of a weekend. Left out, all of it is off. */
export interface StreetSetup {
  /** Attack Mode, and a compulsory stop to charge or to change cars. */
  series?: SeriesSwitches;
  conditions?: StreetConditions;
}

/** `extra` on each line of the engine's `raceResults`. */
export interface StreetResult {
  /** Share of the battery left at the flag. */
  energy: number;
  plan: EnergyPlan;
  /** The call it finished on. */
  call: EnergyCall;
  parts: Parts;
  /** Bent wheel hubs, a bit for each: read them with `bentHubs`. Left out when there are none. */
  hubs?: number;
  /** Stops for repairs. */
  stops: number;
}

/**
 * For the plan and the pit wall: what a battery will do to the flag under a call, the laps a car has done counted in work, and
 * whether its driver wants to come in for repairs or new tires (`wouldStop`), or for its compulsory stop a lap early under a yellow (`cheapNow`). They only read a race.
 */
export { forecast, planLaps, planOf, type BatteryNow, type Forecast } from '../rules/street/forecast.ts';
export { forLaps, workDone, type EnergyMap } from '../rules/street/energy.ts';
export { cheapNow, wouldStop } from '../rules/street/pits.ts';

/**
 * Qualifying and the order of a weekend's sessions. `nextSession` says what to show next; play its `setup` with
 * `qualifying` or `street` as its `rules` say. `timedStandings` is the order of a timed session at any moment.
 */
export { gridOf, lapsOf, nextSession, qualify, qualifying, timedStandings, type EventSetup, type QualifyingLap, type Session, type TimedStanding } from '../rules/street/qualifying.ts';

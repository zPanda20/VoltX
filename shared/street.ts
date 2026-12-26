/**
 * What the race rules tell the pages: the types between the lanes. Core owns this file; ask in docs/requests/ for a change.
 *
 * Everything here is read from an engine timeline or a live race. Nothing here needs `rules/street/` at run time but
 * `unpackParts`, which is three lines.
 */
import type { EnergyCall, EnergyPlan } from '../rules/street/energy.ts';
import { PARTS, type Level, type Part, type Parts } from '../rules/street/damage.ts';

export { CALLS, PLANS, type EnergyCall, type EnergyPlan } from '../rules/street/energy.ts';
export { PARTS, type Level, type Part, type Parts } from '../rules/street/damage.ts';

/**
 * The numbers each frame carries for a car, in this order (the engine's `channels`).
 * - `energy`: share of the battery left, 1 to 0.
 * - `damage`: every part's level, packed. Read it with `unpackParts`.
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

/** What a car is doing in a frame. */
export interface Doing {
  /** Off the power, rolling into a corner: lift and coast. Only after a quarter of a second of it, so that an icon doesn't flicker. */
  rolling: boolean;
  /** Going for the car ahead. */
  attacking: boolean;
  /** In a hip check. */
  leaning: boolean;
  /** Standing in its pit box. */
  inBox: boolean;
}
export const unpackDoing = (packed: number): Doing => ({ rolling: (packed & 1) > 0, attacking: (packed & 2) > 0, leaning: (packed & 4) > 0, inBox: (packed & 8) > 0 });

/**
 * Events of the street rules, beside the engine's own (`overtake`, `lead`, `lap`, `spin`, `puncture`, `finish`...).
 * An engine event is `{ t, tick, type, cars, value?, note? }`; this says what `cars`, `value` and `note` hold for each.
 */
export interface StreetEvents {
  /** A battery is empty. `cars`: [the car]. `value`: its lap. */
  empty: { value: number };
  /** A part bent or broke. `cars`: [the car]. `value`: its new level. `note`: the part. */
  damage: { value: Level; note: Part };
  /** Two cars touch. `cars`: [who hit, who was hit]. `value`: closing speed (m/s). `note`: `side` is a knock door to door, the others are nose to tail. */
  contact: { value: number; note: 'side' | 'punt' | 'front' | 'rear' };
  /** A hip check starts. `cars`: [who leans, on whom]. `value`: the lap. */
  lean: { value: number };
  /** It is over. `value`: the seconds the cars touched, 0 if they never did. `note`: what came of it for the car that leaned. */
  'lean-over': { value: number; note: 'gained' | 'cost' | 'held' };
  /** `cars`: [the car]. `value`: its lap. */
  'pit-in': { value: number };
  /** `cars`: [the car]. `value`: the place it rejoins in, 1 the leader. */
  'pit-out': { value: number };
}
export type StreetEvent = keyof StreetEvents;

/** Live calls a team may give one car: the engine's commands `{ car, type, value }`. */
export type StreetCommand =
  | { type: 'energy'; value: EnergyCall }
  /** Lean on the car alongside. Refused when nobody is there. */
  | { type: 'lean'; value?: null }
  /** true: come in for repairs. false: stay out in spite of the damage. */
  | { type: 'box'; value: boolean };

/** What a team sets before the race: an entry's `calls`. */
export interface StreetCalls {
  /** Left out, the driver draws one. */
  plan?: EnergyPlan;
}

/** `extra` on each line of the engine's `raceResults`. */
export interface StreetResult {
  /** Share of the battery left at the flag. */
  energy: number;
  plan: EnergyPlan;
  /** The call it finished on. */
  call: EnergyCall;
  parts: Parts;
  /** Stops for repairs. */
  stops: number;
}

/** One car's try at a lap in qualifying. */
export interface QualifyingLap {
  /** The car's place in the entry list handed to qualifying. */
  entry: number;
  /** Seconds, or null when it set no time (a mistake, a crash). */
  time: number | null;
}

/** One session on track: a group, or one car's run in the shootout. A page can play it like a race. */
export interface QualifyingSession {
  kind: 'group' | 'shootout';
  /** Group 1, 2... or the order of the run in the shootout, 1 first. */
  number: number;
  /** The seed its race was made with, so that it can be simulated again for a timeline. */
  seed: number;
  /** In the order they went out. */
  entries: number[];
  /** Best first; cars without a time last. */
  laps: QualifyingLap[];
}

/** Groups, then a shootout for the quickest. */
export interface QualifyingResult {
  groups: QualifyingSession[];
  shootout: QualifyingSession[];
  /** Every entry, pole first: the shootout's cars by their shootout lap, then the rest by their group lap. */
  grid: QualifyingLap[];
}

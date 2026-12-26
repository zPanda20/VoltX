/**
 * What the broadcast is asked to show, and what it needs to know about the rules to show it.
 *
 * Everything the Core lane decides is behind this one file: the kinds of session, the tracks, and how to read the
 * rules' own numbers and events. When `shared/` has these, this file points there and nothing else here changes.
 */
import type { RaceSetup, TrackDef } from 'race-manager-3d-engine';
import type { CameraSpot } from 'race-manager-3d-engine/director';
import { damageFrom, PARTS, type Damage, type Part } from '../../assets/cars/damage.ts';
import { bern, BERN_CREDITS, CREDITS, monaco, tempelhof, TEMPELHOF_CREDITS, tempelhofClockwise } from '../../tracks/index.ts';
import type { Scene } from '../../tracks/scenery/monaco.ts';

export type SessionKind = 'qualifying' | 'shootout' | 'race';

/** One thing to watch from lights to flag. */
export interface Session {
  kind: SessionKind;
  /** On screen, above the track's name: "Race", "Qualifying, group 2". */
  label: string;
  track: TrackId;
  setup: RaceSetup;
}

export interface TrackEntry {
  /** In the menu. */
  label: string;
  /** On the graphics. */
  name: string;
  def: TrackDef;
  /** The 3D world. Loaded only when the track is shown, so the tests don't need three.js. */
  build: () => Promise<Scene>;
  credits: readonly string[];
  /** Fixed cameras that stand behind a wall (see src/viewer/cameras.ts). */
  blind?: readonly string[];
}

export const TRACKS = {
  monaco: { label: 'Monaco', name: 'Monaco', def: monaco, build: async () => (await import('../../tracks/scenery/monaco.ts')).buildMonaco(), credits: CREDITS, blind: ['corner-21', 'corner-26', 'corner-27'] },
  bern: { label: 'Bern', name: 'Bern', def: bern, build: async () => (await import('../../tracks/scenery/bern.ts')).buildBern(), credits: BERN_CREDITS },
  tempelhof: { label: 'Tempelhof, counterclockwise', name: 'Berlin Tempelhof', def: tempelhof, build: async () => (await import('../../tracks/scenery/tempelhof.ts')).buildTempelhof(tempelhof), credits: TEMPELHOF_CREDITS },
  'tempelhof-clockwise': { label: 'Tempelhof, clockwise', name: 'Berlin Tempelhof', def: tempelhofClockwise, build: async () => (await import('../../tracks/scenery/tempelhof.ts')).buildTempelhof(tempelhofClockwise), credits: TEMPELHOF_CREDITS },
} satisfies Record<string, TrackEntry>;
export type TrackId = keyof typeof TRACKS;
export const isTrack = (id: string): id is TrackId => Object.hasOwn(TRACKS, id);
export const trackOf = (id: TrackId): TrackEntry => TRACKS[id];

export const withoutBlind = (spots: CameraSpot[], entry: TrackEntry): CameraSpot[] => spots.filter((spot) => !entry.blind?.includes(spot.id));

/** The rules' channels, by the names in `channels` of rules/street/index.ts. */
export const CHANNEL = { energy: 'energy', damage: 'damage' } as const;

export { damageFrom, PARTS, type Damage, type Part };

/** How much is wrong with a car: 0 nothing, up to 12. */
export const brokenness = (damage: Damage): number => PARTS.reduce((sum, part) => sum + (damage[part] ?? 0), 0);

/** What the rules add to a car's result (`result` in rules/street/index.ts). */
export interface StreetExtra {
  energy: number;
  plan: string;
  call: string;
  parts: Damage;
  stops: number;
}
export function extraOf(extra: Record<string, unknown> | undefined): StreetExtra {
  const e = extra ?? {};
  return {
    energy: typeof e.energy === 'number' ? e.energy : 0,
    plan: typeof e.plan === 'string' ? e.plan : '',
    call: typeof e.call === 'string' ? e.call : '',
    parts: typeof e.parts === 'object' && e.parts ? (e.parts as Damage) : {},
    stops: typeof e.stops === 'number' ? e.stops : 0,
  };
}

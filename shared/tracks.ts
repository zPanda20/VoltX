/** The tracks a page can race on, with their scenery, credits and fixed cameras. */
import { bern, BERN_CREDITS, CREDITS, monaco, tempelhof, TEMPELHOF_CREDITS, tempelhofClockwise } from '../tracks/index.ts';
import { buildBern } from '../tracks/scenery/bern.ts';
import { buildMonaco, type Scene } from '../tracks/scenery/monaco.ts';
import { buildTempelhof } from '../tracks/scenery/tempelhof.ts';
import { allSpots, cameraSpots } from './cameras.ts';

/** `build` makes the scenery; `spots` the fixed cameras the director may use in it. */
export const TRACKS = {
  monaco: { label: 'Monaco', def: monaco, build: buildMonaco, credits: CREDITS, spots: cameraSpots },
  bern: { label: 'Bern', def: bern, build: buildBern, credits: BERN_CREDITS, spots: allSpots },
  tempelhof: { label: 'Tempelhof, counterclockwise', def: tempelhof, build: () => buildTempelhof(tempelhof), credits: TEMPELHOF_CREDITS, spots: allSpots },
  'tempelhof-clockwise': { label: 'Tempelhof, clockwise', def: tempelhofClockwise, build: () => buildTempelhof(tempelhofClockwise), credits: TEMPELHOF_CREDITS, spots: allSpots },
} satisfies Record<string, { label: string; def: unknown; build: () => unknown; credits: unknown; spots: (scene: Scene) => unknown }>;
export type TrackId = keyof typeof TRACKS;

/** The track a page was asked for, or Monaco. */
export const trackId = (asked: string | null): TrackId => (asked !== null && Object.hasOwn(TRACKS, asked) ? (asked as TrackId) : 'monaco');

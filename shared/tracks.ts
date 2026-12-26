/** The tracks a page can race on, with their scenery, credits and fixed cameras. */
import { bern, BERN_CREDITS, CREDITS, monaco, tempelhof, TEMPELHOF_CREDITS, tempelhofClockwise } from '../tracks/index.ts';
import { PARC, type ParcId } from '../tracks/parc.ts';
import { buildBern } from '../tracks/scenery/bern.ts';
import { buildMonaco, type Scene } from '../tracks/scenery/monaco.ts';
import { buildTempelhof } from '../tracks/scenery/tempelhof.ts';
import { allSpots, cameraSpots } from './cameras.ts';

/** Parc Fermé's circuits bring a few MB of scenery, so a page fetches it only when one of them is picked. */
const parc = (id: ParcId, label: string) => ({
  label,
  def: PARC[id].def,
  build: async (): Promise<Scene> => (await import('../tracks/scenery/parc.ts')).buildParc(PARC[id].def),
  credits: PARC[id].credits,
  spots: allSpots,
});

/** `build` makes the scenery; `spots` the fixed cameras the director may use in it. */
export const TRACKS = {
  monaco: { label: 'Monaco', def: monaco, build: buildMonaco, credits: CREDITS, spots: cameraSpots },
  bern: { label: 'Bern', def: bern, build: buildBern, credits: BERN_CREDITS, spots: allSpots },
  tempelhof: { label: 'Tempelhof, counterclockwise', def: tempelhof, build: () => buildTempelhof(tempelhof), credits: TEMPELHOF_CREDITS, spots: allSpots },
  'tempelhof-clockwise': { label: 'Tempelhof, clockwise', def: tempelhofClockwise, build: () => buildTempelhof(tempelhofClockwise), credits: TEMPELHOF_CREDITS, spots: allSpots },
  'hong-kong': parc('hong-kong', 'Hong Kong'),
  london: parc('london', 'London'),
  marrakesh: parc('marrakesh', 'Marrakesh'),
  'montreal-street': parc('montreal-street', 'Montreal'),
  'new-york': parc('new-york', 'New York'),
  paris: parc('paris', 'Paris'),
  'punta-del-este': parc('punta-del-este', 'Punta del Este'),
  rome: parc('rome', 'Rome'),
  santiago: parc('santiago', 'Santiago'),
  'sao-paulo': parc('sao-paulo', 'São Paulo'),
  seoul: parc('seoul', 'Seoul'),
} satisfies Record<string, { label: string; def: unknown; build: () => unknown; credits: unknown; spots: (scene: Scene) => unknown }>;
export type TrackId = keyof typeof TRACKS;

/** The track a page was asked for, or Monaco. */
export const trackId = (asked: string | null): TrackId => (asked !== null && Object.hasOwn(TRACKS, asked) ? (asked as TrackId) : 'monaco');

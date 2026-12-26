/** What the broadcast shows: one event on one track, session after session. The sessions themselves are Core's (shared/street.ts). */
import type { TrackId } from '../../shared/tracks.ts';

/** The circuits' names on the graphics. The menu's labels also say which way round. */
export const TRACK_NAMES: Record<TrackId, string> = { monaco: 'Monaco', bern: 'Bern', tempelhof: 'Berlin Tempelhof', 'tempelhof-clockwise': 'Berlin Tempelhof' };

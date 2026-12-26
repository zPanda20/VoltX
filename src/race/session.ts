/** What the broadcast is asked to show. What the rules say about a race is in shared/street.ts. */
import type { RaceSetup } from 'race-manager-3d-engine';
import type { TrackId } from '../../shared/tracks.ts';

/** Core's qualifying will bring groups and a shootout; until then there is the race. */
export type SessionKind = 'group' | 'shootout' | 'race';

/** One thing to watch from lights to flag. */
export interface Session {
  kind: SessionKind;
  /** On screen, above the track's name: "Race", "Qualifying, group 2". */
  label: string;
  track: TrackId;
  setup: RaceSetup;
}

/** The circuits' names on the graphics. The menu's labels also say which way round. */
export const TRACK_NAMES: Record<TrackId, string> = { monaco: 'Monaco', bern: 'Bern', tempelhof: 'Berlin Tempelhof', 'tempelhof-clockwise': 'Berlin Tempelhof' };

/**
 * Another game shows one of its own events with the broadcast: Motorsport World does, which keeps the calendar, the
 * contracts and the money. Before it loads src/race/main.ts in a page of its own, it sets `window.voltxHost`. The page
 * then asks nothing, saves nothing and links nowhere: it shows the event and hands the result back.
 *
 * The same event with the same `calls` and `commands` gives the same race without a picture (rules/street/).
 */
import type { CarResult, LoggedCommand } from 'race-manager-3d-engine';
import type { EventSetup, QualifyingLap, SeriesSwitches, StreetCalls } from '../../shared/street.ts';
import type { TrackId } from '../../shared/tracks.ts';

export interface Hosted {
  /** The host's name, for the buttons that lead back to it. */
  name: string;
  /** What the results and the race plan are headed with, such as "Round 3, Monaco". */
  title?: string;
  track: TrackId;
  /** Every car once. A driver's `team` has to be a make of data/makes.json: colours, chassis and paint go by it. */
  event: EventSetup;
  series: SeriesSwitches;
  /** The team the viewer runs, or null for watching only. */
  team: string | null;
  /** false runs qualifying without showing it. */
  qualifying: boolean;
  /** The race is over and the viewer goes back, or with null: the viewer left before the flag. */
  done(result: HostedResult | null): void;
}

export interface HostedResult {
  /** Every qualifying session's laps, in the order they were run. `entry` is a place in the event's entries. */
  qualifying: QualifyingLap[][];
  /** The grid, pole first, as places in the event's entries. `results` and `commands` name a car by its place here. */
  grid: number[];
  /** What each car on the grid was told before the start: the viewer's race plan for its own cars. */
  calls: StreetCalls[];
  results: CarResult[];
  /** The viewer's live calls, with the tick each was applied in. */
  commands: LoggedCommand[];
  /** How long the race was, and the engine's checksum of how it ended: the same race without a picture gives the same two. */
  ticks: number;
  checksum: string;
}

export const hosted: Hosted | null = (globalThis as { voltxHost?: Hosted }).voltxHost ?? null;

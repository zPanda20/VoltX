/** Yellows and weather as the page shows them, read from a race's events. No page here, so the tests can read it. */
import type { RaceEvent } from 'race-manager-3d-engine';
import { RAINS, type RainCall, type RainReport, type StreetConditions } from '../../shared/street.ts';

/** What the address asks for: ?rain=showers&yellows=1&wear=1. Undefined when nothing is on. */
export function conditionsIn(params: URLSearchParams): StreetConditions | undefined {
  const rain = params.get('rain') as RainCall | null;
  const asked: StreetConditions = {
    ...((params.get('yellows') === '1' || params.get('yellows') === 'safety') && { yellows: true }),
    ...(params.get('yellows') === 'safety' && { safetyCar: true }),
    ...(rain && rain !== 'dry' && RAINS.includes(rain) && { rain }),
    ...(params.get('wear') === '1' && { wear: true }),
  };
  return Object.keys(asked).length > 0 ? asked : undefined;
}

/** The other way round: an empty text takes a part out of the address. */
export const addressOf = ({ yellows, safetyCar, rain, wear }: StreetConditions): Record<'yellows' | 'rain' | 'wear', string> => ({ yellows: yellows ? (safetyCar ? 'safety' : '1') : '', rain: rain === 'dry' ? '' : (rain ?? ''), wear: wear ? '1' : '' });

export interface Flag {
  /** Called and not yet in force, in force, or about to go green. */
  phase: 'coming' | 'out' | 'ending';
  /** Whole seconds until it holds, or until green. 0 while it is out. */
  seconds: number;
  /** Is it a safety car that leads them? */
  safety: boolean;
}

/** The yellow at time `t`, or null when they race. */
export function flagAt(events: readonly RaceEvent[], t: number): Flag | null {
  let last: RaceEvent | null = null;
  for (const e of events) if (e.t <= t && (e.type === 'yellow' || e.type === 'yellow-ends' || e.type === 'green') && (!last || e.t >= last.t)) last = e;
  if (!last || last.type === 'green') return null;
  const { t: since } = last;
  const green = Math.max(-1, ...events.filter((e) => e.type === 'green' && e.t <= since).map((e) => e.t));
  const safety = events.some((e) => e.type === 'safety-car' && e.t > green && e.t <= t);
  const left = Math.ceil(last.t + (last.value ?? 0) - t);
  if (last.type === 'yellow-ends') return { phase: 'ending', seconds: Math.max(1, left), safety };
  return left > 0 ? { phase: 'coming', seconds: left, safety } : { phase: 'out', seconds: 0, safety };
}

export const flagWords = ({ phase, seconds, safety }: Flag): string => {
  const what = safety ? 'Safety car' : 'Full course yellow';
  return phase === 'coming' ? `${what} in ${seconds}` : phase === 'ending' ? `Green in ${seconds}` : what;
};

const read = new WeakMap<RaceEvent, RainReport>();

/** The last weather report before `t`, or null in a race that stays dry. */
export function weatherAt(events: readonly RaceEvent[], t: number): RainReport | null {
  let last: RaceEvent | null = null;
  for (const e of events) if (e.type === 'weather' && e.t <= t && (!last || e.t >= last.t)) last = e;
  if (!last) return null;
  let report = read.get(last);
  if (!report) read.set(last, (report = JSON.parse(last.note!) as RainReport));
  return report;
}

/** From here on it rains, and the road is damp or wet. */
export const RAINS_FROM = 0.05;
export const DAMP_FROM = 0.08;
export const WET_FROM = 0.4;

/** `short` is for a phone, where there is no room for the word "track". */
export function weatherWords({ rain, water }: RainReport, short = false): string {
  const road = (water >= WET_FROM ? 'Wet' : water >= DAMP_FROM ? 'Damp' : 'Dry') + (short ? '' : ' track');
  return rain >= RAINS_FROM ? `Rain, ${road.toLowerCase()}` : road;
}

/** What is to come, for the pit wall: when it starts, stops, or that it goes on. */
export function forecastWords({ rain, laps }: RainReport): string {
  const now = rain >= RAINS_FROM;
  const turns = laps.find((lap, i) => i > 0 && lap.rain >= RAINS_FROM !== now);
  if (turns) return now ? `Rain expected to stop around lap ${turns.lap}` : `Rain expected around lap ${turns.lap}`;
  return now ? 'Rain expected to the flag' : 'No rain expected';
}

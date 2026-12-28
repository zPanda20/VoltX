/** What the graphics say about an event of the race. Words only: no page, so the tests can read it. */
import type { DriverDef, RaceEvent } from 'race-manager-3d-engine';
import type { Part } from '../../shared/street.ts';

export type Tone = 'info' | 'good' | 'alert' | 'energy';
export interface Caption {
  /** When several are due at once, the highest shows. */
  rank: number;
  tone: Tone;
  /** The bright word in front. */
  label: string;
  /** What comes after it. */
  text: string;
  /** The cars it names, for their colours. */
  cars: number[];
}

/** Contacts softer than this (closing speed, m/s) are everyday rubbing. */
export const HARD_CONTACT = 4;

const PART_WORDS: Record<Part, string> = { nose: 'nose', coverFL: 'front left wheel cover', coverFR: 'front right wheel cover', coverRL: 'rear left wheel cover', coverRR: 'rear right wheel cover', tail: 'rear end' };
export const partWords = (part: string): string => PART_WORDS[part as Part] ?? part;

/** "+1.3", "+12.4", "+1:02.4". */
export function gapWords(seconds: number): string {
  const s = Math.max(0, seconds);
  if (s < 60) return `+${s.toFixed(1)}`;
  return `+${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`;
}

/** "1:23.456". */
export function lapWords(seconds: number): string {
  const whole = Math.floor(seconds / 60);
  return `${whole}:${(seconds - whole * 60).toFixed(3).padStart(6, '0')}`;
}

/** "9:41.2", a race's length. */
export function raceWords(seconds: number): string {
  const whole = Math.floor(seconds / 60);
  return `${whole}:${(seconds - whole * 60).toFixed(1).padStart(4, '0')}`;
}

/** Did a dive that is over go in at a corner? The race also ends one that never found its moment. */
const wentIn = (over: RaceEvent, events: readonly RaceEvent[]): boolean =>
  events.slice(0, events.indexOf(over)).filter((e) => (e.type === 'dive' || e.type === 'dive-over') && e.cars[0] === over.cars[0]).at(-1)?.type === 'dive';

/**
 * The caption an event gets, or null for one that needs no words.
 * @param laps the race distance
 * @param events the race's events so far, to tell a dive that went in from one that didn't
 */
export function captionFor(event: RaceEvent, drivers: readonly DriverDef[], laps: number, events: readonly RaceEvent[]): Caption | null {
  const name = (k: number) => drivers[event.cars[k]!]?.name ?? '';
  const one = (rank: number, tone: Tone, label: string, text = name(0)): Caption => ({ rank, tone, label, text, cars: event.cars.slice(0, 1) });
  const two = (rank: number, tone: Tone, label: string, joint: string): Caption => ({ rank, tone, label, text: `${name(0)} ${joint} ${name(1)}`, cars: event.cars.slice(0, 2) });
  switch (event.type) {
    case 'lights-out':
      return { rank: 9, tone: 'good', label: 'Lights out', text: '', cars: [] };
    case 'finish':
      return event.value === 1 ? one(10, 'good', 'Winner') : null;
    case 'lead':
      return one(8, 'info', 'New leader', event.note === 'pit' ? `${name(0)}, as ${name(1)} stops` : name(0));
    case 'lap':
      return event.value === laps && laps > 1 ? { rank: 7, tone: 'info', label: 'Final lap', text: '', cars: [] } : null;
    case 'spin':
      return one(7, 'alert', 'Spin');
    case 'failure':
      return one(7, 'alert', event.note === 'puncture' ? 'Puncture' : event.note === 'engine' ? 'Losing power' : 'Out of the race');
    case 'empty':
      return one(7, 'energy', 'Out of energy');
    case 'damage':
      // A bent part shows on the car and in the tower. Only one that comes off gets words.
      return event.value === 2 ? one(6, 'alert', 'Damage', `${name(0)} loses the ${partWords(event.note ?? '')}`) : null;
    case 'jump-start':
      return one(6, 'alert', 'Jump start', `${name(0)}, +${event.value ?? 0} s`);
    case 'penalty':
      return one(6, 'alert', 'Penalty', `${name(0)}, +${event.value ?? 0} s`);
    case 'stall':
      return one(5, 'alert', 'Slow away');
    case 'pit-in':
      return one(5, 'info', 'In the pits');
    case 'lean-over':
      // The hip check itself is seen. What came of it is the news.
      return event.note === 'gained' ? two(5, 'good', 'Hip check', 'shoulders past') : event.note === 'cost' ? two(4, 'alert', 'Hip check', 'loses out to') : null;
    case 'dive':
      return two(5, 'info', 'Dive', 'goes for');
    case 'dive-over':
      return event.note === 'gained' && wentIn(event, events) ? two(5, 'good', 'Dive', 'gets past') : null;
    case 'swap-over':
      return event.note === 'done' ? { ...two(5, 'info', 'Team order', ''), text: `${name(0)} lets ${name(1)} past` } : null;
    case 'contact':
      return event.note !== 'side' && (event.value ?? 0) >= HARD_CONTACT ? two(5, 'alert', 'Contact', 'and') : null;
    case 'fastest-lap':
      return one(4, 'good', 'Fastest lap', `${name(0)}, ${lapWords(event.value ?? 0)}`);
    default:
      return null;
  }
}

/**
 * The same for a timed session: a lap time and where it puts the car, and the trouble a car can get into. Nobody
 * leads and nobody wins, so the race's other captions stay away.
 * @param events the session's events so far, to rank a lap among the ones before it
 * @param shootout the quickest lap there is pole for now
 */
export function timedCaptionFor(event: RaceEvent, drivers: readonly DriverDef[], events: readonly RaceEvent[], shootout: boolean): Caption | null {
  const name = drivers[event.cars[0]!]?.name ?? '';
  if (event.type === 'lap-time') {
    const time = event.value ?? 0;
    const place = 1 + events.filter((other) => other.type === 'lap-time' && other !== event && other.t <= event.t && (other.value ?? Infinity) < time).length;
    if (place === 1) return { rank: 8, tone: 'good', label: shootout ? 'Provisional pole' : 'Quickest', text: `${name}, ${lapWords(time)}`, cars: event.cars.slice(0, 1) };
    return { rank: 6, tone: 'info', label: `P${place}`, text: `${name}, ${lapWords(time)}`, cars: event.cars.slice(0, 1) };
  }
  if (event.type === 'out') return shootout ? { rank: 3, tone: 'info', label: 'On track', text: name, cars: event.cars.slice(0, 1) } : null;
  return ['spin', 'failure', 'damage', 'contact'].includes(event.type) ? captionFor(event, drivers, 0, events) : null;
}

/** How long a caption stays (s the viewer sees), and how late one may still come up. */
export const CAPTION = { show: 3.2, least: 1.4, stale: 6 };

/**
 * Captions one at a time. Events of a live race can turn up a moment after they happened, so this goes through the
 * ones it hasn't read yet instead of looking for those at the current time.
 */
export class CaptionQueue {
  /** A live race sorts a late event in among the ones before it, so they are known by themselves, not by their place. */
  private readonly words: (event: RaceEvent) => Caption | null;
  private readonly read = new Set<RaceEvent>();
  private count = -1;
  private waiting: { caption: Caption; t: number }[] = [];
  /** On screen now. */
  shown: Caption | null = null;
  private shownFor = 0;

  /** @param words the caption an event gets, or null: `captionFor` for a race, `timedCaptionFor` for qualifying */
  constructor(words: (event: RaceEvent) => Caption | null) {
    this.words = words;
  }

  /** Forget everything up to now: after a jump in playback. */
  skip(events: readonly RaceEvent[]): void {
    for (const event of events) this.read.add(event);
    this.count = events.length;
    this.waiting = [];
    this.shown = null;
  }

  /**
   * @param t playback time (race s)
   * @param seen seconds the viewer saw since the last call
   * @param speed race seconds per second seen
   */
  update(events: readonly RaceEvent[], t: number, seen: number, speed = 1): Caption | null {
    // Nothing is ever taken out of the list, so the same length means nothing new.
    for (const event of events.length === this.count ? [] : events) {
      if (this.read.has(event)) continue;
      this.read.add(event);
      const caption = this.words(event);
      if (!caption) continue;
      // The best lap falls many times as the field ends its second lap: only the last one is news.
      if (event.type === 'fastest-lap') this.waiting = this.waiting.filter((w) => w.caption.label !== caption.label);
      // One the race only knew of after its time is news from now, not from then: or it would be stale on arrival.
      this.waiting.push({ caption, t: Math.max(event.t, t) });
    }
    this.count = events.length;
    this.shownFor += seen;
    if (this.shown && this.shownFor >= CAPTION.show) this.shown = null;
    // Too old to be news.
    this.waiting = this.waiting.filter((w) => t - w.t < CAPTION.stale * speed);
    let best = -1;
    this.waiting.forEach((w, i) => {
      if (w.t <= t && (best < 0 || w.caption.rank > this.waiting[best]!.caption.rank)) best = i;
    });
    if (best < 0) return this.shown;
    const next = this.waiting[best]!.caption;
    // Something bigger interrupts. Anything else waits until the one on screen has been read.
    if (!this.shown || next.rank > this.shown.rank || this.shownFor >= CAPTION.least) {
      this.waiting.splice(best, 1);
      this.shown = next;
      this.shownFor = 0;
    }
    return this.shown;
  }
}

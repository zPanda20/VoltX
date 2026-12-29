/**
 * The battery over the race, a bar for each lap: what the plan makes of it, and during the race what the car has really
 * used. The bars and their words are worked out apart from the page, so the tests can read them.
 */
import { forLaps, type EnergyCall, type Forecast } from '../../shared/street.ts';

/** What a lap is for: spending more than an even share of the battery, about that, or less. */
export type LapKind = 'attack' | 'even' | 'save' | 'empty';
/** This far off an even share a lap still counts as even. */
const EVEN = 0.05;
/** In a longer race the plans are spread over more laps and each lap differs less, so there less is enough to tell what a lap is planned for. */
const evenFor = (laps: number): number => EVEN * forLaps(laps);
export const KIND_WORDS: Record<LapKind, string> = { attack: 'Attack', even: 'Even', save: 'Save', empty: 'Empty' };

export interface LapBar {
  /** Share of the battery. */
  use: number;
  kind: LapKind;
  /** The lap has been driven: this is what it really took. */
  done: boolean;
}

/** `even`: what an even share of the battery is. With a compulsory stop there is more than one battery to share out. */
const kindOf = (use: number, even: number, within = EVEN): LapKind => (use > even * (1 + within) ? 'attack' : use < even * (1 - within) ? 'save' : 'even');

/** Running dry this close to the flag (laps) is within what a forecast can miss by. */
const CLOSE = 0.15;
/** The lap, from 1, on which the battery will be empty, or null. */
export const dryLap = ({ laps, dry }: Forecast): number | null => (dry !== null && dry < laps.length - CLOSE ? Math.floor(dry) + 1 : null);

/** @param plan what the plan gives each lap (`planLaps`) */
export const planBars = (plan: readonly number[], batteries = 1): LapBar[] => plan.map((use) => ({ use, kind: kindOf(use, batteries / plan.length, evenFor(plan.length)), done: false }));

/**
 * The race so far, and what the present call makes of the rest.
 * @param driven laps done, and what each took where it was seen
 */
export function raceBars(plan: readonly number[], ahead: Forecast, call: EnergyCall, driven: readonly (number | null)[], batteries = 1): LapBar[] {
  const dry = dryLap(ahead) ?? Infinity;
  return planBars(plan, batteries).map((planned, lap) => {
    if (lap < driven.length) {
      // One that was not seen shows its plan.
      const use = driven[lap] ?? planned.use;
      const even = batteries / plan.length;
      // No lap comes out exactly as planned: close to it, it was the lap it was meant to be.
      return { use, kind: Math.abs(use - planned.use) <= even * EVEN ? planned.kind : kindOf(use, even), done: true };
    }
    // To come: a lap is for what the call says, and where that has ended for what the plan says.
    const kind = lap + 1 >= dry ? 'empty' : ahead.called[lap] && call !== 'hold' ? call : planned.kind;
    return { use: ahead.laps[lap]!, kind, done: false };
  });
}

export interface Phase {
  kind: LapKind;
  /** Laps, from 1, both included. */
  from: number;
  to: number;
}
/** Laps of one kind in a row, as one. */
export function phases(bars: readonly LapBar[]): Phase[] {
  const found: Phase[] = [];
  bars.forEach(({ kind }, i) => {
    const last = found.at(-1);
    if (last?.kind === kind) last.to = i + 1;
    else found.push({ kind, from: i + 1, to: i + 1 });
  });
  return found;
}

/** "Attack laps 1 to 2, save laps 3 to 7, attack lap 8". */
export const phaseWords = (list: readonly Phase[]): string =>
  list.map(({ kind, from, to }, i) => `${i ? KIND_WORDS[kind].toLowerCase() : KIND_WORDS[kind]} lap${to > from ? `s ${from} to ${to}` : ` ${from}`}`).join(', ');

const percent = (part: number): string => `${(part * 100).toFixed(1)}%`;

/** A stretch shorter than this share of the race is too narrow for its word. */
const WORD_FITS = 0.12;

/** The whole race as one line in the colours of its laps. `words`: with what each stretch is for. */
export const strip = (bars: readonly LapBar[], words = false): string =>
  `<span class="strip"${words ? '' : ' aria-hidden="true"'}>${phases(bars)
    .map(({ kind, from, to }) => `<i class="${kind}" style="flex-grow:${to - from + 1}">${words && (to - from + 1) / bars.length >= WORD_FITS ? KIND_WORDS[kind] : ''}</i>`)
    .join('')}</span>`;

/** Something other than the battery that happens on a lap, from 1. */
export interface Mark {
  lap: number;
  kind: 'stop' | 'mode';
  /** Short: it stands under one lap. */
  word: string;
  title: string;
  done?: boolean;
}
const chips = (marks: readonly Mark[], lap: number): string => marks.filter((mark) => mark.lap === lap).map(({ kind, word, title, done }) => `<b class="on-${kind}${done ? ' done' : ''}" title="${title}">${word}</b>`).join('');

/** Each kind has a row of its own: with many laps a word is wider than its lap. */
const MARK_ROWS = [['mode', 'Attack'], ['stop', 'Stop']] as const;

/** More laps than this leave no room for a number on each. */
const NUMBERED = 12;

/**
 * The plan before the race.
 * @param flatOut share of the battery a lap takes with no lifting at all: the height of the chart
 * @param end what is left after each lap, where it isn't simply what the bars leave
 */
export function planChart(bars: readonly LapBar[], flatOut: number, marks: readonly Mark[] = [], end?: readonly number[]): string {
  const top = Math.max(flatOut, ...bars.map(({ use }) => use));
  const numbers = bars.length <= NUMBERED;
  let left = 1;
  const after = end ?? bars.map(({ use }) => Math.max(0, (left -= use)));
  const row = (cells: string[]) => `<div class="foot">${cells.map((cell) => `<span>${cell}</span>`).join('')}</div>`;
  const whole = (share: number) => `${Math.round(share * 100)}%`;
  const columns = bars.map(({ use, kind }) => `<span><i class="${kind}" style="height:${percent(use / top)}">${numbers ? whole(use) : ''}</i></span>`);
  return `<div class="chart" role="img" aria-label="${phaseWords(phases(bars))}">
    <b>Used</b><div class="bars"><em style="bottom:${percent(flatOut / top)}"><u>Flat out</u></em>${columns.join('')}</div>
    <b></b>${strip(bars, true)}
    ${MARK_ROWS.map(([kind, name]) => [name, marks.filter((mark) => mark.kind === kind)] as const).filter(([, some]) => some.length).map(([name, some]) => `<b>${name}</b><div class="foot marks">${bars.map((_, i) => `<span>${chips(some, i + 1)}</span>`).join('')}</div>`).join('')}
    <b>Lap</b>${row(bars.map((_, i) => (numbers || (i + 1) % 5 === 0 ? String(i + 1) : '')))}
    ${numbers ? `<b>Left</b>${row(after.map(whole))}` : ''}</div>`;
}

/**
 * The same during the race, small: laps done are solid, laps to come are what the present call makes of them.
 * @param plan what each lap takes by the plan: a line across its bar
 */
export function raceChart(bars: readonly LapBar[], plan: readonly number[], flatOut: number, marks: readonly Mark[] = []): string {
  const top = Math.max(flatOut, ...bars.map(({ use }) => use));
  const now = bars.findIndex(({ done }) => !done);
  return bars
    .map(({ use, kind, done }, i) => `<span class="${done ? 'done' : i === now ? 'now' : ''}"><i class="${kind}" style="height:${percent(kind === 'empty' ? 1 : use / top)}"></i><em style="bottom:${percent((plan[i] ?? 0) / top)}"></em>${chips(marks, i + 1)}</span>`)
    .join('');
}

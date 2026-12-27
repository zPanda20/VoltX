/** What a team decides before the race, and the words for it. No page, so the tests can read it. */
import config from '../../config/street.json' with { type: 'json' };
import { PARTS, type EnergyCall, type EnergyPlan, type Parts, type StreetCalls } from '../../shared/street.ts';
import { partWords } from '../race/story.ts';

export interface CarPlan {
  energy: EnergyPlan;
  /** Who decides about a stop for repairs. */
  repairs: 'driver' | 'never';
}
export const newPlan = (): CarPlan => ({ energy: 'even', repairs: 'driver' });
/** The part of a plan the rules take with the entry. The rest is ordered as the race begins. */
export const entryCalls = (plan: CarPlan): StreetCalls => ({ plan: plan.energy });

export interface Choice<T extends string> {
  value: T;
  label: string;
  hint: string;
}
export const ENERGY_PLANS: Choice<EnergyPlan>[] = [
  { value: 'even', label: 'Even', hint: 'The same share of the battery every lap.' },
  { value: 'early', label: 'Early', hint: 'Uses more in the first half to fight for places, and saves later.' },
  { value: 'late', label: 'Late', hint: 'Saves in the first half, and has more left for the end.' },
];
export const REPAIRS: Choice<CarPlan['repairs']>[] = [
  { value: 'driver', label: 'Driver decides', hint: 'Comes in when the damage would cost more time than the stop.' },
  { value: 'never', label: 'Stay out', hint: 'Keeps going with broken parts. You can still call the car in.' },
];
export const CALL_WORDS: Record<EnergyCall, Choice<EnergyCall>> = {
  save: { value: 'save', label: 'Save', hint: 'Lifts earlier and stays in the tow, to have more battery later' },
  hold: { value: 'hold', label: 'Hold', hint: 'Drives to the plan' },
  attack: { value: 'attack', label: 'Attack', hint: 'Goes for every pass. Drains the battery fast' },
};

/** "1st", "2nd", "11th". */
export function ordinal(n: number): string {
  const teen = n % 100 >= 11 && n % 100 <= 13;
  return `${n}${teen ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th')}`;
}

/** The battery against the plan: "2% over plan". */
export function planWords(over: number): string {
  const pct = Math.round(over * 100);
  return pct === 0 ? 'On plan' : `${Math.abs(pct)}% ${pct > 0 ? 'over' : 'under'} plan`;
}

/** What is wrong with the car, the worst first, or ''. */
export function damageWords(parts: Parts): string {
  const at = (level: number, word: string) => PARTS.filter((part) => parts[part] === level).map((part) => `${partWords(part)} ${word}`);
  const words = [...at(2, 'broken'), ...at(1, 'bent')].join(', ');
  return words && `${words[0]!.toUpperCase()}${words.slice(1)}`;
}

/** Seconds the car would stand in its box: what the rules count for the parts, without a puncture. */
export function standsFor(parts: Parts): number {
  const { repair } = config.damage;
  return PARTS.reduce((sum, part) => sum + (parts[part] ? repair[part === 'nose' || part === 'tail' ? part : 'cover'][parts[part] - 1]! : 0), config.pit.stand);
}

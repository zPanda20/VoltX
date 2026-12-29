/** What a team decides before the race, and the words for it. No page, so the tests can read it. */
import config from '../../config/street.json' with { type: 'json' };
import { CHARGES, chargeOf, PARTS, type Aggression, type Charge, type EnergyCall, type EnergyPlan, type ModeZone, type Part, type Parts, type SeriesSwitches, type StopWindow, type StreetCalls, type Timing, type Wheel } from '../../shared/street.ts';

export interface CarPlan {
  energy: EnergyPlan;
  aggression: Aggression;
  /** Who decides about a stop for repairs. */
  repairs: 'driver' | 'never';
  /** When it takes Attack Mode, in a race that has it. */
  attackMode: Timing;
  /** At the end of which lap it makes the compulsory stop. Null in a race without one. */
  stop: number | null;
  /** How long it charges there. */
  charge: Charge;
}
export const newPlan = (stop: number | null = null): CarPlan => ({ energy: 'even', aggression: 'balanced', repairs: 'driver', attackMode: 'middle', stop, charge: 'medium' });
/** The laps to begin with. To charge, the two cars of a team share a box, so they come in on different laps. */
export function firstStops({ from, drivers }: StopWindow, shareBox: boolean): [number, number] {
  const at = Math.round((drivers.from + drivers.to) / 2);
  return [at, shareBox ? Math.max(from, at - 1) : at];
}
/** The part of a plan the rules take with the entry. The rest is ordered as the race begins. */
export const entryCalls = (plan: CarPlan): StreetCalls => ({ plan: plan.energy, aggression: plan.aggression, attackMode: plan.attackMode, ...(plan.stop !== null && { stop: plan.stop, charge: plan.charge }) });

/** The rules a race can switch on, in words. */
export const SERIES: Record<keyof SeriesSwitches, { label: string; hint: string }> = {
  attackMode: { label: 'Attack Mode', hint: `A zone off the racing line gives ${config.series.attackMode.power} kW more for ${config.series.attackMode.seconds} seconds. Every car takes it twice.` },
  pitBoost: { label: 'Pit boost', hint: `Every car stops once to charge, for ${config.series.pitBoost.seconds.slice(0, -1).join(', ')} or ${config.series.pitBoost.seconds.at(-1)} seconds.` },
  carSwap: { label: 'Car swap', hint: 'Every car changes once to a second car, with a full battery and new tires.' },
};
/** What the address says after `rules=`: "attackMode,pitBoost". A race has only one kind of stop. */
export function seriesFrom(words: string | null): SeriesSwitches {
  const on = (words ?? '').split(',');
  const has = (name: keyof SeriesSwitches) => on.includes(name);
  return { ...(has('attackMode') && { attackMode: true }), ...(has('pitBoost') ? { pitBoost: true } : has('carSwap') && { carSwap: true }) };
}
export const seriesWords = (series: SeriesSwitches): string => (Object.keys(SERIES) as (keyof SeriesSwitches)[]).filter((name) => series[name]).join(',');


/** How far round the lap a driver makes up its mind about Attack Mode, as a share of it. */
export const decidesAt = ({ from }: ModeZone, lapLength: number): number => Math.max(0, from + config.series.attackMode.before - config.series.attackMode.decides) / lapLength;

/** An Attack Mode still to come, by the plan's shares of the race. */
export interface ModesAhead {
  /** When it wants each of those that are left, as a share of the race. */
  shares: readonly number[];
  laps: number;
  /** The first lap, from 1, on which it can still take one. */
  from: number;
  /** The lap of a stop still to come: half of it would go to waste in the pit lane. */
  stop?: number | null;
  /** Told to take the next one as soon as it can. */
  told?: boolean;
  /** How far round the lap a driver makes up its mind, as a share of it. */
  zone?: number;
}
/** The laps on which it will take them, as the rules have it: one a lap, not on the lap of the stop, and in time to use it up before the flag. */
export function modesAhead({ shares, laps, from, stop = null, told = false, zone = 1 }: ModesAhead): number[] {
  const can: number[] = [];
  for (let lap = Math.max(from, config.series.attackMode.fromLap); lap < laps; lap++) if (lap !== stop) can.push(lap);
  const found: number[] = [];
  shares.forEach((share, i) => {
    const last = found.at(-1) ?? 0;
    // Told to take it, a driver does, also on the lap of the stop and on the last one.
    if (told && i === 0) return void (from <= laps && found.push(from));
    const free = can.filter((lap) => lap > last);
    // Late in the race it takes one early rather than lose it.
    const latest = free.length - (shares.length - i);
    const wanted = free.findIndex((lap) => lap - 1 + zone >= share * laps);
    const at = free[Math.max(0, Math.min(latest, wanted < 0 ? latest : wanted))];
    if (at !== undefined) found.push(at);
  });
  return found;
}
/** The laps, from 1, on which a car with this plan means to take Attack Mode. A gap behind can move them by one. */
export const modeLaps = (timing: Timing, laps: number, zone?: number, stop: number | null = null): number[] => modesAhead({ shares: config.series.attackMode.plans[timing], laps, from: 1, stop, ...(zone !== undefined && { zone }) });

export interface Choice<T extends string> {
  value: T;
  label: string;
  hint: string;
}
export const ENERGY_PLANS: Choice<EnergyPlan>[] = [
  { value: 'even', label: 'Even', hint: 'About the same every lap, and a push at the end.' },
  { value: 'early', label: 'Attack first', hint: 'Fights for places in the first half, and saves later.' },
  { value: 'late', label: 'Save first', hint: 'Sits in the tow in the first half, and attacks later.' },
];
export const AGGRESSION: Choice<Aggression>[] = [
  { value: 'clean', label: 'Clean', hint: 'Tries fewer passes, seldom dives or leans on anyone, and makes fewer mistakes.' },
  { value: 'balanced', label: 'Balanced', hint: "The driver's own way of racing." },
  { value: 'hard', label: 'Elbows out', hint: 'Tries more passes, dives and leans on others, and makes more mistakes and damage.' },
];
/** How many laps a charge is worth. `lap`: what one takes in the race, as a share of the battery. */
const lapsWorth = (gain: number, lap: number): string => (Math.round((gain / lap) * 10) / 10).toFixed(1);
/** `stop`: at the end of which lap. `lap`: what one takes in the race, as a share of the battery. */
export const chargeChoices = (stop: number, laps: number, lap: number): Choice<Charge>[] =>
  CHARGES.map((value) => {
    const { seconds, gain } = chargeOf(value, stop, laps);
    return { value, label: `${seconds} seconds`, hint: `${Math.round(gain * 100)}% of the battery, about ${lapsWorth(gain, lap)} laps.` };
  });
export const REPAIRS: Choice<CarPlan['repairs']>[] = [
  { value: 'driver', label: 'Driver decides', hint: 'Comes in when the damage would cost more time than the stop.' },
  { value: 'never', label: 'Stay out', hint: 'Keeps going with broken parts. You can still call the car in.' },
];
export const timingChoices = (hints: Record<Timing, string>): Choice<Timing>[] => [
  { value: 'early', label: 'Early', hint: hints.early },
  { value: 'middle', label: 'Middle', hint: hints.middle },
  { value: 'late', label: 'Late', hint: hints.late },
];
export const CALL_WORDS: Record<EnergyCall, Choice<EnergyCall>> = {
  save: { value: 'save', label: 'Save', hint: 'Lifts earlier and stays in the tow, to have more battery later' },
  hold: { value: 'hold', label: 'Stick to plan', hint: 'Drives to the plan you set before the race' },
  attack: { value: 'attack', label: 'Attack', hint: 'Goes for every pass. Up to three laps in a row can be saved back later. All race, the battery runs out early' },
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

/** Shorter than the captions' words: the pit wall is narrow. */
const COVERS: Partial<Record<Part, string>> = { coverFL: 'front left', coverFR: 'front right', coverRL: 'rear left', coverRR: 'rear right' };

/** Covers in as few words as say which: "front covers", "three covers". */
function coverWords(covers: readonly Part[]): string {
  if (covers.length < 2) return covers.map((part) => `${COVERS[part]} cover`).join();
  if (covers.length > 2) return covers.length === 4 ? 'all covers' : 'three covers';
  const side = ['front', 'rear', 'left', 'right'].find((word) => covers.every((part) => COVERS[part]!.includes(word)));
  return `${side ?? 'two'} covers`;
}

/** What is left of the tires, and from when on they can puncture. */
export const tireWords = (wear: number): string => (wear >= 1 ? 'Tires worn out' : `Tires ${Math.round((1 - wear) * 100)}%`) + (inDanger(wear) ? ', puncture risk' : '');
/** Old enough that the danger of a puncture grows. */
export const inDanger = (wear: number): boolean => wear > config.conditions.punctures.from;

/** What is wrong with the car, the worst first, or ''. `flat`: it has a puncture. `hubs`: the wheels whose hub is bent. */
export function damageWords(parts: Parts, flat = false, hubs: readonly Wheel[] = []): string {
  const at = (level: number, word: string): string[] => {
    const hurt = PARTS.filter((part) => parts[part] === level);
    const names = [...hurt.filter((part) => !COVERS[part]), coverWords(hurt.filter((part) => COVERS[part]))].filter(Boolean);
    return names.length ? [`${names.join(', ').replace(/, (?=[^,]*$)/, ' and ')} ${word}`] : [];
  };
  const words = [...(flat ? ['puncture'] : []), ...at(2, 'broken'), ...(hubs.length ? [hubs.length > 1 ? `${hubs.length} wheel hubs bent` : `${COVERS[`cover${hubs[0]!}`]} wheel hub bent`] : []), ...at(1, 'bent')].join(', ');
  return words && `${words[0]!.toUpperCase()}${words.slice(1)}`;
}

/** Seconds the car would stand in its box: what the rules count for the parts, a puncture and bent hubs, and at least a change of tires where they wear (`wears`). */
export function standsFor(parts: Parts, flat = false, wears = false, hubs = 0): number {
  const { repair, tire, hub } = config.damage;
  const repairs = PARTS.reduce((sum, part) => sum + (parts[part] ? repair[part === 'nose' || part === 'tail' ? part : 'cover'][parts[part] - 1]! : 0), (flat ? tire : 0) + hub * hubs);
  return config.pit.stand + Math.max(repairs, wears ? config.conditions.wear.change : 0);
}

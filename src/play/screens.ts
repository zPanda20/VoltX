/** The screens before the race: which team, and the plan for its two cars. */
import type { Entry } from 'race-manager-3d-engine';
import type { Chassis } from '../../assets/cars/cars.ts';
import { makeOf, MAKES } from '../../data/makes.ts';
import { LIVERIES } from '../../liveries/liveries.ts';
import { el, esc, plate, teamBar } from '../race/graphics/dom.ts';
import { batteries, planOf, stopWindow, type EnergyMap, type EnergyPlan, type SeriesSwitches, type StopPlan, type Timing } from '../../shared/street.ts';
import { planBars, planChart, strip, type Mark } from './chart.ts';
import { AGGRESSION, ENERGY_PLANS, modeLaps, newPlan, ordinal, REPAIRS, SERIES, timingChoices, type CarPlan, type Choice } from './choices.ts';
import './play.css';

const SHAPES: Record<Chassis, string> = { arrow: 'Arrow chassis', bruiser: 'Bruiser chassis', delta: 'Delta chassis' };

export interface Start {
  /** A team's id, or null to watch. */
  team: string | null;
  track: string;
  qualifying: boolean;
  series: SeriesSwitches;
}

/** The first screen. `onStart` loads the event. */
export function showStart(host: HTMLElement, entries: readonly Entry[], tracks: Record<string, { label: string }>, track: string, series: SeriesSwitches, onStart: (start: Start) => void): void {
  const box = el(host, 'div', 'start');
  const teams = MAKES.map((make) => {
    const drivers = entries.filter((e) => e.driver.team === make.id).map(({ driver }) => {
      const colors = LIVERIES.find((l) => l.team === make.id && l.number === driver.number)?.colors ?? make.colors;
      return `<span>${plate(driver.number, colors)}${esc(driver.name)}</span>`;
    });
    return `<button data-team="${esc(make.id)}">${teamBar(make.colors)}<strong>${esc(make.name)}</strong><small>${SHAPES[make.chassis]}</small>${drivers.join('')}</button>`;
  });
  box.innerHTML = `<div class="sheet"><header><span>VoltX</span><h2>Pick your team</h2><p>You run both cars: set the plan, then make the calls while they race.</p></header>
    <div class="options"><label>Track <select id="start-track"></select></label><label><input type="checkbox" id="start-qualifying" checked> Show qualifying first</label>
      <label title="${SERIES.attackMode.hint}"><input type="checkbox" id="start-mode"${series.attackMode ? ' checked' : ''}> Attack Mode</label>
      <label>Pit stop <select id="start-stop"><option value="">Only for repairs</option>${(['pitBoost', 'carSwap'] as const).map((kind) => `<option value="${kind}"${series[kind] ? ' selected' : ''}>${SERIES[kind].label}</option>`).join('')}</select></label>
      <p class="rules"></p></div>
    <div class="scroll"><div class="teams">${teams.join('')}</div></div>
    <footer><button class="watch">Just watch the race</button></footer></div>`;
  const menu = box.querySelector<HTMLSelectElement>('#start-track')!;
  menu.append(...Object.entries(tracks).map(([id, { label }]) => new Option(label, id, id === track, id === track)));
  const qualifying = box.querySelector<HTMLInputElement>('#start-qualifying')!;
  const mode = box.querySelector<HTMLInputElement>('#start-mode')!;
  const stop = box.querySelector<HTMLSelectElement>('#start-stop')!;
  const chosen = (): SeriesSwitches => ({ ...(mode.checked && { attackMode: true }), ...(stop.value && { [stop.value]: true }) });
  // What the rules that are on mean, in a line each.
  const explain = () => (box.querySelector('.rules')!.textContent = (Object.keys(chosen()) as (keyof SeriesSwitches)[]).map((name) => SERIES[name].hint).join(' '));
  mode.onchange = stop.onchange = explain;
  explain();
  const start = (team: string | null) => onStart({ team, track: menu.value, qualifying: qualifying.checked, series: chosen() });
  for (const button of box.querySelectorAll<HTMLElement>('[data-team]')) button.onclick = () => start(button.dataset.team!);
  box.querySelector<HTMLElement>('.watch')!.onclick = () => start(null);
}

export interface PlannedCar {
  /** Place on the grid, 0 is pole. */
  car: number;
  entry: Entry;
}

/**
 * The plan for both cars, before the race.
 * @param map what this track takes from the battery
 * @param series the rules that are on. `out`: how far round the lap the pit lane begins, as a share of it
 * @returns the plans, in the order of `cars`, once the player starts the race
 */
export function askPlan(host: HTMLElement, title: string, laps: number, map: EnergyMap, cars: readonly PlannedCar[], series: SeriesSwitches = {}, out = 1): Promise<CarPlan[]> {
  const plans = cars.map((_, i) => newPlan(i > 0 && series.pitBoost));
  const box = el(host, 'div', 'plan');
  const kind = series.pitBoost ? 'boost' : series.carSwap ? 'swap' : null;
  const { from, to } = stopWindow(laps);
  const stopLap: Record<Timing, number> = { early: from, middle: Math.round((from + to) / 2), late: to };
  const stopOf = ({ stop }: CarPlan): StopPlan | null => kind && { kind, at: stopLap[stop], made: null, out };
  const barsOf = (plan: CarPlan, energy: EnergyPlan = plan.energy) => planBars(planOf(map, energy, laps, stopOf(plan)).uses, batteries(stopOf(plan)));
  const marksOf = (plan: CarPlan): Mark[] => [
    ...(kind ? [{ lap: stopLap[plan.stop], kind: 'stop' as const, word: kind === 'boost' ? 'Charge' : 'Swap', title: `${kind === 'boost' ? 'Charges' : 'Changes cars'} at the end of lap ${stopLap[plan.stop]}` }] : []),
    ...(series.attackMode ? modeLaps(plan.attackMode, laps).map((lap) => ({ lap, kind: 'mode' as const, word: 'AM', title: `Attack Mode on about lap ${lap}` })) : []),
  ];
  const chartOf = (plan: CarPlan) => planChart(barsOf(plan), map.lap / map.battery, marksOf(plan), planOf(map, plan.energy, laps, stopOf(plan)).left);
  const lasts = Math.min(laps, (batteries(stopOf(plans[0]!)) * map.battery) / map.lap);
  const modes = timingChoices(Object.fromEntries((['early', 'middle', 'late'] as const).map((timing) => [timing, `About laps ${modeLaps(timing, laps).join(' and ')}.`])) as Record<Timing, string>);
  const stops = timingChoices({
    early: `End of lap ${stopLap.early}.${kind === 'swap' ? ' Fast to the stop, but then the second battery hardly lasts.' : ''}`,
    middle: `End of lap ${stopLap.middle}.${kind === 'swap' ? ' Shares the two batteries out evenly.' : ''}`,
    late: `End of lap ${stopLap.late}.${kind === 'swap' ? ' Saves hard first, then has plenty for the end.' : ''}`,
  });
  /** `under`: what stands under a choice's words. */
  const group = <T extends string>(name: string, legend: string, choices: Choice<T>[], chosen: T, under: (value: T) => string = () => '') =>
    `<fieldset><legend>${legend}</legend>${choices.map(({ value, label, hint }) => `<label><input type="radio" name="${name}" value="${value}"${value === chosen ? ' checked' : ''}><span><b>${label}</b><small>${hint}</small>${under(value)}</span></label>`).join('')}</fieldset>`;
  const columns = cars.map(({ car, entry: { driver } }, i) => {
    const { colors } = makeOf(driver.team);
    return `<section>${teamBar(colors)}<h3>${plate(driver.number, colors)}${esc(driver.name)}</h3><p>Starts ${car === 0 ? 'from pole' : ordinal(car + 1)}</p>
      <div class="picture">${chartOf(plans[i]!)}</div>
      ${group(`energy-${i}`, 'Battery', ENERGY_PLANS, plans[i]!.energy, (plan) => strip(barsOf(plans[i]!, plan)))}${kind ? group(`stop-${i}`, kind === 'boost' ? 'Charging stop' : 'Car swap', stops, plans[i]!.stop) : ''}${series.attackMode ? group(`mode-${i}`, 'Attack Mode', modes, plans[i]!.attackMode) : ''}${group(`aggression-${i}`, 'Aggression', AGGRESSION, plans[i]!.aggression)}${group(`repairs-${i}`, 'Repairs', REPAIRS, plans[i]!.repairs)}</section>`;
  });
  box.innerHTML = `<div class="sheet"><header><span>${esc(title)}</span><h2>Set the race plan</h2><p>Flat out, ${kind === 'swap' ? 'the two batteries last' : kind ? 'the battery and the charge last' : 'the battery lasts'} ${lasts.toFixed(1)} of the ${laps} laps. The drivers save the rest by lifting before the corners. The chart shows on which laps.</p></header>
    <div class="scroll"><div class="cars">${columns.join('')}</div></div>
    <footer><button class="primary">Start the race</button></footer></div>`;
  plans.forEach((plan, i) => {
    const redraw = () => {
      box.querySelectorAll('.picture')[i]!.innerHTML = chartOf(plan);
      // The strips under the battery plans change with the stop.
      box.querySelectorAll<HTMLInputElement>(`[name="energy-${i}"]`).forEach((input) => (input.parentElement!.querySelector('.strip')!.outerHTML = strip(barsOf(plan, input.value as EnergyPlan))));
    };
    for (const input of box.querySelectorAll<HTMLInputElement>(`[name="energy-${i}"]`)) {
      input.onchange = () => {
        plan.energy = input.value as CarPlan['energy'];
        redraw();
      };
    }
    for (const input of box.querySelectorAll<HTMLInputElement>(`[name="stop-${i}"]`)) {
      input.onchange = () => {
        plan.stop = input.value as Timing;
        redraw();
      };
    }
    for (const input of box.querySelectorAll<HTMLInputElement>(`[name="mode-${i}"]`)) {
      input.onchange = () => {
        plan.attackMode = input.value as Timing;
        redraw();
      };
    }
    for (const input of box.querySelectorAll<HTMLInputElement>(`[name="aggression-${i}"]`)) input.onchange = () => (plan.aggression = input.value as CarPlan['aggression']);
    for (const input of box.querySelectorAll<HTMLInputElement>(`[name="repairs-${i}"]`)) input.onchange = () => (plan.repairs = input.value as CarPlan['repairs']);
  });
  const go = box.querySelector<HTMLElement>('footer button')!;
  go.focus();
  return new Promise((resolve) => {
    go.onclick = () => {
      box.remove();
      resolve(plans);
    };
  });
}

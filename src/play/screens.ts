/** The screens before the race: which team, and the plan for its two cars. */
import type { Entry } from 'race-manager-3d-engine';
import type { Chassis } from '../../assets/cars/cars.ts';
import { makeOf, MAKES } from '../../data/makes.ts';
import { LIVERIES } from '../../liveries/liveries.ts';
import { el, esc, plate, teamBar } from '../race/graphics/dom.ts';
import { planLaps, type EnergyMap, type EnergyPlan, type RainCall, type StreetConditions } from '../../shared/street.ts';
import { planBars, planChart, strip } from './chart.ts';
import { AGGRESSION, ENERGY_PLANS, newPlan, ordinal, REPAIRS, type CarPlan, type Choice } from './choices.ts';
import './play.css';

const SHAPES: Record<Chassis, string> = { arrow: 'Arrow chassis', bruiser: 'Bruiser chassis', delta: 'Delta chassis' };

const WEATHER: [RainCall, string][] = [['dry', 'Dry'], ['showers', 'Showers'], ['wet', 'Wet all race'], ['any', 'Leave it to chance']];
const YELLOWS = [['none', 'None'], ['yellows', 'Full course yellow'], ['safety', 'Full course yellow or safety car']] as const;

export interface Start {
  /** A team's id, or null to watch. */
  team: string | null;
  track: string;
  qualifying: boolean;
  conditions: StreetConditions;
}

/** The first screen. `onStart` loads the event. */
export function showStart(host: HTMLElement, entries: readonly Entry[], tracks: Record<string, { label: string }>, track: string, onStart: (start: Start) => void, conditions: StreetConditions = {}): void {
  const box = el(host, 'div', 'start');
  const teams = MAKES.map((make) => {
    const drivers = entries.filter((e) => e.driver.team === make.id).map(({ driver }) => {
      const colors = LIVERIES.find((l) => l.team === make.id && l.number === driver.number)?.colors ?? make.colors;
      return `<span>${plate(driver.number, colors)}${esc(driver.name)}</span>`;
    });
    return `<button data-team="${esc(make.id)}">${teamBar(make.colors)}<strong>${esc(make.name)}</strong><small>${SHAPES[make.chassis]}</small>${drivers.join('')}</button>`;
  });
  box.innerHTML = `<div class="sheet"><header><span>VoltX</span><h2>Pick your team</h2><p>You run both cars: set the plan, then make the calls while they race.</p></header>
    <div class="options"><label>Track <select id="start-track"></select></label><label><input type="checkbox" id="start-qualifying" checked> Show qualifying first</label></div>
    <div class="options"><label>Weather <select id="start-rain"></select></label><label>Yellows <select id="start-yellows"></select></label><label><input type="checkbox" id="start-wear"> Tire wear</label></div>
    <div class="scroll"><div class="teams">${teams.join('')}</div></div>
    <footer><button class="watch">Just watch the race</button></footer></div>`;
  const menu = box.querySelector<HTMLSelectElement>('#start-track')!;
  menu.append(...Object.entries(tracks).map(([id, { label }]) => new Option(label, id, id === track, id === track)));
  const qualifying = box.querySelector<HTMLInputElement>('#start-qualifying')!;
  const rain = box.querySelector<HTMLSelectElement>('#start-rain')!;
  rain.append(...WEATHER.map(([value, label]) => new Option(label, value, value === 'dry', value === (conditions.rain ?? 'dry'))));
  const yellows = box.querySelector<HTMLSelectElement>('#start-yellows')!;
  const asked = conditions.safetyCar ? 'safety' : conditions.yellows ? 'yellows' : 'none';
  yellows.append(...YELLOWS.map(([value, label]) => new Option(label, value, value === 'none', value === asked)));
  const wear = box.querySelector<HTMLInputElement>('#start-wear')!;
  wear.checked = conditions.wear ?? false;
  const start = (team: string | null) => onStart({ team, track: menu.value, qualifying: qualifying.checked, conditions: { rain: rain.value as RainCall, yellows: yellows.value !== 'none', safetyCar: yellows.value === 'safety', wear: wear.checked } });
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
 * @returns the plans, in the order of `cars`, once the player starts the race
 */
export function askPlan(host: HTMLElement, title: string, laps: number, map: EnergyMap, cars: readonly PlannedCar[]): Promise<CarPlan[]> {
  const plans = cars.map(newPlan);
  const box = el(host, 'div', 'plan');
  const lasts = laps / map.flat;
  const barsOf = (plan: EnergyPlan) => planBars(planLaps(map, plan, laps));
  const chartOf = (plan: EnergyPlan) => planChart(barsOf(plan), map.lap / map.battery);
  /** `under`: what stands under a choice's words. */
  const group = <T extends string>(name: string, legend: string, choices: Choice<T>[], chosen: T, under: (value: T) => string = () => '') =>
    `<fieldset><legend>${legend}</legend>${choices.map(({ value, label, hint }) => `<label><input type="radio" name="${name}" value="${value}"${value === chosen ? ' checked' : ''}><span><b>${label}</b><small>${hint}</small>${under(value)}</span></label>`).join('')}</fieldset>`;
  const columns = cars.map(({ car, entry: { driver } }, i) => {
    const { colors } = makeOf(driver.team);
    return `<section>${teamBar(colors)}<h3>${plate(driver.number, colors)}${esc(driver.name)}</h3><p>Starts ${car === 0 ? 'from pole' : ordinal(car + 1)}</p>
      <div class="picture">${chartOf(plans[i]!.energy)}</div>
      ${group(`energy-${i}`, 'Battery', ENERGY_PLANS, plans[i]!.energy, (plan) => strip(barsOf(plan)))}${group(`aggression-${i}`, 'Aggression', AGGRESSION, plans[i]!.aggression)}${group(`repairs-${i}`, 'Repairs', REPAIRS, plans[i]!.repairs)}</section>`;
  });
  box.innerHTML = `<div class="sheet"><header><span>${esc(title)}</span><h2>Set the race plan</h2><p>Flat out, the battery lasts ${lasts.toFixed(1)} of the ${laps} laps. The drivers save the rest by lifting before the corners. The chart shows on which laps.</p></header>
    <div class="scroll"><div class="cars">${columns.join('')}</div></div>
    <footer><button class="primary">Start the race</button></footer></div>`;
  plans.forEach((plan, i) => {
    for (const input of box.querySelectorAll<HTMLInputElement>(`[name="energy-${i}"]`)) {
      input.onchange = () => {
        plan.energy = input.value as CarPlan['energy'];
        box.querySelectorAll('.picture')[i]!.innerHTML = chartOf(plan.energy);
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

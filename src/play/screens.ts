/** The screens before the race: which team, and the plan for its two cars. */
import type { Entry } from 'race-manager-3d-engine';
import type { Chassis } from '../../assets/cars/cars.ts';
import { makeOf, MAKES } from '../../data/makes.ts';
import { LIVERIES } from '../../liveries/liveries.ts';
import { el, esc, plate, teamBar } from '../race/graphics/dom.ts';
import { batteries, chargeOf, planOf, secondsOf, stopWindow, type EnergyMap, type EnergyPlan, type RainCall, type SeriesSwitches, type StopPlan, type StreetConditions, type Timing } from '../../shared/street.ts';
import { planBars, planChart, strip, type Mark } from './chart.ts';
import { AGGRESSION, chargeChoices, ENERGY_PLANS, firstStops, modeLaps, newPlan, ordinal, REPAIRS, SERIES, timingChoices, type CarPlan, type Choice } from './choices.ts';
import './play.css';

const SHAPES: Record<Chassis, string> = { arrow: 'Arrow chassis', bruiser: 'Bruiser chassis', delta: 'Delta chassis' };

const WEATHER: [RainCall, string][] = [['dry', 'Dry'], ['showers', 'Showers'], ['wet', 'Wet all race'], ['any', 'Leave it to chance']];
const YELLOWS = [['none', 'None'], ['yellows', 'Full course yellow'], ['safety', 'Full course yellow or safety car']] as const;

export interface Start {
  /** A team's id, or null to watch. */
  team: string | null;
  track: string;
  qualifying: boolean;
  series: SeriesSwitches;
  conditions: StreetConditions;
}

export interface StartLook {
  /** What is switched on to begin with. */
  series?: SeriesSwitches | undefined;
  conditions?: StreetConditions | undefined;
  /** The way to the season, above everything else. */
  season?: { label: string; hint: string; open: () => void };
  /** Pick a team and the rules for a new season instead: no track to choose, and no qualifying. `replaces`: what it puts an end to. */
  newSeason?: { rounds: number; replaces: string };
}

/** The first screen. `onStart` loads the event. */
export function showStart(host: HTMLElement, entries: readonly Entry[], tracks: Record<string, { label: string }>, track: string, onStart: (start: Start) => void, { series = {}, conditions = {}, season, newSeason }: StartLook = {}): void {
  const box = el(host, 'div', 'start');
  const teams = MAKES.map((make) => {
    const drivers = entries.filter((e) => e.driver.team === make.id).map(({ driver }) => {
      const colors = LIVERIES.find((l) => l.team === make.id && l.number === driver.number)?.colors ?? make.colors;
      return `<span>${plate(driver.number, colors)}${esc(driver.name)}</span>`;
    });
    return `<button data-team="${esc(make.id)}">${teamBar(make.colors)}<strong>${esc(make.name)}</strong><small>${SHAPES[make.chassis]}</small>${drivers.join('')}</button>`;
  });
  box.innerHTML = `<div class="sheet"><header>${newSeason ? '' : '<a class="garage" href="garage.html">Garage</a>'}<span>VoltX</span><h2>${newSeason ? 'A new season' : 'Watch a race or run a team'}</h2><p>${newSeason ? `${newSeason.rounds} rounds. These rules count for all of them. ${esc(newSeason.replaces)}` : season ? 'Race a whole season, or a single race with the settings below.' : 'These settings count for both.'}</p></header>
    ${season ? `<button class="season"><strong>${esc(season.label)}</strong><small>${esc(season.hint)}</small></button>` : ''}
    <div class="options"${newSeason ? ' hidden' : ''}><label>Track <select id="start-track"></select></label><label><input type="checkbox" id="start-qualifying" checked> Show qualifying first</label></div>
    <div class="options"><label title="${SERIES.attackMode.hint}"><input type="checkbox" id="start-mode"${series.attackMode ? ' checked' : ''}> Attack Mode</label>
      <label>Pit stop <select id="start-stop"><option value="">Only for repairs</option>${(['pitBoost', 'carSwap'] as const).map((kind) => `<option value="${kind}"${series[kind] ? ' selected' : ''}>${SERIES[kind].label}</option>`).join('')}</select></label>
      <p class="rules"></p></div>
    <div class="options"><label>Weather <select id="start-rain"></select></label><label>Yellows <select id="start-yellows"></select></label><label><input type="checkbox" id="start-wear"> Tire wear</label></div>
    <div class="scroll"><button class="watch"><strong>${newSeason ? 'Follow it as a spectator' : 'Watch as a spectator'}</strong><small>No team, no plan and no calls. The AI runs all ${entries.length} cars, and the picture follows the best of the action.</small></button>
      <h3>Or run a team</h3><p>You run both cars: set the plan, then make the calls while they race.</p><div class="teams">${teams.join('')}</div></div></div>`;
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
  const rain = box.querySelector<HTMLSelectElement>('#start-rain')!;
  rain.append(...WEATHER.map(([value, label]) => new Option(label, value, value === 'dry', value === (conditions.rain ?? 'dry'))));
  const yellows = box.querySelector<HTMLSelectElement>('#start-yellows')!;
  const asked = conditions.safetyCar ? 'safety' : conditions.yellows ? 'yellows' : 'none';
  yellows.append(...YELLOWS.map(([value, label]) => new Option(label, value, value === 'none', value === asked)));
  const wear = box.querySelector<HTMLInputElement>('#start-wear')!;
  wear.checked = conditions.wear ?? false;
  const start = (team: string | null) => onStart({ team, track: menu.value, qualifying: qualifying.checked, series: chosen(), conditions: { rain: rain.value as RainCall, yellows: yellows.value !== 'none', safetyCar: yellows.value === 'safety', wear: wear.checked } });
  for (const button of box.querySelectorAll<HTMLElement>('[data-team]')) button.onclick = () => start(button.dataset.team!);
  box.querySelector<HTMLElement>('.watch')!.onclick = () => start(null);
  if (season) box.querySelector<HTMLElement>('.season')!.onclick = season.open;
}

export interface PlannedCar {
  /** Place on the grid, 0 is pole. */
  car: number;
  entry: Entry;
}

/**
 * The plan for both cars, before the race.
 * @param map what this track takes from the battery
 * @param series the rules that are on. `out`: how far round the lap the pit lane begins, as a share of it. `zone`: the same for where a driver goes for Attack Mode
 * @returns the plans, in the order of `cars`, once the player starts the race
 */
export function askPlan(host: HTMLElement, title: string, laps: number, map: EnergyMap, cars: readonly PlannedCar[], series: SeriesSwitches = {}, out = 1, zone = 1): Promise<CarPlan[]> {
  const box = el(host, 'div', 'plan');
  const kind = series.pitBoost ? 'boost' : series.carSwap ? 'swap' : null;
  const window = kind && stopWindow(laps, kind);
  const first = window && firstStops(window, kind === 'boost');
  const plans = cars.map((_, i) => newPlan(first && first[Math.min(i, 1)]!));
  const stopOf = ({ stop, charge }: CarPlan): StopPlan | null => (kind && stop !== null ? { kind, at: stop, made: null, out, gain: kind === 'boost' ? chargeOf(charge, stop, laps).gain : 0 } : null);
  const barsOf = (plan: CarPlan, energy: EnergyPlan = plan.energy) => planBars(planOf(map, energy, laps, stopOf(plan)).uses, batteries(stopOf(plan)));
  const marksOf = (plan: CarPlan): Mark[] => [
    ...(plan.stop !== null ? [{ lap: plan.stop, kind: 'stop' as const, word: kind === 'boost' ? `${secondsOf(plan.charge)} s` : 'Swap', title: `${kind === 'boost' ? 'Charges' : 'Changes cars'} at the end of lap ${plan.stop}` }] : []),
    ...(series.attackMode ? modeLaps(plan.attackMode, laps, zone, plan.stop).map((lap) => ({ lap, kind: 'mode' as const, word: 'AM', title: `Attack Mode on about lap ${lap}` })) : []),
  ];
  const chartOf = (plan: CarPlan) => planChart(barsOf(plan), map.lap / map.battery, marksOf(plan), planOf(map, plan.energy, laps, stopOf(plan)).left);
  const lasts = Math.min(laps, (batteries(stopOf(plans[0]!)) * map.battery) / map.lap);
  const modes = timingChoices(Object.fromEntries((['early', 'middle', 'late'] as const).map((timing) => [timing, `About laps ${modeLaps(timing, laps, zone).join(' and ')}${kind ? ', but not on the lap of the stop' : ''}.`])) as Record<Timing, string>);
  /** What picking this lap means for the car. */
  const stopWords = (plan: CarPlan): string => {
    if (kind === 'swap') return `Only on laps ${window!.from} to ${window!.to}: a battery reaches no further. Both batteries start full: ${(100 / plan.stop!).toFixed(1)}% for each lap before the stop, ${(100 / (laps - plan.stop!)).toFixed(1)}% after it.${laps - plan.stop! > plan.stop! ? ' The second one has to last longer, so it needs more saving.' : ''}`;
    return plans.some((other) => other !== plan && other.stop === plan.stop) ? 'The same lap as the teammate. They share a box, so one of them comes in a lap later.' : 'Early, the road is clear after it. Late, the battery is emptier and takes more.';
  };
  const chargesOf = (plan: CarPlan) => chargeChoices(plan.stop!, laps, batteries(stopOf(plan)) / laps);
  const stopPicker = (plan: CarPlan, i: number): string =>
    window === null
      ? ''
      : `<fieldset class="stop-lap"><legend>${kind === 'boost' ? 'Charging stop' : 'Car swap'}</legend><label><span><b>End of lap <output>${plan.stop}</output></b><input type="range" name="stop-${i}" min="${window.from}" max="${window.to}" value="${plan.stop}" aria-label="Lap of the stop"><small>${stopWords(plan)}</small></span></label></fieldset>${kind === 'boost' ? group(`charge-${i}`, 'How long to charge', chargesOf(plan), plan.charge) : ''}`;
  /** `under`: what stands under a choice's words. */
  const group = <T extends string>(name: string, legend: string, choices: Choice<T>[], chosen: T, under: (value: T) => string = () => '') =>
    `<fieldset><legend>${legend}</legend>${choices.map(({ value, label, hint }) => `<label><input type="radio" name="${name}" value="${value}"${value === chosen ? ' checked' : ''}><span><b>${label}</b><small>${hint}</small>${under(value)}</span></label>`).join('')}</fieldset>`;
  const columns = cars.map(({ car, entry: { driver } }, i) => {
    const { colors } = makeOf(driver.team);
    return `<section>${teamBar(colors)}<h3>${plate(driver.number, colors)}${esc(driver.name)}</h3><p>Starts ${car === 0 ? 'from pole' : ordinal(car + 1)}</p>
      <div class="picture">${chartOf(plans[i]!)}</div>
      ${group(`energy-${i}`, 'Battery', ENERGY_PLANS, plans[i]!.energy, (plan) => strip(barsOf(plans[i]!, plan)))}${stopPicker(plans[i]!, i)}${series.attackMode ? group(`mode-${i}`, 'Attack Mode', modes, plans[i]!.attackMode) : ''}${group(`aggression-${i}`, 'Aggression', AGGRESSION, plans[i]!.aggression)}${group(`repairs-${i}`, 'Repairs', REPAIRS, plans[i]!.repairs)}</section>`;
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
    const lap = box.querySelector<HTMLInputElement>(`[name="stop-${i}"]`);
    if (lap)
      lap.oninput = () => {
        plan.stop = Number(lap.value);
        redraw();
        // The other car's words too: they may now share a lap.
        box.querySelectorAll('.stop-lap').forEach((field, k) => {
          field.querySelector('output')!.textContent = String(plans[k]!.stop);
          field.querySelector('small')!.textContent = stopWords(plans[k]!);
        });
        if (kind === 'boost') chargesOf(plan).forEach(({ hint }, k) => (box.querySelectorAll<HTMLInputElement>(`[name="charge-${i}"]`)[k]!.parentElement!.querySelector('small')!.textContent = hint));
      };
    for (const input of box.querySelectorAll<HTMLInputElement>(`[name="charge-${i}"]`)) {
      input.onchange = () => {
        plan.charge = input.value as CarPlan['charge'];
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

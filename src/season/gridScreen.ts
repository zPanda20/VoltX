/** Before a season's first round: which makers race, and the body of the player's cars. */
import { CHASSIS, type Chassis } from '../../assets/cars/cars.ts';
import { numbersOf } from '../../data/drivers.ts';
import { makeOf } from '../../data/makes.ts';
import { liveryOf } from '../../liveries/liveries.ts';
import { CHASSIS_WORDS } from '../garage/stands.ts';
import { el, esc, plate, teamBar } from '../race/graphics/dom.ts';
import { pickChassis, takePlace, waiting } from './grid.ts';
import { chassisOf, driverIn, seatsOf, type Season } from './season.ts';
import './season.css';

export interface GridButtons {
  save(changed: Season): void;
  back(): void;
}

export function showGrid(host: HTMLElement, season: Season, on: GridButtons): void {
  const box = el(host, 'div', 'season');
  box.className = 'grid';
  let now = season;
  /** The place that is up for a new maker, or null. */
  let open: number | null = null;
  const name = (id: string) => esc(makeOf(id).name);
  const plates = (id: string) => numbersOf(id).map((n) => plate(n, makeOf(id).colors)).join('');

  const bodies = (): string => {
    const team = now.team;
    if (team === null) return '';
    const [own, picked] = [makeOf(team).chassis, chassisOf(now, team)];
    const painted = picked !== own && numbersOf(team).some((n) => liveryOf(team, n));
    return `<section><h3>Your chassis</h3><p>All three are equally fast, so this is about looks.${painted ? ` ${name(team)}'s painted cars are drawn for the ${own}, so on this body they wear their two colors.` : ''}</p>
      <div class="bodies">${CHASSIS.map((c) => `<button data-chassis="${c}" aria-pressed="${c === picked}"><strong>${CHASSIS_WORDS[c].name}</strong><small>${CHASSIS_WORDS[c].look}${c === own ? ` ${name(team)}'s own.` : ''}</small></button>`).join('')}</div></section>`;
  };
  const place = (id: string, i: number): string => {
    const drivers = seatsOf(now).filter((seat) => seat.team === id).map(({ driver }) => esc(driverIn(now, driver).name)).join(', ');
    const was = season.teams[i]!;
    const row = `<li${id === now.team ? ' class="mine"' : ''}><button data-place="${i}" aria-expanded="${i === open}">${teamBar(makeOf(id).colors)}<strong>${name(id)}</strong>${id === was ? '' : `<span class="chip yes">Replaces ${name(was)}</span>`}<span class="plates">${plates(id)}</span><small>${id === now.team ? 'Your team. ' : ''}${drivers}</small></button></li>`;
    if (i !== open) return row;
    const choices = waiting(now).map((make) => `<button data-make="${make.id}">${teamBar(make.colors)}<strong>${name(make.id)}</strong><span class="plates">${plates(make.id)}</span></button>`).join('');
    return `${row}<li class="makers" role="group" aria-label="Who takes ${name(id)}'s place"><p>Who takes ${name(id)}'s place?${id === now.team ? ' You go on with the new maker.' : ''}</p>${choices}</li>`;
  };

  const render = (focus: string) => {
    const scrolled = box.querySelector('.scroll')?.scrollTop ?? 0;
    const same = JSON.stringify([now.teams, now.chassis]) === JSON.stringify([season.teams, season.chassis]);
    box.innerHTML = `<div class="sheet"><header><span>Before season ${season.number}</span><h2>Makers${season.team === null ? '' : ' and chassis'}</h2><p>This holds for the whole season. You can change it again before the next one.</p></header>
      <div class="scroll">${bodies()}<section><h3>On the grid</h3><p>Pick a team to give its place to a maker from the garage. The drivers stay, with their contracts. The maker that leaves can come back another time.</p><ul class="places">${now.teams.map(place).join('')}</ul></section></div>
      <footer><button data-do="back">${same ? 'Back' : 'Cancel'}</button><i></i><button class="primary" data-do="save"${same ? ' disabled' : ''}>Save</button></footer></div>`;
    box.querySelector('.scroll')!.scrollTop = scrolled;
    box.querySelector<HTMLElement>('[data-do="back"]')!.onclick = on.back;
    box.querySelector<HTMLElement>('[data-do="save"]')!.onclick = () => on.save(now);
    for (const button of box.querySelectorAll<HTMLElement>('.scroll button')) {
      button.onclick = () => {
        const { chassis, place: at, make } = button.dataset as { chassis?: Chassis; place?: string; make?: string };
        if (chassis) {
          now = pickChassis(now, chassis);
          return render(`[data-chassis="${chassis}"]`);
        }
        const i = at === undefined ? open! : Number(at);
        if (make) now = takePlace(now, now.teams[i]!, make);
        open = make || open === i ? null : i;
        render(`[data-place="${i}"]`);
      };
    }
    // The keyboard stays where it was.
    box.querySelector<HTMLElement>(focus)!.focus({ preventScroll: true });
    if (open !== null) box.querySelector('.makers')!.scrollIntoView({ block: 'nearest' });
  };
  render('[data-do="back"]');
}

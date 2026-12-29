/** The results screen after the flag. */
import type { CarResult, Entry } from 'race-manager-3d-engine';
import { makeOf } from '../../../data/makes.ts';
import type { QualifyingLap, Session } from '../../../shared/street.ts';
import { resultRows, timedResultRows } from '../rows.ts';
import { esc, plate, teamBar } from './dom.ts';

export interface ResultButtons {
  /** Text and what it does. The first is the main one. */
  [label: string]: () => void;
}

const HURT = ['', 'Bent', 'Broken'];

/** `points`: what each car scores, in a season. */
export function showResults(box: HTMLElement, title: string, subtitle: string, entries: readonly Entry[], results: readonly CarResult[], buttons: ResultButtons, points?: readonly number[]): void {
  const rows = resultRows(results)
    .map((row) => {
      const { driver } = entries[row.car]!;
      const make = makeOf(driver.team);
      const moved = row.moved === 0 ? '' : `${row.moved > 0 ? '▲' : '▼'}${Math.abs(row.moved)}`;
      return `<tr class="${row.position === 1 ? 'win' : ''}${row.out ? ' out' : ''}">
        <td class="pos">${row.out ? '' : row.position}</td>
        <td class="driver">${teamBar(make.colors)}${plate(driver.number, make.colors)}<strong>${esc(driver.name)}</strong></td>
        <td class="team">${esc(make.name)}</td>
        <td class="time">${esc(row.time)}${row.penalty ? `<small>incl. ${row.penalty} s penalty</small>` : ''}</td>
        <td class="grid">${row.grid}<span class="moved${row.moved < 0 ? ' lost' : ''}">${moved}</span></td>
        <td class="best${row.fastest ? ' fastest' : ''}">${esc(row.best)}</td>
        <td class="energy">${row.out ? '' : `${row.energy}%`}</td>
        <td class="stops">${row.stops || ''}</td>
        <td class="hurt h${row.hurt}">${HURT[row.hurt]}</td>
        ${points ? `<td class="points">${points[row.car] || ''}</td>` : ''}
      </tr>`;
    })
    .join('');
  sheet(box, title, subtitle, `<th></th><th>Driver</th><th class="team">Team</th><th class="time">Time</th><th>Grid</th><th class="best">Best lap</th><th class="energy">Battery</th><th class="stops">Stops</th><th class="hurt">Damage</th>${points ? '<th class="points">Points</th>' : ''}`, rows, buttons);
}

/**
 * The laps of a group or of the shootout.
 * @param through the event's entries that would be in the shootout as things stand
 * @param settled true when no group is left to run: those cars are in the shootout
 */
export function showTimedResults(box: HTMLElement, title: string, subtitle: string, session: Session, laps: readonly QualifyingLap[], through: ReadonlySet<number>, settled: boolean, buttons: ResultButtons): void {
  const shootout = session.kind === 'shootout';
  const rows = timedResultRows(session, laps, through)
    .map((row) => {
      const { driver } = session.setup.entries[row.car]!;
      const make = makeOf(driver.team);
      return `<tr class="${row.position === 1 ? 'win' : ''}${row.lap === 'No time' ? ' out' : ''}">
        <td class="pos">${row.position}</td>
        <td class="driver">${teamBar(make.colors)}${plate(driver.number, make.colors)}<strong>${esc(driver.name)}</strong></td>
        <td class="team">${esc(make.name)}</td>
        <td class="time">${esc(row.lap)}</td>
        <td class="time">${esc(row.gap)}</td>
        ${shootout ? `<td class="best">${esc(row.before)}</td>` : `<td class="through">${row.through ? (settled ? 'In the shootout' : 'Fast enough for the shootout so far') : ''}</td>`}
      </tr>`;
    })
    .join('');
  sheet(box, title, subtitle, `<th></th><th>Driver</th><th class="team">Team</th><th class="time">Lap</th><th class="time">Gap</th>${shootout ? '<th class="best">In its group</th>' : '<th></th>'}`, rows, buttons);
}

function sheet(box: HTMLElement, title: string, subtitle: string, head: string, rows: string, buttons: ResultButtons): void {
  box.innerHTML = `<div class="sheet"><header><span>${esc(subtitle)}</span><h2>${esc(title)}</h2></header>
    <div class="scroll"><table><thead><tr>${head}</tr></thead><tbody>${rows}</tbody></table></div>
    <footer></footer></div>`;
  const footer = box.querySelector('footer')!;
  Object.entries(buttons).forEach(([label, action], i) => {
    const button = footer.appendChild(document.createElement('button'));
    button.textContent = label;
    if (i === 0) button.className = 'primary';
    button.onclick = action;
  });
  box.hidden = false;
  footer.querySelector('button')?.focus();
}

/** The season's own screen: the calendar, both championships, and the way to the next round. */
import { driverOf, SEATS } from '../../data/drivers.ts';
import { makeOf } from '../../data/makes.ts';
import { SERIES } from '../play/choices.ts';
import { el, esc, plate, setClass, teamBar } from '../race/graphics/dom.ts';
import { decided, driverTable, isOver, nextRound, pointsOf, ROUNDS, roundName, teamOf, teamTable, type Season, type Standing } from './season.ts';
import './season.css';

/** How to run the next round: all of it, without watching qualifying, or only its result. */
export type RoundFrom = '' | 'race' | 'result';

export interface SeasonButtons {
  race(from: RoundFrom): void;
  /** The season after this one. */
  next(): void;
  /** Begin again, with another team or other rules. */
  restart(): void;
  /** Single races. */
  leave(): void;
}

/** The rules of the season in a line. */
export function rulesWords({ series, conditions }: Pick<Season, 'series' | 'conditions'>): string {
  const rain = { dry: '', showers: 'showers', wet: 'wet races', any: 'changing weather' }[conditions.rain ?? 'dry'];
  const words = [...(['attackMode', 'pitBoost', 'carSwap'] as const).filter((name) => series[name]).map((name) => SERIES[name].label), conditions.safetyCar ? 'yellows and safety car' : conditions.yellows ? 'yellows' : '', rain, conditions.wear ? 'tire wear' : ''].filter(Boolean);
  const all = words.length ? words.join(', ') : 'no extra rules';
  return `${all[0]!.toUpperCase()}${all.slice(1)}.`;
}

const driverCell = (id: string): string => {
  const { colors } = makeOf(teamOf(id));
  return `<td class="driver">${teamBar(colors)}${plate(SEATS.find((seat) => seat.driver === id)!.number, colors)}<strong>${esc(driverOf(id).name)}</strong></td>`;
};
const teamCell = (id: string): string => `<td class="driver">${teamBar(makeOf(id).colors)}<strong>${esc(makeOf(id).name)}</strong></td>`;

export function showSeason(host: HTMLElement, season: Season, on: SeasonButtons): void {
  const over = isOver(season);
  const next = nextRound(season);
  const [drivers, teams] = [driverTable(season), teamTable(season)];
  const box = el(host, 'div', 'season');

  const lines = (table: readonly Standing[], cell: (id: string) => string, mine: (id: string) => boolean) =>
    table.map((line, i) => `<tr${mine(line.id) ? ' class="mine"' : ''}><td class="pos">${i + 1}</td>${cell(line.id)}<td class="wins">${line.places[0] || ''}</td><td class="points">${line.points}</td></tr>`).join('');
  const head = '<thead><tr><th></th><th></th><th class="wins">Wins</th><th class="points">Points</th></tr></thead>';
  const isMine = (driver: string) => teamOf(driver) === season.team;

  const calendar = ROUNDS.map((round, i) => {
    const result = season.rounds[i];
    const winner = result && result.classified[0];
    const what = winner ? `${teamBar(makeOf(teamOf(winner)).colors)}${esc(driverOf(winner).name)}` : result ? 'No finishers' : i === season.rounds.length ? 'Next' : '';
    return `<li${round === next ? ' class="next"' : ''}><button data-round="${i}"${result ? ` title="The result of ${esc(roundName(round))}"` : ' disabled'}><b>${i + 1}</b><span>${esc(roundName(round))}</span><small>${what}</small></button></li>`;
  }).join('');

  const standings = `<section><h3>Drivers</h3><table>${head}<tbody>${lines(drivers, driverCell, isMine)}</tbody></table></section>
    <section><h3>Teams</h3><table>${head}<tbody>${lines(teams, teamCell, (id) => id === season.team)}</tbody></table></section>`;

  const resultOfRound = (i: number): string => {
    const { classified, out, pole, fastest } = season.rounds[i]!;
    const points = pointsOf(season.rounds[i]!);
    const extra = (id: string) => [id === pole ? 'Pole' : '', id === fastest ? 'Fastest lap' : ''].filter(Boolean).join(', ');
    const rows = [...classified, ...out].map((id, k) => `<tr class="${isMine(id) ? 'mine' : ''}${k >= classified.length ? ' out' : ''}"><td class="pos">${k < classified.length ? k + 1 : ''}</td>${driverCell(id)}<td class="team">${esc(makeOf(teamOf(id)).name)}</td><td class="extra">${extra(id)}</td><td class="points">${points.get(id) ?? (k < classified.length ? '' : 'Out')}</td></tr>`);
    return `<section class="round"><h3>${esc(roundName(ROUNDS[i]!))}<button class="back">Back to the standings</button></h3><table><thead><tr><th></th><th></th><th class="team">Team</th><th></th><th class="points">Points</th></tr></thead><tbody>${rows.join('')}</tbody></table></section>`;
  };

  const champion = driverOf(drivers[0]!.id).name;
  const won = season.rounds.length === 0 ? '' : over ? '' : [decided(season, drivers, 1) ? `${champion} is already champion.` : '', decided(season, teams, 2) ? `${makeOf(teams[0]!.id).name} have already won the teams' championship.` : ''].filter(Boolean).join(' ');
  const before = season.champions.at(-1);
  const place = (table: readonly Standing[], id: string) => table.findIndex((line) => line.id === id) + 1;
  const facts = [
    season.team === null ? 'You are watching.' : `You run ${makeOf(season.team).name}${season.rounds.length ? `, P${place(teams, season.team)} of the ${teams.length} teams` : ''}.`,
    over ? `${makeOf(teams[0]!.id).name} win the teams' championship.` : won,
    before ? `Last season's champion: ${driverOf(before.driver).name}.` : '',
    rulesWords(season),
  ].filter(Boolean).join(' ');

  box.innerHTML = `<div class="sheet"><header><span>Season ${season.number}, ${over ? 'final standings' : `round ${season.rounds.length + 1} of ${ROUNDS.length}`}</span><h2>${over ? `${esc(champion)} is champion` : `Next: ${esc(roundName(next!))}`}</h2><p>${esc(facts)}</p></header>
    <div class="scroll"><section class="calendar"><h3>Calendar</h3><ol>${calendar}</ol></section><div class="tables">${standings}</div></div>
    <footer><button data-do="leave">Single races</button><button data-do="restart">New season</button><a href="garage.html?from=season">Garage</a><i></i>${
      over
        ? `<button class="primary" data-do="next">Start season ${season.number + 1}</button>`
        : '<button data-do="result" title="The round is run without a picture. Your drivers make their own plans">Only the result</button><button data-do="race" title="Qualifying is run without a picture">Straight to the race</button><button class="primary" data-do="all">Start with qualifying</button>'
    }</footer></div>`;

  const tables = box.querySelector<HTMLElement>('.tables')!;
  const rounds = box.querySelectorAll<HTMLElement>('[data-round]');
  const open = (round: number | null) => {
    tables.innerHTML = round === null ? standings : resultOfRound(round);
    rounds.forEach((button, i) => setClass(button, 'open', i === round));
    // On a phone they stand above the calendar.
    if (round !== null) box.querySelector('.scroll')!.scrollTop = 0;
    const back = tables.querySelector<HTMLElement>('.back');
    if (back) back.onclick = () => open(null);
  };
  rounds.forEach((button, i) => (button.onclick = () => open(button.classList.contains('open') ? null : i)));
  const press: Record<string, () => void> = { all: () => on.race(''), race: () => on.race('race'), result: () => on.race('result'), next: on.next, restart: on.restart, leave: on.leave };
  for (const button of box.querySelectorAll<HTMLElement>('footer button')) button.onclick = press[button.dataset.do!]!;
  box.querySelector<HTMLElement>('.primary')!.focus();
}

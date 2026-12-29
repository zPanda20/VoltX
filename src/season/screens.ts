/** The season's own screen: the calendar, both championships, and the way to the next round. */
import { makeOf } from '../../data/makes.ts';
import { CHASSIS_WORDS } from '../garage/stands.ts';
import { SERIES } from '../play/choices.ts';
import { el, esc, plate, setClass, teamBar } from '../race/graphics/dom.ts';
import { canChange } from './grid.ts';
import { decided, driverIn, driverTable, isOver, nextRound, pointsOf, ROUNDS, roundName, seatOf, teamOf, teamTable, type Season, type Standing, type Transfer } from './season.ts';
import './season.css';

/** How to run the next round: all of it, without watching qualifying, or only its result. */
export type RoundFrom = '' | 'race' | 'result';

export interface SeasonButtons {
  race(from: RoundFrom): void;
  /** The season is over: on to the winter, or straight to the next season when there is no team to decide for. */
  next(): void;
  /** Change the makers on the grid, and the player's chassis: before the first round only. */
  grid(): void;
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

const teamCell = (id: string): string => `<td class="driver">${teamBar(makeOf(id).colors)}<strong>${esc(makeOf(id).name)}</strong></td>`;

const teamIn = (id: string | null): string => (id === null ? '<td class="team">No seat</td>' : `<td>${teamBar(makeOf(id).colors)} ${esc(makeOf(id).name)}</td>`);
/** Who changed team in a winter. The player's team first, then those who race on. */
export function transferTable(moves: readonly Transfer[], team: string | null): string {
  const mine = ({ from, to }: Transfer) => team !== null && (from === team || to === team);
  const order = [...moves].sort((a, b) => Number(mine(b)) - Number(mine(a)) || Number(b.to !== null) - Number(a.to !== null) || (a.name < b.name ? -1 : 1));
  const rows = order.map((m) => `<tr${mine(m) ? ' class="mine"' : ''}><td><strong>${esc(m.name)}</strong></td>${m.how === 'new' ? '<td class="team">Newcomer</td>' : teamIn(m.from)}${m.how === 'retired' ? '<td class="team">Retires</td>' : teamIn(m.to)}</tr>`);
  return `<table class="moves"><thead><tr><th>Driver</th><th>From</th><th>To</th></tr></thead><tbody>${rows.join('')}</tbody></table>`;
}

const seasonsLeft = (n: number): string => (n === 0 ? 'until the end of this season' : n === 1 ? 'until the end of next season' : `for ${n} more seasons`);

export function showSeason(host: HTMLElement, season: Season, on: SeasonButtons): void {
  const over = isOver(season);
  const next = nextRound(season);
  const [drivers, teams] = [driverTable(season), teamTable(season)];
  const box = el(host, 'div', 'season');
  const nameOf = (id: string): string => driverIn(season, id).name;
  const driverCell = (id: string): string => {
    const { team, number } = seatOf(season, id);
    const { colors } = makeOf(team);
    return `<td class="driver">${teamBar(colors)}${plate(number, colors)}<strong>${esc(nameOf(id))}</strong></td>`;
  };

  const lines = (table: readonly Standing[], cell: (id: string) => string, mine: (id: string) => boolean) =>
    table.map((line, i) => `<tr${mine(line.id) ? ' class="mine"' : ''}><td class="pos">${i + 1}</td>${cell(line.id)}<td class="wins">${line.places[0] || ''}</td><td class="points">${line.points}</td></tr>`).join('');
  const head = '<thead><tr><th></th><th></th><th class="wins">Wins</th><th class="points">Points</th></tr></thead>';
  const isMine = (driver: string) => teamOf(season, driver) === season.team;

  const calendar = ROUNDS.map((round, i) => {
    const result = season.rounds[i];
    const winner = result && result.classified[0];
    const what = winner ? `${teamBar(makeOf(teamOf(season, winner)).colors)}${esc(nameOf(winner))}` : result ? 'No finishers' : i === season.rounds.length ? 'Next' : '';
    return `<li${round === next ? ' class="next"' : ''}><button data-round="${i}"${result ? ` title="The result of ${esc(roundName(round))}"` : ' disabled'}><b>${i + 1}</b><span>${esc(roundName(round))}</span><small>${what}</small></button></li>`;
  }).join('');

  const standings = `<section><h3>Drivers</h3><table>${head}<tbody>${lines(drivers, driverCell, isMine)}</tbody></table></section>
    <section><h3>Teams</h3><table>${head}<tbody>${lines(teams, teamCell, (id) => id === season.team)}</tbody></table></section>`;

  const resultOfRound = (i: number): string => {
    const { classified, out, pole, fastest } = season.rounds[i]!;
    const points = pointsOf(season.rounds[i]!);
    const extra = (id: string) => [id === pole ? 'Pole' : '', id === fastest ? 'Fastest lap' : ''].filter(Boolean).join(', ');
    const rows = [...classified, ...out].map((id, k) => `<tr class="${isMine(id) ? 'mine' : ''}${k >= classified.length ? ' out' : ''}"><td class="pos">${k < classified.length ? k + 1 : ''}</td>${driverCell(id)}<td class="team">${esc(makeOf(teamOf(season, id)).name)}</td><td class="extra">${extra(id)}</td><td class="points">${points.get(id) ?? (k < classified.length ? '' : 'Out')}</td></tr>`);
    return `<section class="round"><h3>${esc(roundName(ROUNDS[i]!))}<button class="back">Back to the standings</button></h3><table><thead><tr><th></th><th></th><th class="team">Team</th><th></th><th class="points">Points</th></tr></thead><tbody>${rows.join('')}</tbody></table></section>`;
  };

  const transfers = `<section class="round"><h3>The winter before season ${season.number}<button class="back">Standings</button></h3>${transferTable(season.moves, season.team)}</section>`;

  const champion = nameOf(drivers[0]!.id);
  const won = season.rounds.length === 0 ? '' : over ? '' : [decided(season, drivers, 1) ? `${champion} is already champion.` : '', decided(season, teams, 2) ? `${makeOf(teams[0]!.id).name} have already won the teams' championship.` : ''].filter(Boolean).join(' ');
  const before = season.champions.at(-1);
  const place = (table: readonly Standing[], id: string) => table.findIndex((line) => line.id === id) + 1;
  const mine = season.seats.filter(isMine).map((id) => ({ name: nameOf(id), until: seasonsLeft(season.contracts[id]!.until - season.number) }));
  const same = new Set(mine.map(({ until }) => until)).size === 1;
  const contracts = over ? '' : same ? `Both your drivers are signed ${mine[0]!.until}.` : mine.map(({ name, until }) => `${name} is signed ${until}.`).join(' ');
  const facts = [
    season.team === null ? 'You are watching.' : `You run ${makeOf(season.team).name}${season.rounds.length ? `, P${place(teams, season.team)} of the ${teams.length} teams` : ''}${season.chassis ? `, on the ${CHASSIS_WORDS[season.chassis].name}` : ''}.`,
    contracts,
    over ? `${makeOf(teams[0]!.id).name} win the teams' championship.` : won,
    before ? `Last season's champion: ${before.name}.` : '',
    rulesWords(season),
  ].filter(Boolean).join(' ');

  box.innerHTML = `<div class="sheet"><header><span>Season ${season.number}, ${over ? 'final standings' : `round ${season.rounds.length + 1} of ${ROUNDS.length}`}</span><h2>${over ? `${esc(champion)} is champion` : `Next: ${esc(roundName(next!))}`}</h2><p>${esc(facts)}</p></header>
    <div class="scroll"><section class="calendar"><h3>Calendar${season.moves.length ? '<button data-moves>Transfers</button>' : ''}</h3><ol>${calendar}</ol></section><div class="tables">${standings}</div></div>
    <footer><button data-do="leave">Single races</button><button data-do="restart">New season</button><a href="garage.html?from=season">Garage</a>${canChange(season) ? `<button data-do="grid">${season.team === null ? 'Makers' : 'Makers and chassis'}</button>` : ''}<i></i>${
      over
        ? `<button class="primary" data-do="next">${season.team === null ? `Start season ${season.number + 1}` : season.winter ? 'Back to the off-season' : 'On to the off-season'}</button>`
        : '<button data-do="result" title="The round is run without a picture. Your drivers make their own plans">Only the result</button><button data-do="race" title="Qualifying is run without a picture">Straight to the race</button><button class="primary" data-do="all">Start with qualifying</button>'
    }</footer></div>`;

  const tables = box.querySelector<HTMLElement>('.tables')!;
  const rounds = box.querySelectorAll<HTMLElement>('[data-round]');
  const open = (round: number | 'moves' | null) => {
    tables.innerHTML = round === null ? standings : round === 'moves' ? transfers : resultOfRound(round);
    rounds.forEach((button, i) => setClass(button, 'open', i === round));
    // On a phone they stand above the calendar.
    if (round !== null) box.querySelector('.scroll')!.scrollTop = 0;
    const back = tables.querySelector<HTMLElement>('.back');
    if (back) back.onclick = () => open(null);
  };
  rounds.forEach((button, i) => (button.onclick = () => open(button.classList.contains('open') ? null : i)));
  const moves = box.querySelector<HTMLElement>('[data-moves]');
  if (moves) moves.onclick = () => open('moves');
  // Before the first round there are no points to look at yet.
  if (moves && season.rounds.length === 0) open('moves');
  const press: Record<string, () => void> = { all: () => on.race(''), race: () => on.race('race'), result: () => on.race('result'), next: on.next, grid: on.grid, restart: on.restart, leave: on.leave };
  for (const button of box.querySelectorAll<HTMLElement>('footer button')) button.onclick = press[button.dataset.do!]!;
  box.querySelector<HTMLElement>('.primary')!.focus();
}

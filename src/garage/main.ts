/**
 * The garage: every car of the game in 3D, those on the grid and those of the makes that wait in the garage.
 * garage.html#ashcombe is a team, #ashcombe/51 one car. ?from=season shows the season's grid, and goes back to it.
 */
import '../race/race.css';
import './garage.css';
import { RaceCar, type CarTemplate } from 'race-manager-3d-engine/render';
import type { Chassis } from '../../assets/cars/cars.ts';
import { liveryOf } from '../../liveries/liveries.ts';
import { outfit } from '../../liveries/outfit.ts';
import { loadChassis } from '../../shared/cars.ts';
import { el, esc, plate, setClass, setText, teamBar } from '../race/graphics/dom.ts';
import { load, type Season } from '../season/season.ts';
import { Room, VIEWS, type View } from './room.ts';
import { addressOf, CHASSIS_WORDS, standAt, standsOf, type Stand } from './stands.ts';

const body = document.body;
body.classList.add('race', 'garage');
const fromSeason = new URLSearchParams(location.search).get('from') === 'season';
const back = fromSeason ? { href: './?season=home', words: 'Back to the season' } : { href: './', words: 'Back to racing' };

const season: Season | null = fromSeason ? load({ getItem: (key) => localStorage.getItem(key), setItem: () => {} }) : null;
const STANDS = standsOf(season);

const colorsOf = ({ make, chassis }: Stand, number: number) => (chassis === make.chassis && liveryOf(make.id, number)?.colors) || make.colors;
const link = (stand: Stand) => `<li><a href="${esc(addressOf(stand, null))}" data-stand="${esc(stand.make.id)}">${teamBar(stand.make.colors)}<strong>${esc(stand.make.name)}</strong><span>${stand.numbers.map((n) => plate(n, colorsOf(stand, n))).join('')}</span></a></li>`;
const list = el(body, 'nav', 'list', `<header><a href="${back.href}">${back.words}</a><h1>Garage</h1></header>
  <div class="scroll"><h2>On the grid</h2><ul>${STANDS.filter((s) => s.races).map(link).join('')}</ul><h2>In the garage</h2><ul>${STANDS.filter((s) => !s.races).map(link).join('')}</ul></div>`);
const main = el(body, 'main', 'room');
const canvas = el(main, 'canvas');
canvas.setAttribute('aria-label', 'The cars. Drag to turn, scroll or pinch to come closer');
const about = el(main, 'section', 'about');
const problem = el(main, 'p', 'problem');
problem.setAttribute('role', 'alert');
problem.hidden = true;
const views = el(main, 'div', 'views', Object.keys(VIEWS).map((view) => `<button data-view="${view}">${view}</button>`).join(''));

const room = new Room(canvas, () => [about.offsetTop + about.offsetHeight, main.offsetHeight - views.offsetTop]);
for (const button of views.querySelectorAll<HTMLElement>('button')) button.onclick = () => room.look(button.dataset.view as View);

/** Each chassis is loaded once. One that failed is tried again the next time. */
const templates = new Map<Chassis, Promise<CarTemplate>>();
function templateOf(chassis: Chassis): Promise<CarTemplate> {
  let template = templates.get(chassis);
  if (!template) {
    template = loadChassis(chassis).then(([, loaded]) => loaded);
    template.catch(() => templates.delete(chassis));
    templates.set(chassis, template);
  }
  return template;
}

async function build({ make, chassis }: Stand, number: number): Promise<RaceCar> {
  const car = new RaceCar(await templateOf(chassis));
  await car.applyLivery(outfit(make.id, number, chassis));
  car.setNumber(number);
  return car;
}

function describe(stand: Stand, car: number | null): void {
  const { make, numbers, races, chassis } = stand;
  const { name, look } = CHASSIS_WORDS[chassis];
  const choices = [[null, 'Both cars'], ...numbers.map((n, i) => [i, `Car ${n}`] as const)] as const;
  about.innerHTML = `${teamBar(make.colors)}<h2>${esc(make.name)}</h2><p>${races ? 'On the grid' : 'In the garage: it can take a place on the grid before a season'}. ${name}. ${look}</p>
    <div>${choices.map(([i, words]) => `<a href="${esc(addressOf(stand, i))}"${i === car ? ' class="open" aria-current="true"' : ''}>${words}</a>`).join('')}</div>`;
  for (const item of list.querySelectorAll<HTMLElement>('[data-stand]')) {
    const open = item.dataset.stand === make.id;
    setClass(item, 'open', open);
    if (open) {
      item.setAttribute('aria-current', 'true');
      item.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    } else item.removeAttribute('aria-current');
  }
  document.title = `${make.name}, VoltX garage`;
}

/** The address of what is open, also when the page's own has none. */
const addressNow = (): string => {
  const { stand, car } = standAt(STANDS, location.hash);
  return addressOf(stand, car);
};

/** Counts what was asked for, so that a slow answer can't replace a newer choice. */
let asked = 0;
let ready = false;
async function show(): Promise<void> {
  const mine = ++asked;
  ready = false;
  const { stand, car } = standAt(STANDS, location.hash);
  describe(stand, car);
  problem.hidden = true;
  const built = await Promise.allSettled(stand.numbers.filter((_, i) => car === null || i === car).map((number) => build(stand, number)));
  const cars = built.flatMap((b) => (b.status === 'fulfilled' ? [b.value] : []));
  if (mine !== asked) return cars.forEach((old) => old.dispose());
  room.show(cars);
  ready = true;
  const lost = built.filter((b) => b.status === 'rejected');
  if (!lost.length) return;
  console.error(...lost.map((b) => b.reason));
  problem.hidden = false;
  setText(problem, 'The cars could not be loaded. Check the connection and pick the team again.');
}
addEventListener('hashchange', () => void show());
// A click on what is already open changes no address, but may be another try after a problem.
for (const links of [list, about]) {
  links.addEventListener('click', (click) => {
    const picked = (click.target as Element).closest<HTMLAnchorElement>('a[href^="#"]');
    if (picked && !problem.hidden && picked.getAttribute('href') === addressNow()) void show();
  });
}
void show();

// For checks and screenshots.
Object.assign(window, { voltx: { ready: () => ready, info: () => room.info() } });

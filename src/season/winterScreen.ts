/** The off-season: the player's contracts, one decision at a time, and in the end who drives where. */
import type { MarketDecision } from 'race-manager-3d-engine/market';
import type { Driver } from '../../data/drivers.ts';
import { makeOf } from '../../data/makes.ts';
import { el, esc, teamBar } from '../race/graphics/dom.ts';
import { tenths } from './careers.ts';
import { BID_ROUNDS, decisionsFor, ending, favourite, freeAgents, interest, left, MOST_SEASONS, openSeats, question, seasonAfter, UNSURE, usual, type Terms, type Winter } from './market.ts';
import { transferTable } from './screens.ts';
import { driverIn, driverTable, seatsOf, teamOf } from './season.ts';
import './season.css';

export interface WinterButtons {
  decide(decisions: MarketDecision[]): void;
  /** Begin the next season. What is still open is decided without the player. */
  next(): void;
  /** The final standings of the season that is over. */
  standings(): void;
}

/** An offer the player is putting together. `pay` is times what the driver usually earns. */
interface Draft {
  pay: number;
  seasons: number;
}
const PAY = [[0.8, 'Less'], [1, 'Usual'], [1.25, 'More'], [1.5, 'A lot']] as const;
const FIRST: Draft = { pay: 1, seasons: 1 };

const seasonsText = (n: number): string => (n === 1 ? '1 season' : `${n} seasons`);
const credits = (n: number): string => `${n.toFixed(1)} credits`;

export function showWinter(host: HTMLElement, winter: Winter, on: WinterButtons): void {
  const { season, retired } = winter;
  const team = season.team!;
  const asks = question(winter);
  const table = driverTable(season).map(({ id }) => id);
  const driver = (id: string): Driver => winter.drivers.find((d) => d.id === id)!;
  const box = el(host, 'div', 'season');
  box.className = 'winter';

  const drafts = new Map<string, Draft>(asks === 'retain' ? ending(winter).map((x) => [x.driver, { ...FIRST }]) : []);
  const termsOf = (id: string, { pay, seasons }: Draft): Terms => ({ salary: Math.max(0.1, tenths(usual(winter, id) * pay)), seasons });
  const mood = (id: string, draft: Draft): [string, string] => {
    const likes = interest(winter, id, termsOf(id, draft).salary);
    return likes > UNSURE ? [asks === 'retain' ? 'Will sign' : 'Interested', 'yes'] : likes > -UNSURE ? ['Not sure', ''] : ['Not interested', 'no'];
  };
  const chip = (id: string, draft: Draft) => {
    const [text, kind] = mood(id, draft);
    return `<span class="chip ${kind}">${text}</span>`;
  };

  /** Where they raced and finished last season. */
  const last = (id: string) => (table.includes(id) ? `P${table.indexOf(id) + 1} for ${makeOf(teamOf(season, id)).name}` : winter.arrived.includes(id) ? 'Newcomer' : 'Had no seat');
  const loves = (id: string) => {
    const make = favourite(id);
    return make === null ? '' : make === team ? 'always wanted to drive for you' : `loves ${makeOf(make).name}`;
  };

  const card = (id: string): string => {
    const d = driver(id);
    const draft = drafts.get(id);
    const about = [d.country, `${d.age} years`, `pace ${d.ratings.pace}`, last(id), loves(id)].filter(Boolean).join(', ');
    const pick = (key: keyof Draft, name: string, choices: readonly (readonly [number, string])[]) =>
      `<div class="pick" role="group" aria-label="${esc(`${name} for ${d.name}`)}"><b>${name}</b>${choices.map(([value, label]) => `<button data-driver="${esc(id)}" data-${key}="${value}" aria-pressed="${draft![key] === value}">${label}</button>`).join('')}</div>`;
    const swap = `<button data-driver="${esc(id)}" data-swap>${draft ? (asks === 'retain' ? 'Let go' : 'Take back') : 'Make an offer after all'}</button>`;
    return `<section class="talk${draft ? '' : ' gone'}">${teamBar(makeOf(team).colors)}<h3>${esc(d.name)}${draft ? chip(id, draft) : ''}</h3><p>${esc(about)}</p>${
      draft
        ? `<p class="offer"><strong>${credits(termsOf(id, draft).salary)}</strong> a season, usually earns ${usual(winter, id).toFixed(1)}</p>${pick('pay', 'Pay', PAY)}${pick('seasons', 'Seasons', Array.from({ length: MOST_SEASONS }, (_, i) => [i + 1, String(i + 1)] as const))}`
        : '<p class="offer">You let this driver go.</p>'
    }${swap}</section>`;
  };

  const seats = openSeats(winter).length;
  const pool = (): string => {
    const own = asks === 'retain' ? ending(winter).map((x) => x.driver) : [];
    const rows = freeAgents(winter)
      .filter(({ id }) => !own.includes(id))
      .map(({ id, name, age, country, ratings }) => {
        const wish = loves(id);
        const offer = asks === 'bid' ? `<td>${chip(id, FIRST)}</td><td class="act"><button data-driver="${esc(id)}" data-swap${drafts.has(id) || drafts.size >= seats ? ' disabled' : ''} aria-label="${esc(`Make ${name} an offer`)}">${drafts.has(id) ? 'Above' : 'Offer'}</button></td>` : '';
        return `<tr><td><strong>${esc(name)}</strong><small>${esc([country, wish].filter(Boolean).join(', '))}</small><small class="narrow">${esc(last(id))}</small></td><td class="last">${esc(last(id))}</td><td class="n">${age}</td><td class="n">${ratings.pace}</td><td class="n">${usual(winter, id).toFixed(1)}</td>${offer}</tr>`;
      });
    const words = asks === 'retain' ? 'They talk to their own teams first, if they had one. You can make an offer to those who are still free afterwards.' : 'The best first, for speed and last season together. Other teams make offers too.';
    return `<section class="pool"><h3>${asks === 'retain' ? 'Others without a contract' : 'Free agents'}</h3><p>${words}</p><table><thead><tr><th>Driver</th><th class="last">Last season</th><th class="n">Age</th><th class="n">Pace</th><th class="n">Earns</th>${asks === 'bid' ? '<th>Usual pay</th><th></th>' : ''}</tr></thead><tbody>${rows.join('')}</tbody></table></section>`;
  };

  const news = [
    ...winter.answers.map(({ offer, to }) => {
      const name = `<strong>${esc(driver(offer.driver).name)}</strong>`;
      return to === team ? `<li class="yes">${name} signs for ${seasonsText(offer.seasons)} at ${credits(offer.salary)} a season.</li>` : `<li class="no">${name} ${to ? `turns you down and signs for ${esc(makeOf(to).name)}` : 'turns you down, and is still free'}.</li>`;
    }),
    ...retired.filter(({ id }) => season.seats.includes(id)).map(({ id, name, age }) => `<li><strong>${esc(name)}</strong> (${esc(makeOf(teamOf(season, id)).name)}) retires at ${age + 1}.</li>`),
  ];

  const words = asks === 'retain'
    ? ['Talk to your drivers', 'These contracts have ended. Make an offer, or let a driver go. Those who hope for something better say no at first, and may still be free later.']
    : asks === 'bid'
      ? [seats === 1 ? 'Find a driver for the open seat' : 'Find drivers for both seats', 'Drivers take the best offer that is good enough: they look at pay, at your place in the championship and at the make. They ask for less every round, and an empty seat goes to whoever is left.']
      : ['Ready for the next season', 'Every seat has a driver. Before the first round you can still change the makers on the grid and your chassis.'];
  const step = asks === 'bid' ? `, round ${winter.state.offSeason!.bidRound} of ${BID_ROUNDS}` : '';

  const done = (): string => {
    const next = seasonAfter(winter);
    const mine = seatsOf(next).filter((seat) => seat.team === team).map(({ driver: id }) => {
      const { until, salary } = next.contracts[id]!;
      return `<li><strong>${esc(driverIn(next, id).name)}</strong>${season.seats.includes(id) && teamOf(season, id) === team ? '' : ' <span class="chip yes">New</span>'} for ${seasonsText(until - season.number)}, ${credits(salary)} a season</li>`;
    });
    return `<section><h3>Your drivers</h3><ul class="news">${mine.join('')}</ul></section><section><h3>Transfers</h3>${transferTable(next.moves, team)}</section>`;
  };

  const render = () => {
    const scrolled = box.querySelector('.scroll')?.scrollTop ?? 0;
    const offers = new Map([...drafts].map(([id, draft]) => [id, termsOf(id, draft)]));
    const rest = left(winter, [...offers.values()]);
    const short = rest < 0 && offers.size > 0;
    const label = offers.size ? (offers.size === 1 ? 'Make the offer' : `Make ${offers.size} offers`) : asks === 'retain' ? 'Let them go' : 'Wait a round';
    const talks = asks === 'retain' ? ending(winter).map((x) => x.driver) : [...drafts.keys()];
    const money = !asks ? '' : short ? `<strong class="problem">You are ${credits(-rest)} short for ${offers.size === 1 ? 'this offer' : 'these offers'}.</strong>` : `<strong>${credits(rest)}</strong> left for ${asks === 'retain' ? 'drivers' : seats === 1 ? 'one seat' : 'two seats'}. Your place in the championship sets what you can spend.`;
    box.innerHTML = `<div class="sheet"><header><span>Off-season before season ${season.number + 1}${step}</span><h2>${words[0]}</h2><p>${words[1]}</p>${money && `<p class="money" role="status">${money}</p>`}</header>
      <div class="scroll">${news.length ? `<ul class="news">${news.join('')}</ul>` : ''}${asks ? `${talks.length ? `<div class="talks">${talks.map(card).join('')}</div>` : ''}${pool()}` : done()}</div>
      <footer><button data-do="standings">Final standings</button>${asks ? '<button data-do="next" title="The AI makes the rest of your decisions, and the next season begins">Let the team decide the rest</button>' : ''}<i></i><button class="primary" data-do="${asks ? 'decide' : 'next'}"${short ? ' disabled' : ''}>${asks ? label : `Start season ${season.number + 1}`}</button></footer></div>`;
    box.querySelector('.scroll')!.scrollTop = scrolled;

    const press: Record<string, () => void> = { standings: on.standings, next: on.next, decide: () => on.decide(decisionsFor(winter, offers)) };
    for (const button of box.querySelectorAll<HTMLButtonElement>('footer button')) button.onclick = press[button.dataset.do!]!;
    for (const button of box.querySelectorAll<HTMLButtonElement>('[data-driver]')) {
      button.onclick = () => {
        const { driver: id, pay, seasons } = button.dataset as { driver: string; pay?: string; seasons?: string };
        const draft = drafts.get(id);
        if (pay) draft!.pay = Number(pay);
        else if (seasons) draft!.seasons = Number(seasons);
        else if (draft) drafts.delete(id);
        else drafts.set(id, { ...FIRST });
        const added = !pay && !seasons && !draft && asks === 'bid';
        render();
        // A new offer opens at the top. Otherwise the keyboard stays where it was.
        if (added) box.querySelector('.scroll')!.scrollTop = 0;
        const again = [...box.querySelectorAll<HTMLButtonElement>('[data-driver]')].find((b) => b.dataset.driver === id && b.dataset.pay === pay && b.dataset.seasons === seasons && !b.disabled);
        again?.focus({ preventScroll: true });
      };
    }
  };
  render();
  box.querySelector<HTMLElement>('.primary')!.focus();
}

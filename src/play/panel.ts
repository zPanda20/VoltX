/** The pit wall: both cars of the player's team during the race, with their live calls. */
import { FLAG, sampleCar, type Entry, type Race, type RaceEvent, type Standing } from 'race-manager-3d-engine';
import { makeOf } from '../../data/makes.ts';
import type { StreetCar, StreetRace } from '../../rules/street/index.ts';
import { CALLS, type EnergyCall } from '../../shared/street.ts';
import { esc, plate, setClass, setText, teamBar } from '../race/graphics/dom.ts';
import type { LiveRace } from '../race/live.ts';
import { doingWords, type TowerRow } from '../race/rows.ts';
import { BatteryPace, CarCalls } from './calls.ts';
import { CALL_WORDS, damageWords, planWords, standsFor, type CarPlan } from './choices.ts';
import './play.css';

/** Keys for the first and the second car, by their place on the keyboard: save, hold, attack, hip check, dive, let past, box, stay out. */
const KEYS = [
  ['KeyQ', 'KeyW', 'KeyE', 'KeyR', 'KeyT', 'KeyY', 'KeyU', 'KeyI'],
  ['KeyA', 'KeyS', 'KeyD', 'KeyF', 'KeyG', 'KeyH', 'KeyJ', 'KeyK'],
] as const;
/** Less than this short of the flag (laps) is within what the next laps can still save. */
const SHORT = 0.15;

interface Line {
  car: number;
  calls: CarCalls;
  pace: BatteryPace;
  box: HTMLElement;
  buttons: HTMLButtonElement[];
}

export class PitWall {
  private readonly lines: Line[];
  /** Events told to the calls already. Late ones land among earlier ones, so a count would miss some. */
  private readonly told = new Set<RaceEvent>();

  /**
   * @param cars the player's, as places in `entries`
   * @param plans for those cars, in the same order
   * @param follow stay with this car
   */
  constructor(
    host: HTMLElement,
    private readonly live: LiveRace,
    private readonly entries: readonly Entry[],
    cars: readonly number[],
    plans: readonly CarPlan[],
    private readonly lapLength: number,
    follow: (car: number) => void,
  ) {
    host.innerHTML = '';
    this.lines = cars.map((car, i) => {
      const { driver } = entries[car]!;
      const { colors } = makeOf(driver.team);
      const calls = new CarCalls(car, (command) => live.send(command), plans[i]?.repairs === 'never');
      const box = document.createElement('section');
      const key = (k: number) => `<kbd>${KEYS[i]?.[k]?.slice(3) ?? ''}</kbd>`;
      box.innerHTML = `<button class="who" title="Stay with this car"><span class="place"></span>${teamBar(colors)}${plate(driver.number, colors)}<strong>${esc(driver.name)}</strong><span class="cell"><i></i></span><b class="pct"></b></button>
        <p class="near"></p><p class="battery"></p><p class="damage"></p>
        <div class="energy" role="group" aria-label="Battery">${CALLS.map((call, k) => `<button data-call="${call}" title="${CALL_WORDS[call].hint}">${CALL_WORDS[call].label}${key(k)}</button>`).join('')}</div>
        <div class="orders"><button title="Lean on the next car that is alongside">Hip check${key(3)}</button><button title="Go for the car ahead at the next heavy corner. Often no chance comes. About half of those that go in work. Costs battery, and can go wrong">Dive${key(4)}</button><button title="Swap places: let the teammate behind come past">Let past${key(5)}</button><button title="Come in for repairs. Again: take it back"><span class="stop">Box</span>${key(6)}</button><button title="Stay out, whatever is broken. Again: the driver decides">Stay out${key(7)}</button></div>
        <p class="note" aria-live="polite"></p>`;
      host.append(box);
      box.querySelector<HTMLElement>('.who')!.onclick = () => follow(car);
      const buttons = [...box.querySelectorAll<HTMLButtonElement>('.energy button, .orders button')];
      const now = () => live.simulated;
      const actions = [...CALLS.map((call: EnergyCall) => () => calls.setEnergy(call, now())), () => calls.toggleLean(now()), () => calls.callDive(now()), () => calls.toggleSwap(now()), () => calls.setBox('in', now()), () => calls.setBox('stay', now())];
      buttons.forEach((button, k) => {
        button.onclick = () => {
          actions[k]!();
          // Or the space bar would press it again instead of pausing.
          button.blur();
        };
      });
      return { car, calls, pace: new BatteryPace(), box, buttons };
    });
    live.onRefused = (command, reason) => {
      for (const { calls } of this.lines) calls.refused(command, reason, live.simulated);
    };
  }

  /** @returns true if the key was one of the calls */
  press(code: string): boolean {
    for (const [i, line] of this.lines.entries()) {
      const k = (KEYS[i] as readonly string[] | undefined)?.indexOf(code) ?? -1;
      if (k < 0) continue;
      line.buttons[k]!.click();
      return true;
    }
    return false;
  }

  /** Before the race is moved on: orders that wait for their moment. */
  order(): void {
    const { events } = this.live.buffer;
    if (events.length !== this.told.size) {
      for (const event of events) {
        if (this.told.has(event)) continue;
        this.told.add(event);
        for (const { calls } of this.lines) calls.happened(event, this.live.simulated);
      }
    }
    for (const { calls } of this.lines) calls.update(this.live.simulated);
  }

  /** @param order standingsAt(view, t) */
  update(rows: readonly TowerRow[], order: readonly Standing[], t: number, followed: number | null): void {
    const view = this.live.buffer;
    const now = this.live.simulated;
    for (const { car, calls, pace, box, buttons } of this.lines) {
      const at = rows.findIndex((row) => row.car === car);
      const row = rows[at]!;
      const over = row.out || row.finished;
      const part = (name: string) => box.querySelector<HTMLElement>(`.${name}`)!;
      setText(part('place'), row.out ? 'Out' : `P${row.position}`);
      const pct = Math.round(row.energy * 100);
      setText(part('pct'), `${pct}%`);
      const cell = part('cell');
      cell.style.setProperty('--e', `${pct}%`);
      setClass(cell, 'low', pct < 12);
      setClass(cell, 'coast', row.doing.rolling && !row.doing.attacking);
      setClass(cell, 'attack', row.doing.attacking);

      const racing = !over && t > view.startTime;
      setText(part('near'), racing && !row.inPit ? this.neighbours(order, at) : '');
      const { progress, flags } = sampleCar(view, t, car);
      const laps = progress / this.lapLength;
      const flat = (flags & FLAG.puncture) > 0;
      const lasts = racing ? pace.update(row.energy, laps) : null;
      const toGo = view.laps - laps;
      setText(part('battery'), racing ? `${planWords(this.overPlan(car))}${lasts === null ? '' : `, lasts ${lasts.toFixed(1)} of ${toGo.toFixed(1)} laps`}` : '');
      setClass(part('battery'), 'short', lasts !== null && lasts < toGo - SHORT);

      setText(part('damage'), over ? '' : damageWords(row.damage, flat));
      setText(part('stop'), (row.hurt || flat) && !over ? `Box ${standsFor(row.damage, flat)} s` : 'Box');

      const pressed = [...CALLS.map((call) => calls.energy === call), calls.leaning, calls.dive !== null, calls.swapping, calls.box === 'in', calls.box === 'stay'];
      buttons.forEach((button, k) => {
        if (button.getAttribute('aria-pressed') !== String(pressed[k])) button.setAttribute('aria-pressed', String(pressed[k]));
        button.disabled = over;
      });
      const doing = doingWords(row);
      setText(part('note'), over ? '' : calls.words(now) || (doing === 'Battery' || doing.startsWith('Call:') ? '' : doing));
      setClass(box, 'followed', car === followed);
    }
  }

  /** Who is right ahead and right behind, and how far. */
  private neighbours(order: readonly Standing[], at: number): string {
    const gap = (i: number) => order[i]?.gap ?? 0;
    const code = (i: number) => this.entries[order[i]!.car]!.driver.code;
    const words: string[] = [];
    if (at > 0) words.push(`${Math.max(0, gap(at) - gap(at - 1)).toFixed(1)} s to ${code(at - 1)}`);
    const next = order[at + 1];
    if (next && !next.retired) words.push(`${code(at + 1)} ${Math.max(0, gap(at + 1) - gap(at)).toFixed(1)} s behind`);
    return words.join(', ');
  }

  /** Battery above what the car's plan wants by now, as a share of the full battery. The rules count it against what the track makes everyone save. */
  private overPlan(car: number): number {
    const race = this.live.race as Race<StreetCar, StreetRace>;
    return race.cars[car]!.ext.spare * (race.state.energy?.saving ?? 0);
  }
}

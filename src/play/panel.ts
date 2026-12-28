/** The pit wall: both cars of the player's team during the race, with their live calls. */
import { FLAG, sampleCar, type Entry, type Race, type RaceEvent, type Standing } from 'race-manager-3d-engine';
import { makeOf } from '../../data/makes.ts';
import type { StreetCar, StreetRace } from '../../rules/street/index.ts';
import { CALLS, forecast, planLaps, workDone, wouldStop, type EnergyCall } from '../../shared/street.ts';
import { esc, plate, setClass, setText, teamBar } from '../race/graphics/dom.ts';
import type { LiveRace } from '../race/live.ts';
import { forecastWords, weatherAt } from '../race/conditions.ts';
import { doingWords, type TowerRow } from '../race/rows.ts';
import { BatteryUse, CarCalls } from './calls.ts';
import { dryLap, phases, phaseWords, raceBars, raceChart } from './chart.ts';
import { AGGRESSION, CALL_WORDS, damageWords, planWords, standsFor, type CarPlan } from './choices.ts';
import './play.css';

/** Keys for the first and the second car, by their place on the keyboard: save, stick to plan, attack, let past, box, stay out, and how hard to race: clean, balanced, elbows out. */
const KEYS = [
  ['KeyQ', 'KeyW', 'KeyE', 'KeyR', 'KeyT', 'KeyY', 'KeyU', 'KeyI', 'KeyO'],
  ['KeyA', 'KeyS', 'KeyD', 'KeyF', 'KeyG', 'KeyH', 'KeyJ', 'KeyK', 'KeyL'],
] as const;
/** Place of Stay out among the buttons. */
const STAY = 5;
/** Race seconds between two looks ahead. */
const LOOKS = 0.5;

interface Line {
  car: number;
  calls: CarCalls;
  use: BatteryUse;
  /** What each lap takes by the plan, from the first look on. */
  plan: number[] | null;
  /** The call the pointer is on: the chart shows what it would do. */
  tries: EnergyCall | null;
  /** When the chart was drawn, and for which call. */
  drawn: { at: number; call: EnergyCall } | null;
  box: HTMLElement;
  buttons: HTMLButtonElement[];
}

export class PitWall {
  private readonly lines: Line[];
  private readonly forecast: HTMLElement;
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
    host.innerHTML = '<p class="forecast"></p>';
    this.forecast = host.querySelector('.forecast')!;
    this.lines = cars.map((car, i) => {
      const { driver } = entries[car]!;
      const { colors } = makeOf(driver.team);
      const calls = new CarCalls(car, (command) => live.send(command), plans[i]?.repairs === 'never', plans[i]?.aggression);
      const box = document.createElement('section');
      const key = (k: number) => `<kbd>${KEYS[i]?.[k]?.slice(3) ?? ''}</kbd>`;
      box.innerHTML = `<button class="who" title="Stay with this car"><span class="place"></span>${teamBar(colors)}${plate(driver.number, colors)}<strong>${esc(driver.name)}</strong><span class="cell"><i></i></span><b class="pct"></b></button>
        <p class="near"></p><div class="ahead" role="img"></div><p class="battery"></p><p class="tires"></p><p class="damage"></p>
        <div class="energy" role="group" aria-label="Battery">${CALLS.map((call, k) => `<button data-call="${call}" title="${CALL_WORDS[call].hint}">${CALL_WORDS[call].label}${key(k)}</button>`).join('')}</div>
        <div class="orders"><button title="Swap places: let the teammate behind come past">Let past${key(3)}</button><button title="Come in for repairs. Again: take it back"><span class="stop">Box</span>${key(4)}</button><button class="stay" title="The driver wants to come in for repairs. Stay out instead. Again: the driver decides">Stay out${key(STAY)}</button></div>
        <div class="temper" role="group" aria-label="Aggression">${AGGRESSION.map(({ value, label, hint }, k) => `<button data-temper="${value}" title="${esc(hint)}">${label}${key(STAY + 1 + k)}</button>`).join('')}</div>
        <p class="note" aria-live="polite"></p>`;
      host.append(box);
      box.querySelector<HTMLElement>('.who')!.onclick = () => follow(car);
      const buttons = [...box.querySelectorAll<HTMLButtonElement>('.energy button, .orders button, .temper button')];
      const now = () => live.simulated;
      const actions = [...CALLS.map((call: EnergyCall) => () => calls.setEnergy(call, now())), () => calls.toggleSwap(now()), () => calls.setBox('in', now()), () => calls.setBox('stay', now()), ...AGGRESSION.map(({ value }) => () => calls.setAggression(value, now()))];
      buttons.forEach((button, k) => {
        button.onclick = () => {
          actions[k]!();
          // Or the space bar would press it again instead of pausing.
          button.blur();
        };
      });
      const line: Line = { car, calls, use: new BatteryUse(), plan: null, tries: null, drawn: null, box, buttons };
      CALLS.forEach((call, k) => {
        buttons[k]!.onpointerenter = ({ pointerType }) => void (pointerType === 'mouse' && (line.tries = call));
        buttons[k]!.onpointerleave = () => (line.tries = null);
      });
      return line;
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
    const sky = weatherAt(view.events, t);
    setText(this.forecast, sky ? forecastWords(sky) : '');
    for (const line of this.lines) {
      const { car, calls, box, buttons } = line;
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
      line.use.update(row.energy, laps);
      this.lookAhead(line, row.energy, laps, racing, t);

      const { wear } = (this.live.race as Race<StreetCar, StreetRace>).cars[car]!.ext;
      setText(part('tires'), wear === undefined || over ? '' : wear < 1 ? `Tires ${Math.round((1 - wear) * 100)}%` : 'Tires worn out');
      setClass(part('tires'), 'short', (wear ?? 0) > 0.9);

      setText(part('damage'), over ? '' : damageWords(row.damage, flat));
      setText(part('stop'), (row.hurt || flat) && !over ? `Box ${standsFor(row.damage, flat)} s` : 'Box');

      // Staying out is only a question while the driver wants to come in, and the plan has not answered it.
      const asks = racing && !row.inPit && calls.box !== 'in' && !calls.planStaysOut && this.wantsIn(car);
      const pressed = [...CALLS.map((call) => calls.energy === call), calls.swapping, calls.box === 'in', calls.box === 'stay', ...AGGRESSION.map(({ value }) => calls.aggression === value)];
      buttons.forEach((button, k) => {
        if (button.getAttribute('aria-pressed') !== String(pressed[k])) button.setAttribute('aria-pressed', String(pressed[k]));
        button.disabled = over || (k === STAY && !asks);
      });
      const doing = doingWords(row);
      setText(part('note'), over ? '' : calls.words(now) || (asks ? (calls.box === 'stay' ? 'Staying out with the damage' : 'Wants to pit for repairs') : '') || (doing === 'Battery' || doing.startsWith('Call:') ? '' : doing));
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

  /** The chart, and the battery in words. The race is asked now and then, and at once when a call changes. */
  private lookAhead(line: Line, energy: number, laps: number, racing: boolean, t: number): void {
    const { car, calls, box, use } = line;
    const race = this.live.race as Race<StreetCar, StreetRace>;
    const map = race.state.energy;
    const words = box.querySelector<HTMLElement>('.battery')!;
    // Before the start the plan stands there. After the flag the chart stays as it ended.
    if (!map || (!racing && t > race.startTime)) return setText(words, '');
    const { ext } = race.cars[car]!;
    const total = race.setup.laps;
    const call = line.tries ?? calls.energy;
    if (line.drawn && line.drawn.call === call && Math.abs(t - line.drawn.at) < LOOKS) return;
    line.drawn = { at: t, call };
    line.plan ??= planLaps(map, ext.plan, total);
    const now = { work: Math.min(total, workDone(map, laps)), energy, uses: ext.uses, attacked: ext.attacked };
    const ahead = forecast(map, ext.plan, total, call, now);
    // What the present lap has taken so far belongs to its bar.
    const lap = Math.max(0, Math.floor(laps));
    const driven = Array.from({ length: Math.min(lap, total) }, (_, i) => use.lap(i));
    const rest = { ...ahead, laps: ahead.laps.map((left, i) => (i === lap ? left + use.since(lap, energy) : left)) };
    const bars = raceBars(line.plan, rest, call, driven);
    const chart = box.querySelector<HTMLElement>('.ahead')!;
    chart.innerHTML = raceChart(bars, line.plan, map.lap / map.battery);
    chart.setAttribute('aria-label', phaseWords(phases(bars)));

    const dry = dryLap(ahead);
    // Battery above what the plan wants by now, as a share of the full battery. The rules count it against what the track makes everyone save.
    const plan = planWords(ext.spare * map.saving);
    if (ext.empty) setText(words, 'The battery is empty');
    else if (line.tries && line.tries !== calls.energy) setText(words, `${CALL_WORDS[call].label}: ${dry ? `empty on lap ${dry}` : 'lasts to the flag'}`);
    else setText(words, dry ? `${plan}, empty on lap ${dry} like this` : plan);
    setClass(words, 'short', dry !== null || ext.empty);
  }

  /** Would its driver come in for repairs? */
  private wantsIn(car: number): boolean {
    const race = this.live.race as Race<StreetCar, StreetRace>;
    return race.state.energy !== null && wouldStop(race, race.cars[car]!);
  }
}

/** The pit wall: both cars of the player's team during the race, with their live calls. */
import { sampleCar, type Entry, type Race, type RaceEvent, type Standing } from 'race-manager-3d-engine';
import config from '../../config/street.json' with { type: 'json' };
import { makeOf } from '../../data/makes.ts';
import type { StreetCar, StreetRace } from '../../rules/street/index.ts';
import { batteries, CALLS, chargeOf, CHARGES, forecast, nextChance, planLaps, secondsOf, stopOf, tankOf, workDone, cheapNow, wouldStop, type Charge, type EnergyCall, type SeriesSwitches } from '../../shared/street.ts';
import { esc, plate, setClass, setText, teamBar } from '../race/graphics/dom.ts';
import type { LiveRace } from '../race/live.ts';
import { forecastWords, weatherAt } from '../race/conditions.ts';
import { doingWords, type TowerRow } from '../race/rows.ts';
import { BatteryUse, CarCalls, lastsLonger } from './calls.ts';
import { dryLap, phases, phaseWords, raceBars, raceChart, type Mark } from './chart.ts';
import { AGGRESSION, CALL_WORDS, damageWords, decidesAt, modesAhead, planWords, SERIES, standsFor, tireWords, inDanger, type CarPlan } from './choices.ts';
import './play.css';

/** Keys for the first and the second car, by their place on the keyboard: save, stick to plan, attack, let past, box, stay out, and how hard to race: clean, balanced, elbows out. The last one is Attack Mode. */
const KEYS = [
  ['KeyQ', 'KeyW', 'KeyE', 'KeyR', 'KeyT', 'KeyY', 'KeyU', 'KeyI', 'KeyO', 'KeyP'],
  ['KeyA', 'KeyS', 'KeyD', 'KeyF', 'KeyG', 'KeyH', 'KeyJ', 'KeyK', 'KeyL', 'Semicolon'],
] as const;
/** Place of Stay out among the buttons. */
const STAY = 5;
const MODE = 9;
/** Race seconds between two looks ahead. */
const LOOKS = 0.5;

interface Line {
  car: number;
  calls: CarCalls;
  use: BatteryUse;
  /** Does the battery last a lap longer than to the change of cars? If not, the driver comes in, whatever the team says. Null: too close to tell. */
  lasts: boolean | null;
  /** The laps, from 1, on which it took Attack Mode. */
  modes: number[];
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
    private readonly series: SeriesSwitches = {},
  ) {
    host.innerHTML = '<p class="forecast"></p>';
    this.forecast = host.querySelector('.forecast')!;
    this.lines = cars.map((car, i) => {
      const { driver } = entries[car]!;
      const { colors } = makeOf(driver.team);
      const calls = new CarCalls(car, (command) => live.send(command), plans[i]?.repairs === 'never', plans[i]?.aggression);
      const box = document.createElement('section');
      const key = (k: number) => `<kbd>${KEYS[i]?.[k]?.replace('Key', '').replace('Semicolon', ';') ?? ''}</kbd>`;
      box.innerHTML = `<button class="who" title="Stay with this car"><span class="place"></span>${teamBar(colors)}${plate(driver.number, colors)}<strong>${esc(driver.name)}</strong><span class="cell"><i></i></span><b class="pct"></b></button>
        <p class="near"></p><div class="ahead" role="img"></div><p class="battery"></p><p class="tires"></p><p class="damage"></p>
        <div class="energy" role="group" aria-label="Battery">${CALLS.map((call, k) => `<button data-call="${call}" title="${CALL_WORDS[call].hint}">${CALL_WORDS[call].label}${key(k)}</button>`).join('')}</div>
        <div class="orders"><button title="Swap places: let the teammate behind come past">Let past${key(3)}</button><button title="Come in for repairs. Again: take it back"><span class="stop">Box</span>${key(4)}</button><button class="stay" title="The driver wants to come in for repairs. Stay out instead. Again: the driver decides">Stay out${key(STAY)}</button></div>
        <div class="temper" role="group" aria-label="Aggression">${AGGRESSION.map(({ value, label, hint }, k) => `<button data-temper="${value}" title="${esc(hint)}">${label}${key(STAY + 1 + k)}</button>`).join('')}</div>
        ${series.attackMode ? `<div class="power"><button title="${SERIES.attackMode.hint} Press to take it the next time round, again to leave it to the plan"><span class="left">Attack Mode</span>${key(MODE)}</button></div>` : ''}
        ${series.pitBoost || series.carSwap ? `<div class="plan-stop" hidden><button data-lap="-1" title="Stop a lap earlier" aria-label="Stop a lap earlier">−</button><b><span>Stop </span>lap <output></output></b><button data-lap="1" title="Stop a lap later" aria-label="Stop a lap later">+</button>${series.pitBoost ? CHARGES.map((charge) => `<button data-charge="${charge}" title="Charge for ${secondsOf(charge)} seconds">${secondsOf(charge)} s</button>`).join('') : ''}</div>` : ''}
        <p class="note" aria-live="polite"></p>`;
      host.append(box);
      box.querySelector<HTMLElement>('.who')!.onclick = () => follow(car);
      const buttons = [...box.querySelectorAll<HTMLButtonElement>('.energy button, .orders button, .temper button, .power button')];
      const now = () => live.simulated;
      const actions = [...CALLS.map((call: EnergyCall) => () => calls.setEnergy(call, now())), () => calls.toggleSwap(now()), () => calls.setBox('in', now()), () => calls.setBox('stay', now(), this.compulsory(car).due), ...AGGRESSION.map(({ value }) => () => calls.setAggression(value, now())), () => calls.toggleMode(now())];
      buttons.forEach((button, k) => {
        button.onclick = () => {
          actions[k]!();
          // Or the space bar would press it again instead of pausing.
          button.blur();
        };
      });
      for (const button of box.querySelectorAll<HTMLButtonElement>('.plan-stop button')) {
        const { lap, charge } = button.dataset;
        button.onclick = () => {
          const at = (live.race as Race<StreetCar, StreetRace>).cars[car]!.ext.series?.stop?.at ?? 0;
          if (charge) live.send({ car, type: 'charge', value: charge });
          else calls.moveStop(at + Number(lap), now());
          button.blur();
        };
      }
      const line: Line = { car, calls, use: new BatteryUse(), lasts: true, modes: [], tries: null, drawn: null, box, buttons };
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
      line.buttons[k]?.click();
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
      setClass(cell, 'mode', row.doing.attackMode);

      const racing = !over && t > view.startTime;
      setText(part('near'), racing && !row.inPit ? this.neighbours(order, at) : '');
      const { progress } = sampleCar(view, t, car);
      const laps = progress / this.lapLength;
      const { flat, hubs } = row;
      line.use.update(row.energy, laps);
      this.lookAhead(line, row.energy, laps, racing, t);

      const { wear } = (this.live.race as Race<StreetCar, StreetRace>).cars[car]!.ext;
      setText(part('tires'), wear === undefined || over ? '' : tireWords(wear));
      setClass(part('tires'), 'short', inDanger(wear ?? 0));

      setText(part('damage'), over ? '' : damageWords(row.damage, flat, hubs));
      const { cheap, due, open, last, waits } = this.compulsory(car);
      const what = this.series.carSwap ? 'Swap car' : 'Charge';
      setText(part('stop'), open && !over ? what : row.hurt && !over ? `Box ${standsFor(row.damage, flat, wear !== undefined, hubs.length)} s` : 'Box');
      if (due) calls.stopDue(now);
      this.showStop(car, box, over || row.inPit);
      if (this.series.attackMode) this.showMode(line, over, box);

      // Staying out is only a question while the driver wants to come in, and the plan has not answered it.
      const wants = racing && !row.inPit && calls.box !== 'in';
      const repairs = wants && !calls.planStaysOut && this.wantsIn(car);
      // A compulsory stop can wait too, but not past the last lap for it.
      const comes = this.series.carSwap ? 'Comes in to change cars' : 'Comes in to charge';
      const canWait = !last && line.lasts !== false;
      const asks = due ? wants && canWait : repairs;
      const stopping = due && wants ? (calls.box !== 'stay' ? comes : canWait ? (line.lasts ? 'Staying out a lap longer' : 'Out if the battery lasts') : last ? 'Pits: last lap for it' : "Pits: battery won't last") : open && calls.box === 'in' && !row.inPit ? comes : cheap && wants ? 'Yellow: a stop costs less now' : '';
      const pressed = [...CALLS.map((call) => calls.energy === call), calls.swapping, calls.box === 'in', calls.box === 'stay', ...AGGRESSION.map(({ value }) => calls.aggression === value), calls.mode];
      buttons.forEach((button, k) => {
        if (button.getAttribute('aria-pressed') !== String(pressed[k])) button.setAttribute('aria-pressed', String(pressed[k]));
        if (k !== MODE) button.disabled = over || (k === STAY && !asks);
      });
      const doing = doingWords(row);
      setText(part('note'), over ? '' : (calls.box === 'in' && waits) || calls.words(now) || stopping || (asks ? (row.hurt ? (calls.box === 'stay' ? 'Staying out with the damage' : 'Wants to pit for repairs') : calls.box === 'stay' ? 'Staying out on old tires' : 'Wants to pit for new tires') : '') || (doing === 'Battery' || doing.startsWith('Call:') ? '' : doing));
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
    const stop = stopOf(race, race.cars[car]!);
    const plan = planLaps(map, ext.plan, total, stop);
    const all = batteries(stop);
    const now = { work: Math.min(total, workDone(map, laps)), energy, uses: ext.uses, attacked: ext.attacked };
    const ahead = forecast(map, ext.plan, total, call, now, stop);
    // What the present lap has taken so far belongs to its bar.
    const lap = Math.max(0, Math.floor(laps));
    line.lasts = stop?.kind !== 'swap' || stop.made !== null || lastsLonger(race, race.cars[car]!, calls.energy, now, stop);
    const driven = Array.from({ length: Math.min(lap, total) }, (_, i) => use.lap(i));
    const rest = { ...ahead, laps: ahead.laps.map((left, i) => (i === lap ? left + use.since(lap, energy) : left)) };
    const bars = raceBars(plan, rest, call, driven, all);
    const chart = box.querySelector<HTMLElement>('.ahead')!;
    chart.innerHTML = raceChart(bars, plan, map.lap / map.battery, this.marks(line, lap + 1, total));
    chart.setAttribute('aria-label', phaseWords(phases(bars)));

    const dry = dryLap(ahead);
    // Battery above what the plan wants by now, as a share of the full battery. The rules count it against what the track makes everyone save.
    const against = planWords(ext.spare * tankOf(race, race.cars[car]!, now.work).map.saving);
    if (ext.empty) setText(words, 'The battery is empty');
    else if (line.tries && line.tries !== calls.energy) setText(words, `${CALL_WORDS[call].label}: ${dry ? `empty on lap ${dry}` : 'lasts to the flag'}`);
    else setText(words, dry ? `${against}, empty on lap ${dry} like this` : against);
    setClass(words, 'short', dry !== null || ext.empty);
  }

  /** The compulsory stop: is it to be made this lap, by the plan or because a yellow makes it cheap, can it be made this lap, and is this the last chance? */
  private compulsory(car: number): { cheap: boolean; due: boolean; open: boolean; last: boolean; waits: string } {
    const race = this.live.race as Race<StreetCar, StreetRace>;
    const window = race.state.series?.stop;
    const { lap, ext } = race.cars[car]!;
    const stop = ext.series?.stop;
    const open = !!window && !!stop && stop.made === null && lap >= window.from;
    // Called in too early, it waits for the first lap on which the stop counts. A repair that pays doesn't.
    const early = !!window && stop?.made === null && lap < window.from && !this.wantsIn(car);
    const cheap = open && cheapNow(race, race.cars[car]!);
    return { cheap: cheap && !!stop?.picked && lap < stop.at, due: open && (lap >= stop.at || (cheap && !stop.picked)), open, last: !!window && lap >= window.to, waits: early ? `Comes in on lap ${window.from}` : '' };
  }

  /** The lap of the stop to come and how long it charges, to change until the car comes in. */
  private showStop(car: number, box: HTMLElement, gone: boolean): void {
    const row = box.querySelector<HTMLElement>('.plan-stop');
    if (!row) return;
    const race = this.live.race as Race<StreetCar, StreetRace>;
    const window = race.state.series?.stop;
    const { path, ext } = race.cars[car]!;
    const stop = ext.series?.stop;
    row.hidden = gone || !window || !stop || stop.made !== null || path === 'pit';
    if (row.hidden) return;
    setText(row.querySelector('output')!, String(stop!.at));
    for (const button of row.querySelectorAll<HTMLButtonElement>('button')) {
      const { lap: by, charge } = button.dataset;
      if (charge) {
        button.title = `Charge for ${secondsOf(charge as Charge)} seconds: ${Math.round(chargeOf(charge as Charge, stop!.at, race.setup.laps).gain * 100)}% of the battery`;
        if (button.getAttribute('aria-pressed') !== String(charge === stop!.charge)) button.setAttribute('aria-pressed', String(charge === stop!.charge));
      } else button.disabled = stop!.at + Number(by) < Math.max(window!.from, nextChance(race, race.cars[car]!)) || stop!.at + Number(by) > window!.to;
    }
  }

  /** How much Attack Mode is left, or how long this one still lasts. */
  private showMode(line: Line, over: boolean, box: HTMLElement): void {
    const race = this.live.race as Race<StreetCar, StreetRace>;
    const { lap, ext } = race.cars[line.car]!;
    const mode = ext.series?.mode;
    if (!mode) return;
    const { uses } = config.series.attackMode;
    while (line.modes.length < mode.used) line.modes.push(lap);
    const button = line.buttons[MODE]!;
    const on = mode.left > 0;
    setText(box.querySelector('.left')!, on ? `Attack Mode ${Math.ceil(mode.left)} s` : mode.used < uses ? `Attack Mode, ${uses - mode.used} left` : 'Attack Mode used');
    setClass(button, 'on', on && !over);
    button.disabled = over || on || mode.used >= uses;
  }

  /** What happened or is planned on which lap, beside the battery. `lap`: the present one, from 1. */
  private marks({ car, modes }: Line, lap: number, total: number): Mark[] {
    const race = this.live.race as Race<StreetCar, StreetRace>;
    const { mode } = race.cars[car]!.ext.series ?? {};
    const stop = stopOf(race, race.cars[car]!);
    // Once it has made up its mind about the zone of a lap, the next chance is the one after.
    const next = mode ? Math.max(lap, mode.goes ? mode.asked : mode.asked + 1) : lap;
    const planned = mode ? modesAhead({ shares: mode.plan.slice(mode.used), laps: total, from: next, stop: stop?.made === null ? stop.at : null, told: mode.told === 'take', zone: decidesAt(race.state.series!.zone!, this.lapLength) }) : [];
    return [
      ...(stop ? [{ lap: stop.at, kind: 'stop' as const, word: 'Box', title: `${this.series.carSwap ? 'Car swap' : 'Charge'} at the end of lap ${stop.at}`, done: stop.made !== null }] : []),
      ...modes.map((at) => ({ lap: at, kind: 'mode' as const, word: 'AM', title: `Attack Mode on lap ${at}`, done: true })),
      ...planned.map((at) => ({ lap: at, kind: 'mode' as const, word: 'AM', title: `Attack Mode planned for lap ${at}` })),
    ];
  }

  /** Would its driver come in for repairs? */
  private wantsIn(car: number): boolean {
    const race = this.live.race as Race<StreetCar, StreetRace>;
    return race.state.energy !== null && wouldStop(race, race.cars[car]!);
  }
}

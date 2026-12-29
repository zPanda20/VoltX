/** The live calls for one of the player's cars: what has been ordered, and what the race made of it. No page, so the tests can read it. */
import type { Car, Command, Race, RaceEvent } from 'race-manager-3d-engine';
import type { StreetCar, StreetRace } from '../../rules/street/index.ts';
import { forecast, needsForLap, type Aggression, type BatteryNow, type EnergyCall, type StopPlan } from '../../shared/street.ts';

/** Race seconds a word about what came of a call stays up. */
const NOTE = 4;

export class CarCalls {
  energy: EnergyCall = 'hold';
  /** The order about the pits. Null until there is one, and again after a stop: then the driver decides. */
  box: 'in' | 'stay' | null = null;
  /** It has been told to let its teammate past. */
  swapping = false;
  /** Told to take Attack Mode the next time round. */
  mode = false;
  /** The plan to stay out has made room for the compulsory stop. */
  private lifted = false;
  /** Stay out was pressed because of damage, before the lap of the compulsory stop: it doesn't mean that one. */
  private forDamage = false;
  /** What was sent and has not been answered yet. A call that is not refused in the next step has been taken. */
  private readonly sent = new Map<Command, { at: number; undo: () => void }>();
  private note = '';
  private noteUntil = -1;

  constructor(
    readonly car: number,
    private readonly send: (command: Command) => void,
    /** The plan says to keep going with broken parts: that holds from the grid, and again after every stop. */
    private staysOut = false,
    /** How hard the driver races: as the plan says, until told otherwise. */
    public aggression: Aggression = 'balanced',
  ) {
    if (staysOut) this.setBox('stay', 0);
  }

  /** Staying out is what the plan says, not a call. */
  get planStaysOut(): boolean {
    return this.staysOut;
  }

  setEnergy(value: EnergyCall, now: number): void {
    if (value === this.energy) return;
    const was = this.energy;
    this.energy = value;
    this.order('energy', value, now, () => (this.energy = was));
  }

  /** Only how hard to race: when to dive or to lean on a car is up to the driver. */
  setAggression(value: Aggression, now: number): void {
    if (value === this.aggression) return;
    const was = this.aggression;
    this.aggression = value;
    this.order('aggression', value, now, () => (this.aggression = was));
  }

  /** The same order again takes it back: then the plan holds, or the driver decides. */
  setBox(value: 'in' | 'stay', now: number, stopDue = true): void {
    this.forDamage = value === 'stay' && !stopDue;
    const { box: was, staysOut } = this;
    if (value !== was) this.box = value;
    else if (value === 'in') this.box = this.staysOut ? 'stay' : null;
    else {
      this.box = null;
      this.staysOut = false;
    }
    this.order('box', this.box === null ? null : this.box === 'in', now, () => Object.assign(this, { box: was, staysOut }));
  }

  /** The compulsory stop on another lap. The last call counts, so an earlier order to come in or to stay out is over; a plan to stay out with damage is not. */
  moveStop(lap: number, now: number): void {
    const { box } = this;
    const plan = box === 'stay' && this.staysOut;
    if (!plan) this.box = null;
    this.order('stop-lap', lap, now, () => (this.box = box));
    if (plan) this.order('box', false, now, () => {});
  }

  /** Attack Mode the next time round, or leave it to the plan again. */
  toggleMode(now: number): void {
    this.mode = !this.mode;
    this.noteUntil = -1;
    this.order('attack-mode', this.mode ? true : null, now, () => (this.mode = false));
  }

  /** The compulsory stop is due by the plan. A plan or an order to stay out with damage doesn't mean that one. */
  stopDue(now: number): void {
    if (this.box !== 'stay' || !(this.forDamage || (this.staysOut && !this.lifted))) return;
    this.forDamage = false;
    this.lifted = true;
    this.box = null;
    this.order('box', null, now, () => {});
  }

  /** Let the teammate past, or call that off. */
  toggleSwap(now: number): void {
    this.swapping = !this.swapping;
    this.noteUntil = -1;
    // Calling it off is only refused when it is over already.
    this.order('swap', this.swapping, now, () => (this.swapping = false));
  }

  /** What the race says about this car's orders. */
  happened(event: RaceEvent, now: number): void {
    if (event.cars[0] !== this.car) return;
    if (event.type === 'pit-out') this.stopped(now);
    else if (event.type === 'attack-mode') this.mode = false;
    else if (event.type === 'attack-mode-missed') this.say(`Missed the zone${this.mode ? ', tries again' : ''}`, now);
    else if (event.type === 'swap') this.swapping = true;
    else if (event.type === 'swap-over') {
      this.swapping = false;
      this.say(event.note === 'done' ? 'The teammate is past' : 'The swap is off', now);
    }
  }

  /** The rules said no to a call. Commands of other cars are passed over. */
  refused(command: Command, reason: string, now: number): void {
    // The engine hands back a copy, so an order is known by what it says.
    const own = [...this.sent.keys()].find((mine) => mine.car === command.car && mine.type === command.type && mine.value === command.value);
    if (!own) return;
    const order = this.sent.get(own)!;
    this.sent.delete(own);
    // A later order of the kind stands, or falls back to where this one started.
    const later = [...this.sent].find(([{ type }]) => type === own.type)?.[1];
    if (later) later.undo = order.undo;
    else order.undo();
    // Nothing left to call off: how it ended has been said.
    if (command.type === 'swap' && !command.value) return;
    this.say(`${reason[0]!.toUpperCase()}${reason.slice(1)}`, now);
  }

  /** Before the race is moved on. `now`: seconds simulated. */
  update(now: number): void {
    for (const [command, { at }] of this.sent) if (now > at) this.sent.delete(command);
  }

  /** It has left the pits: that order is done, and the plan holds again. */
  stopped(now: number): void {
    this.box = null;
    this.lifted = false;
    if (this.staysOut) this.setBox('stay', now);
  }

  /** A word about the last call, or ''. */
  words(now: number): string {
    if (now <= this.noteUntil) return this.note;
    return this.swapping ? 'Letting the teammate past' : this.mode ? 'Attack Mode next time round' : '';
  }

  private say(note: string, now: number): void {
    this.note = note;
    this.noteUntil = now + NOTE;
  }

  private order(type: string, value: Command['value'], at: number, undo: () => void): void {
    const command: Command = { car: this.car, type, value };
    this.sent.set(command, { at, undo });
    this.send(command);
  }
}

/**
 * A driver told to go round once more saves harder than the forecast has it: at the way into the pits there is this much more
 * in the battery, and a bit for each lap from here to there. Measured in races at Monaco, Tempelhof and Bern.
 */
const SAVES = { always: 0.015, aLap: 0.028 };
/** Closer than this (share of the battery) it could go either way. */
const UNSURE = 0.01;
/**
 * Before a change of cars: does the battery last if the car goes round once more? When it doesn't, the rules bring the car in,
 * whatever the team says. Null when it is too close to tell.
 */
export function lastsLonger(race: Race<StreetCar, StreetRace>, car: Car<StreetCar>, call: EnergyCall, now: BatteryNow, stop: StopPlan): boolean | null {
  // Told to go on, it saves for one more lap from now.
  const longer = forecast(race.state.energy!, car.ext.plan, race.setup.laps, call, now, { ...stop, at: Math.max(stop.at, car.lap + 1) });
  const toPits = Math.max(0, car.lap - 1 + stop.out - now.work);
  const left = now.energy - (longer.laps[car.lap - 1]! * toPits) / Math.max(toPits, car.lap - now.work);
  const over = left + SAVES.always + SAVES.aLap * toPits - needsForLap(race, car);
  return Math.abs(over) < UNSURE ? null : over > 0;
}

const MARKS = 20;

/** What each lap has taken from a car's battery. */
export class BatteryUse {
  /** Battery left as the car passed each twentieth of a lap. */
  private readonly marks: number[] = [];
  /** What stops have put in: the marks count on without it. */
  private given = 0;
  private last = 1;

  /**
   * @param energy share of the battery left
   * @param laps driven so far
   */
  update(energy: number, laps: number): void {
    // Braking wins back a little. This much at once is a charge, or another car.
    if (energy > this.last + 0.03) this.given += energy - this.last;
    this.last = energy;
    const at = Math.floor(laps * MARKS);
    if (at >= 0) this.marks[at] ??= energy - this.given;
  }

  /** What this lap has taken so far, with `energy` left now. */
  since(lap: number, energy: number): number {
    const left = energy - this.given;
    return Math.max(0, (this.marks[lap * MARKS] ?? left) - left);
  }

  /** What this lap took, from 0, or null if it was not seen whole. */
  lap(lap: number): number | null {
    const [from, to] = [this.marks[lap * MARKS], this.marks[(lap + 1) * MARKS]];
    return from === undefined || to === undefined ? null : from - to;
  }
}
